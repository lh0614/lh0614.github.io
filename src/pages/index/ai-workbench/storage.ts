import { ChatMessage, Conversation, RoleProfile, emptyProfile } from './types'
import { knowledgeBase } from './knowledge'

export const STORAGE_KEY = 'ai-workbench-state-v2'

export interface WorkbenchState {
  conversations: Conversation[]
  activeConversationId: string
  profile: RoleProfile
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

function isTimestamp(value: unknown): value is number {
  return (
    typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 8640000000000000
  )
}

function readMessage(value: unknown): ChatMessage | null {
  if (!isRecord(value)) return null
  if (
    typeof value.id !== 'string' ||
    !value.id ||
    typeof value.role !== 'string' ||
    !['assistant', 'user'].includes(value.role) ||
    typeof value.content !== 'string' ||
    !isTimestamp(value.createdAt)
  )
    return null

  return {
    id: value.id,
    role: value.role as ChatMessage['role'],
    content: value.content,
    createdAt: value.createdAt,
    question: typeof value.question === 'string' ? value.question : undefined,
    replyToId: typeof value.replyToId === 'string' ? value.replyToId : undefined,
    // 仅恢复内置知识库条目，不将本地存储里的任意地址用作来源链接。
    references: Array.isArray(value.references)
      ? knowledgeBase.filter(entry =>
          (value.references as unknown[]).some(item => isRecord(item) && item.id === entry.id)
        )
      : [],
    suggestions: Array.isArray(value.suggestions)
      ? value.suggestions.filter((item): item is string => typeof item === 'string').slice(0, 3)
      : [],
    feedback: value.feedback === 'up' || value.feedback === 'down' ? value.feedback : null,
    feedbackNote: typeof value.feedbackNote === 'string' ? value.feedbackNote.slice(0, 300) : '',
  }
}

function readConversation(value: unknown): Conversation | null {
  if (!isRecord(value)) return null
  if (
    typeof value.id !== 'string' ||
    !value.id ||
    typeof value.title !== 'string' ||
    typeof value.scenarioId !== 'string' ||
    !['guide', 'attributes', 'growth'].includes(value.scenarioId) ||
    typeof value.answerLength !== 'string' ||
    !['concise', 'standard', 'detailed'].includes(value.answerLength) ||
    !Array.isArray(value.messages) ||
    !isTimestamp(value.createdAt) ||
    !isTimestamp(value.updatedAt)
  )
    return null

  const messages = value.messages.map(readMessage)
  if (messages.some(message => !message)) return null
  const validMessages = messages as ChatMessage[]
  if (new Set(validMessages.map(message => message.id)).size !== validMessages.length) return null
  return {
    id: value.id,
    title: value.title.trim().slice(0, 60) || '新会话',
    scenarioId: value.scenarioId as Conversation['scenarioId'],
    answerLength: value.answerLength as Conversation['answerLength'],
    messages: validMessages,
    createdAt: value.createdAt,
    updatedAt: value.updatedAt,
    draft: typeof value.draft === 'string' ? value.draft.slice(0, 500) : '',
    titleEdited: value.titleEdited === true,
  }
}

export function loadWorkbenchState(onWarning?: (message: string) => void): WorkbenchState | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    const parsed: unknown = JSON.parse(raw)
    if (!isRecord(parsed) || !Array.isArray(parsed.conversations)) {
      throw new Error('Invalid saved state')
    }
    const seen = new Set<string>()
    const conversations = parsed.conversations
      .map(readConversation)
      .filter((item): item is Conversation => {
        if (!item || seen.has(item.id)) return false
        seen.add(item.id)
        return true
      })
    if (conversations.length !== parsed.conversations.length) {
      onWarning?.('部分本地会话格式异常，已跳过；其他记录仍可使用。')
    }
    const profile = emptyProfile()
    if (isRecord(parsed.profile)) {
      for (const key of Object.keys(profile) as Array<keyof RoleProfile>) {
        const value = parsed.profile[key]
        if (typeof value === 'string') profile[key] = value.slice(0, 500)
      }
    }
    return {
      conversations,
      activeConversationId: conversations.some(item => item.id === parsed.activeConversationId)
        ? String(parsed.activeConversationId)
        : conversations[0]?.id ?? '',
      profile,
    }
  } catch {
    onWarning?.('无法读取本地记录，已启用临时会话。请检查浏览器存储权限。')
    return null
  }
}

export function saveWorkbenchState(state: WorkbenchState): boolean {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
    return true
  } catch {
    return false
  }
}

export function clearWorkbenchState(): boolean {
  try {
    window.localStorage.removeItem(STORAGE_KEY)
    return true
  } catch {
    return false
  }
}
