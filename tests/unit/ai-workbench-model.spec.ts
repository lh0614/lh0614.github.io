import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { analyzeLocally, compareStats } from '@/pages/index/ai-workbench/engine'
import { findKnowledge, guideSections, knowledgeBase } from '@/pages/index/ai-workbench/knowledge'
import {
  conversationMarkdown,
  createConversation,
  createMessage,
  markdownFilename,
} from '@/pages/index/ai-workbench/model'
import {
  clearWorkbenchState,
  loadWorkbenchState,
  saveWorkbenchState,
  STORAGE_KEY,
  WorkbenchState,
} from '@/pages/index/ai-workbench/storage'
import { AnalysisRequest, emptyProfile } from '@/pages/index/ai-workbench/types'
import MarkdownViewer from '@/pages/index/views/MarkdownViewer.vue'

const request = (overrides: Partial<AnalysisRequest> = {}): AnalysisRequest => ({
  question: '暴击和抗暴击怎么计算？',
  scenarioId: 'attributes',
  answerLength: 'standard',
  profile: emptyProfile(),
  ...overrides,
})

beforeEach(() => {
  clearWorkbenchState()
})
afterEach(() => {
  vi.restoreAllMocks()
})

describe('local analysis and knowledge', () => {
  it('returns conclusions, evidence, actions and known chapter references', () => {
    const answer = analyzeLocally(request())
    expect(answer.content).toContain('### 结论')
    expect(answer.content).toContain('暴击率 - 对方抗暴击 + 无视抗性')
    expect(answer.content).toContain('### 判断依据')
    expect(answer.content).toContain('### 行动清单')
    expect(answer.references[0].section).toBe('attributes')
    expect(answer.suggestions).toHaveLength(3)
    expect(knowledgeBase.every(item => guideSections.includes(item.section))).toBe(true)
    expect(findKnowledge('增减伤')[0].section).toBe('increments')
  })

  it('marks unsupported questions as uncertain instead of inventing answers', () => {
    const answer = analyzeLocally(request({ question: '下一次服务器维护是什么时间？' }))
    expect(answer.content).toContain('不确定')
    expect(answer.references).toEqual([])
  })

  it('changes advice with role, beast and zero-budget constraints', () => {
    const answer = analyzeLocally(
      request({
        question: '按我的角色档案做七天养成规划',
        scenarioId: 'growth',
        profile: {
          ...emptyProfile(),
          realm: '玄仙以前',
          build: '道法',
          spiritBeast: '青龙',
          budget: '0元',
        },
      })
    )
    expect(answer.content).toContain('你的流派依赖先手')
    expect(answer.content).toContain('青龙通常围绕强弱疗')
    expect(answer.content).toContain('预算为零：仅安排免费日常与库存资源，不推荐充值')
    expect(answer.content).toContain('第七天')
    expect(answer.references.some(item => item.section === 'lssm')).toBe(true)
  })

  it('compares numeric configurations without inventing win rates or mixing units', () => {
    const profile = {
      ...emptyProfile(),
      currentStats: '攻击 100万，敏捷 1200，暴击 50%，抗暴击 80%，生命 100',
      targetStats: '攻击 150万，敏捷 1400，暴击 60%，抗暴击 70%，生命 200%',
    }
    const gaps = compareStats(profile)
    expect(gaps[0]).toContain('攻击：1000000 → 1500000；距离目标还差 500000')
    expect(gaps).toContain('暴击：50% → 60%；距离目标还差 10 个百分点')
    expect(gaps).toContain('抗暴击：80% → 70%；已达到或超过目标')
    expect(gaps.some(item => item.startsWith('生命'))).toBe(false)
    const answer = analyzeLocally(request({ question: '比较当前配置和目标配置', profile }))
    expect(answer.content).toContain('配置对比')
    expect(answer.content).toContain('不能预测胜率')
    expect(
      compareStats({ ...emptyProfile(), currentStats: '敏捷较低', targetStats: '更快' })
    ).toEqual([])
  })

  it('provides meaningfully different answer lengths', () => {
    const concise = analyzeLocally(request({ answerLength: 'concise' })).content
    const standard = analyzeLocally(request()).content
    const detailed = analyzeLocally(request({ answerLength: 'detailed' })).content
    expect(concise.length).toBeLessThan(standard.length)
    expect(standard.length).toBeLessThan(detailed.length)
    expect(detailed).toContain('验证与不确定性')
  })

  it('renders profile text as text rather than remote images or executable markup', () => {
    const answer = analyzeLocally(
      request({
        profile: {
          ...emptyProfile(),
          realm: '<img src="https://example.com/leak">',
          currentStats: '![image](https://example.com/track)',
          budget: 'https://example.com/budget user@example.com www.example.com',
        },
      })
    )
    const wrapper = mount(MarkdownViewer, { props: { content: answer.content } })
    expect(wrapper.find('img').exists()).toBe(false)
    expect(wrapper.find('a').exists()).toBe(false)
    expect(wrapper.text()).toContain('<img src="https://example.com/leak">')
    expect(wrapper.text()).toContain('![image](https://example.com/track)')
    expect(wrapper.text()).toContain('https://example.com/budget user@example.com www.example.com')
    wrapper.unmount()
  })
})

describe('local state persistence', () => {
  function state(): WorkbenchState {
    const conversation = createConversation()
    conversation.title = '测试会话'
    conversation.draft = '尚未发送的内容'
    conversation.messages.push({
      ...createMessage('assistant', '本地回答'),
      question: '属性是什么',
      references: [knowledgeBase[0]],
      feedback: 'up',
      feedbackNote: '清晰',
    })
    return {
      conversations: [conversation],
      activeConversationId: conversation.id,
      profile: { ...emptyProfile(), build: '道法' },
    }
  }

  it('round-trips sessions, drafts, profile, references and feedback', () => {
    const initial = state()
    expect(saveWorkbenchState(initial)).toBe(true)
    const restored = loadWorkbenchState()!
    expect(restored.activeConversationId).toBe(initial.activeConversationId)
    expect(restored.profile.build).toBe('道法')
    expect(restored.conversations[0].draft).toBe('尚未发送的内容')
    expect(restored.conversations[0].messages[1]).toMatchObject({
      feedback: 'up',
      feedbackNote: '清晰',
      references: [knowledgeBase[0]],
    })
    expect(clearWorkbenchState()).toBe(true)
    expect(loadWorkbenchState()).toBeNull()
  })

  it.each(['{bad-json', 'null', '{"conversations":{}}'])('rejects malformed state: %s', raw => {
    localStorage.setItem(STORAGE_KEY, raw)
    const warning = vi.fn()
    expect(loadWorkbenchState(warning)).toBeNull()
    expect(warning).toHaveBeenCalled()
  })

  it('skips invalid records and duplicates, normalizes profiles and repairs active selection', () => {
    const initial = state()
    const broken = { ...createConversation(), messages: [{ role: 'user', content: 123 }] }
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        ...initial,
        conversations: [...initial.conversations, broken, initial.conversations[0]],
        activeConversationId: 'missing',
        profile: { build: 123, budget: null, realm: '玄仙以前' },
      })
    )
    const warning = vi.fn()
    const restored = loadWorkbenchState(warning)!
    expect(restored.conversations).toHaveLength(1)
    expect(restored.activeConversationId).toBe(initial.activeConversationId)
    expect(restored.profile).toEqual({ ...emptyProfile(), realm: '玄仙以前' })
    expect(warning).toHaveBeenCalledTimes(1)
  })

  it('restores only canonical references and valid metadata', () => {
    const initial = state()
    const saved = JSON.parse(JSON.stringify(initial))
    saved.conversations[0].messages[1].references = [
      { id: knowledgeBase[0].id, section: 'https://evil.example/', title: '伪造来源' },
      { id: 'unknown', section: 'unknown' },
    ]
    saved.conversations[0].messages[1].feedback = 'invalid'
    localStorage.setItem(STORAGE_KEY, JSON.stringify(saved))
    const message = loadWorkbenchState()!.conversations[0].messages[1]
    expect(message.references).toEqual([knowledgeBase[0]])
    expect(message.feedback).toBeNull()
  })

  it('rejects invalid date values rather than breaking page rendering', () => {
    const initial = state()
    initial.conversations[0].messages[0].createdAt = 9e15
    saveWorkbenchState(initial)
    expect(loadWorkbenchState()!.conversations).toEqual([])
  })

  it('survives denied reads and storage quota failures without claiming success', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('denied')
    })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota')
    })
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => {
      throw new Error('denied')
    })
    expect(loadWorkbenchState()).toBeNull()
    expect(saveWorkbenchState(state())).toBe(false)
    expect(clearWorkbenchState()).toBe(false)
  })
})

describe('Markdown exports', () => {
  it('includes messages, references and local feedback, escaping user-supplied text', () => {
    const conversation = createConversation()
    conversation.title = '# 计划'
    conversation.messages.push(createMessage('user', '![track](https://example.com)'))
    conversation.messages.push({
      ...createMessage('assistant', '## 本地建议'),
      references: [knowledgeBase[0]],
      feedback: 'down',
      feedbackNote: '需要补充',
    })
    const markdown = conversationMarkdown(conversation)
    expect(markdown).toContain('# \\# 计划')
    expect(markdown).toContain('## 你')
    expect(markdown).toContain('## 本地建议')
    expect(markdown).toContain('#/index?section=attributes')
    expect(markdown).toContain('待改进；需要补充')
    expect(markdown).not.toContain('![track]')
    expect(markdownFilename('a/b:c*?"<>|')).toBe('abc.md')
    expect(markdownFilename('')).toBe('AI 工作台会话.md')
  })
})
