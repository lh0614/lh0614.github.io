import { ChatMessage, Conversation, Scenario } from './types'
import { escapeMarkdown } from './engine'

let sequence = 0
function createId() {
  sequence += 1
  return `${Date.now().toString(36)}-${sequence}-${Math.random().toString(36).slice(2, 9)}`
}

export const scenarios: Scenario[] = [
  {
    id: 'guide',
    label: '攻略问答',
    description: '解释游戏规则、资源和常见玩法。',
    placeholder: '输入攻略问题，例如：击晕和闪避有什么上限？',
    prompts: ['增减伤怎么理解？', '游戏规则有哪些重点？', '平民资源怎么规划？'],
  },
  {
    id: 'attributes',
    label: '属性分析',
    description: '分析攻击、防御、暴击、抗性等属性。',
    placeholder: '描述你的属性问题，例如：暴击和抗暴击怎么计算？',
    prompts: ['暴击和抗暴击怎么计算？', '敏捷有什么作用？', '比较当前配置和目标配置'],
  },
  {
    id: 'growth',
    label: '养成规划',
    description: '根据灵兽、预算和当前阶段提供养成思路。',
    placeholder: '说明灵兽、阶段或预算，例如：青龙技能如何选择？',
    prompts: ['青龙技能如何选择？', '应龙优先什么属性？', '按我的预算做七天养成规划'],
  },
]

export function createMessage(role: ChatMessage['role'], content: string): ChatMessage {
  return { id: createId(), role, content, createdAt: Date.now() }
}

export function createWelcomeMessage() {
  return createMessage(
    'assistant',
    '你好，我是攻略助手。先选择问答场景，或点击上方快捷问题开始。\n\n可填写角色档案分析配置差距，回答附站内攻略来源。\n\n> 当前是前端演示模式，回复由本地规则生成，不会发送数据到外部服务。'
  )
}

export function createConversation(): Conversation {
  return {
    id: createId(),
    title: '新会话',
    scenarioId: 'guide',
    answerLength: 'standard',
    messages: [createWelcomeMessage()],
    createdAt: Date.now(),
    updatedAt: Date.now(),
    draft: '',
  }
}

export function conversationMarkdown(conversation: Conversation): string {
  const messages = conversation.messages.map(message => {
    const references = message.references?.length
      ? `\n\n来源：\n${message.references
          .map(
            reference =>
              `- [${reference.title}](#/index?section=${reference.section})：${reference.excerpt}`
          )
          .join('\n')}`
      : ''
    const feedback =
      message.feedback || message.feedbackNote
        ? `\n\n本地反馈：${
            message.feedback === 'up' ? '有帮助' : message.feedback === 'down' ? '待改进' : '未评分'
          }${message.feedbackNote ? `；${escapeMarkdown(message.feedbackNote)}` : ''}`
        : ''
    return `## ${message.role === 'user' ? '你' : '攻略助手'}\n\n${
      message.role === 'user' ? escapeMarkdown(message.content) : message.content
    }${references}${feedback}`
  })
  return `# ${escapeMarkdown(
    conversation.title
  )}\n\n> 纯前端本地规则记录，非真实模型回答；攻略可能不是最新版本。\n\n${messages.join(
    '\n\n---\n\n'
  )}\n`
}

export function markdownFilename(title: string): string {
  const safeTitle = Array.from(title)
    .filter(character => character.charCodeAt(0) >= 32)
    .join('')
    .replace(/[\\/:*?"<>|]/g, '')
    .trim()
    .slice(0, 60)
  return `${safeTitle || 'AI 工作台会话'}.md`
}
