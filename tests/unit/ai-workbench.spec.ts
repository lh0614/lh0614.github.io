import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, VueWrapper } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import { requireVant } from '@/common/vant-require'
import { routes } from '@/pages/index/router'
import App from '@/pages/index/app.vue'
import AiWorkbench from '@/pages/index/views/AiWorkbench.vue'
import {
  clearWorkbenchState,
  loadWorkbenchState,
  STORAGE_KEY,
} from '@/pages/index/ai-workbench/storage'
import * as engine from '@/pages/index/ai-workbench/engine'

let wrappers: VueWrapper[] = []
beforeEach(() => {
  clearWorkbenchState()
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  wrappers = []
})
afterEach(() => {
  wrappers.forEach(wrapper => wrapper.unmount())
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

async function mountWorkbench(inRouterView = false) {
  const router = createRouter({ history: createMemoryHistory(), routes })
  await router.push('/ai-workbench')
  await router.isReady()
  const wrapper = mount(inRouterView ? App : AiWorkbench, {
    global: { plugins: [router, { install: requireVant }] },
  })
  wrappers.push(wrapper)
  return { wrapper, router }
}
async function clickText(wrapper: VueWrapper, text: string) {
  const button = wrapper.findAll('button').find(item => item.text() === text)
  expect(button, `button: ${text}`).toBeDefined()
  await button!.trigger('click')
}
async function send(wrapper: VueWrapper, text: string) {
  await wrapper.get('#ai-question').setValue(text)
  await wrapper.get('form.composer').trigger('submit')
}
async function finishReply() {
  await vi.advanceTimersByTimeAsync(400)
  await flushPromises()
}
async function confirm(wrapper: VueWrapper) {
  await wrapper.get('[data-test="confirmation"] .danger').trigger('click')
}

describe('complete workbench interactions', () => {
  it('creates, renames, searches, switches and deletes conversations with confirmation', async () => {
    const { wrapper } = await mountWorkbench()
    await send(wrapper, '青龙技能如何选择？')
    await finishReply()
    await wrapper.get('.rename-conversation').trigger('click')
    await wrapper.get('[aria-label="会话名称"]').setValue('青龙养成')
    await clickText(wrapper, '保存名称')
    await wrapper.get('[data-test="new-conversation"]').trigger('click')
    expect(wrapper.findAll('.conversation-list li')).toHaveLength(2)
    await wrapper.get('#ai-question').setValue('第二个会话的草稿')
    await wrapper.get('#conversation-search').setValue('青龙技能')
    expect(wrapper.findAll('.conversation-list li')).toHaveLength(1)
    expect(wrapper.get('.conversation-select strong').text()).toBe('青龙养成')
    await wrapper.get('.conversation-select').trigger('click')
    expect(wrapper.get('.conversation-toolbar h2').text()).toBe('青龙养成')
    expect(wrapper.findAll('.message-row--user')).toHaveLength(1)
    await wrapper.get('.delete-conversation').trigger('click')
    await clickText(wrapper, '取消')
    expect(wrapper.findAll('.message-row--user')).toHaveLength(1)
    await wrapper.get('.delete-conversation').trigger('click')
    await confirm(wrapper)
    await wrapper.get('#conversation-search').setValue('')
    expect(wrapper.findAll('.conversation-list li')).toHaveLength(1)
    expect((wrapper.get('#ai-question').element as HTMLTextAreaElement).value).toBe(
      '第二个会话的草稿'
    )
    await wrapper.get('.delete-conversation').trigger('click')
    await confirm(wrapper)
    expect(wrapper.findAll('.conversation-list li')).toHaveLength(1)
    expect(wrapper.get('.conversation-toolbar h2').text()).toBe('新会话')
  })

  it('persists profile, active conversation, answer settings, messages and unsent drafts on remount', async () => {
    const { wrapper } = await mountWorkbench()
    await wrapper.get('#profile-build').setValue('道法')
    await wrapper.get('#profile-spiritBeast').setValue('青龙')
    await wrapper.get('#profile-budget').setValue('0元')
    await wrapper.get('#profile-currentStats').setValue('攻击 100万，敏捷 1200')
    await wrapper.get('#profile-targetStats').setValue('攻击 150万，敏捷 1400')
    await wrapper.get('#answer-length').setValue('detailed')
    await clickText(wrapper, '属性分析')
    await clickText(wrapper, '按档案分析配置差距')
    await wrapper.get('form.composer').trigger('submit')
    await finishReply()
    expect(wrapper.text()).toContain('距离目标还差 500000')
    expect(wrapper.text()).toContain('验证与不确定性')
    expect(wrapper.text()).toContain('预算为零')
    await wrapper.get('[data-test="new-conversation"]').trigger('click')
    await wrapper.get('#ai-question').setValue('未发送草稿')
    const activeId = loadWorkbenchState()!.activeConversationId
    wrapper.unmount()
    wrappers = wrappers.filter(item => item !== wrapper)
    const restored = (await mountWorkbench()).wrapper
    expect(restored.findAll('.conversation-list li')).toHaveLength(2)
    expect(loadWorkbenchState()!.activeConversationId).toBe(activeId)
    expect((restored.get('#ai-question').element as HTMLTextAreaElement).value).toBe('未发送草稿')
    expect((restored.get('#profile-build').element as HTMLInputElement).value).toBe('道法')
    const previous = restored
      .findAll('.conversation-select')
      .find(item => item.text().includes('结合角色档案'))!
    await previous.trigger('click')
    expect((restored.get('#answer-length').element as HTMLSelectElement).value).toBe('detailed')
    expect(restored.get('.scenario-list [aria-pressed="true"]').text()).toBe('属性分析')
    expect(restored.text()).toContain('距离目标还差 500000')
  })

  it('cancels pending generation on session switch and snapshots the submitted profile', async () => {
    const { wrapper } = await mountWorkbench()
    await wrapper.get('#profile-build').setValue('道法')
    await send(wrapper, '按角色档案分析配置')
    await wrapper.get('#profile-build').setValue('治疗续航')
    await finishReply()
    expect(wrapper.get('.message-row--assistant:last-of-type').text()).toContain('你的流派依赖先手')
    await send(wrapper, '敏捷有什么作用？')
    await wrapper.get('[data-test="new-conversation"]').trigger('click')
    await finishReply()
    expect(wrapper.findAll('.message-row')).toHaveLength(1)
    const previous = wrapper
      .findAll('.conversation-select')
      .find(item => item.text().includes('按角色档案'))!
    await previous.trigger('click')
    expect(wrapper.findAll('.message-row--assistant')).toHaveLength(2)
    expect(wrapper.findAll('.message-row--user')).toHaveLength(2)
    await clickText(wrapper, '重新回答')
    await finishReply()
    expect(wrapper.findAll('.message-row--assistant')).toHaveLength(3)
  })

  it('edits and resends a previous question while warning before replacing later messages', async () => {
    const { wrapper } = await mountWorkbench()
    await send(wrapper, '敏捷有什么作用？')
    await finishReply()
    await send(wrapper, '青龙技能如何选择？')
    await finishReply()
    await wrapper.findAll('.edit-message')[0].trigger('click')
    expect(wrapper.text()).toContain('移除之后的消息')
    await wrapper.get('#ai-question').setValue('击晕和闪避有什么上限？')
    await wrapper.get('form.composer').trigger('submit')
    await finishReply()
    expect(wrapper.findAll('.message-row--user')).toHaveLength(1)
    expect(wrapper.findAll('.message-row--assistant')).toHaveLength(2)
    expect(wrapper.get('.message-row--user').text()).toContain('击晕和闪避')
    expect(wrapper.text()).toContain('80%')
    expect(wrapper.find('.edit-notice').exists()).toBe(false)
  })

  it('cancels editing without destroying the original unsent draft', async () => {
    const { wrapper } = await mountWorkbench()
    await send(wrapper, '敏捷有什么作用？')
    await finishReply()
    await wrapper.get('#ai-question').setValue('保存这段草稿')
    await wrapper.get('.edit-message').trigger('click')
    await clickText(wrapper, '取消编辑')
    expect((wrapper.get('#ai-question').element as HTMLTextAreaElement).value).toBe('保存这段草稿')
  })

  it('records vote toggles, feedback and follow-ups; deletes exactly one message', async () => {
    const { wrapper } = await mountWorkbench()
    await send(wrapper, '暴击和抗暴击怎么计算？')
    await finishReply()
    await wrapper.get('.feedback-up').trigger('click')
    expect(wrapper.get('.feedback-up').attributes('aria-pressed')).toBe('true')
    await wrapper.get('.feedback-up').trigger('click')
    expect(wrapper.get('.feedback-up').attributes('aria-pressed')).toBe('false')
    await wrapper.get('.feedback-down').trigger('click')
    await wrapper.get('.feedback-open').trigger('click')
    await wrapper.get('.feedback-editor textarea').setValue('请补充对手抗暴数据')
    await clickText(wrapper, '保存反馈')
    const message = loadWorkbenchState()!.conversations[0].messages[2]
    expect(message.feedback).toBe('down')
    expect(message.feedbackNote).toBe('请补充对手抗暴数据')
    const suggestion = wrapper.findAll('.follow-up button')[0]
    await suggestion.trigger('click')
    expect((wrapper.get('#ai-question').element as HTMLTextAreaElement).value).toBe(
      suggestion.text()
    )
    await wrapper.get('.message-row--user .delete-message').trigger('click')
    await confirm(wrapper)
    expect(wrapper.findAll('.message-row--user')).toHaveLength(0)
    expect(wrapper.findAll('.message-row--assistant')).toHaveLength(2)
    expect(wrapper.text()).toContain('对应问题已删除')
  })

  it('navigates a citation to its real guide chapter and handles invalid sections safely', async () => {
    const { wrapper, router } = await mountWorkbench(true)
    await send(wrapper, '青龙技能如何选择？')
    await finishReply()
    const citation = wrapper
      .findAll('.references a')
      .find(item => item.text().includes('灵兽技能'))!
    await citation.trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.query.section).toBe('lssm')
    expect(wrapper.get('.tab-content h3').text()).toBe('灵兽说明')
    await router.push('/index?section=increments')
    await flushPromises()
    expect(wrapper.get('.tab-content h3').text()).toBe('增减说明')
    await router.push('/index?section=unknown')
    await flushPromises()
    expect(wrapper.get('.tab-content h3').text()).toBe('属性说明')
  })

  it('copies replies and whole conversations, with a useful clipboard failure message', async () => {
    const { wrapper } = await mountWorkbench()
    await send(wrapper, '敏捷有什么作用？')
    await finishReply()
    const writeText = vi.fn().mockResolvedValue(undefined)
    vi.stubGlobal('navigator', { clipboard: { writeText } })
    await wrapper.get('[data-test="copy-conversation"]').trigger('click')
    await flushPromises()
    expect(writeText.mock.calls[0][0]).toContain('## 你')
    expect(writeText.mock.calls[0][0]).toContain('敏捷有什么作用')
    await clickText(wrapper, '复制回答')
    await flushPromises()
    expect(wrapper.text()).toContain('回答已复制到剪贴板')
    writeText.mockRejectedValueOnce(new Error('denied'))
    await wrapper.get('[data-test="copy-conversation"]').trigger('click')
    await flushPromises()
    expect(wrapper.text()).toContain('复制失败')
  })

  it('downloads Markdown and releases the object URL', async () => {
    const { wrapper } = await mountWorkbench()
    const createObjectURL = vi.fn().mockReturnValue('blob:test-workbench')
    const revokeObjectURL = vi.fn()
    vi.stubGlobal(
      'URL',
      class extends URL {
        static createObjectURL = createObjectURL
        static revokeObjectURL = revokeObjectURL
      }
    )
    let filename = ''
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement
    ) {
      filename = this.download
      expect(this.href).toBe('blob:test-workbench')
    })
    await wrapper.get('[data-test="export-conversation"]').trigger('click')
    expect(filename).toBe('新会话.md')
    expect(createObjectURL.mock.calls[0][0]).toBeInstanceOf(Blob)
    expect(createObjectURL.mock.calls[0][0].type).toBe('text/markdown;charset=utf-8')
    expect(wrapper.text()).toContain('已发起 Markdown 下载')
    await vi.advanceTimersByTimeAsync(1000)
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:test-workbench')
    createObjectURL.mockImplementationOnce(() => {
      throw new Error('unavailable')
    })
    await wrapper.get('[data-test="export-conversation"]').trigger('click')
    expect(wrapper.text()).toContain('导出失败')
  })

  it('handles storage corruption and denied writes while allowing local replies', async () => {
    localStorage.setItem(STORAGE_KEY, '{invalid')
    const { wrapper } = await mountWorkbench()
    expect(wrapper.text()).toContain('无法读取本地记录')
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota')
    })
    await send(wrapper, '击晕和闪避有什么上限？')
    await finishReply()
    expect(wrapper.text()).toContain('本地保存失败')
    expect(wrapper.text()).toContain('80%')
  })

  it('keeps questions retryable after an analysis failure and rejects blank/oversized input', async () => {
    const { wrapper } = await mountWorkbench()
    await send(wrapper, '   ')
    expect(wrapper.findAll('.message-row--user')).toHaveLength(0)
    await send(wrapper, 'a'.repeat(501))
    expect(wrapper.findAll('.message-row--user')).toHaveLength(0)
    vi.spyOn(engine, 'analyzeLocally').mockImplementationOnce(() => {
      throw new Error('analysis failure')
    })
    await send(wrapper, '敏捷有什么作用？')
    await finishReply()
    expect(wrapper.text()).toContain('本地分析失败')
    expect(wrapper.findAll('.message-row--user')).toHaveLength(1)
    await clickText(wrapper, '重新回答')
    await finishReply()
    expect(wrapper.text()).not.toContain('本地分析失败')
    expect(wrapper.text()).toContain('敏捷主要影响')
  })
})
