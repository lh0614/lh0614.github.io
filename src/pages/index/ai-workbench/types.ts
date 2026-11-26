export type ScenarioId = 'guide' | 'attributes' | 'growth'
export type AnswerLength = 'concise' | 'standard' | 'detailed'
export type MessageRole = 'assistant' | 'user'
export type MessageFeedback = 'up' | 'down' | null

export interface RoleProfile {
  realm: string
  build: string
  currentStats: string
  targetStats: string
  spiritBeast: string
  budget: string
}

export interface KnowledgeReference {
  id: string
  title: string
  section: string
  excerpt: string
}

export interface ChatMessage {
  id: string
  role: MessageRole
  content: string
  createdAt: number
  question?: string
  replyToId?: string
  references?: KnowledgeReference[]
  suggestions?: string[]
  feedback?: MessageFeedback
  feedbackNote?: string
}

export interface Conversation {
  id: string
  title: string
  scenarioId: ScenarioId
  answerLength: AnswerLength
  messages: ChatMessage[]
  createdAt: number
  updatedAt: number
  draft?: string
  titleEdited?: boolean
}

export interface Scenario {
  id: ScenarioId
  label: string
  description: string
  placeholder: string
  prompts: string[]
}

export interface AnalysisRequest {
  question: string
  scenarioId: ScenarioId
  answerLength: AnswerLength
  profile: RoleProfile
}

export interface AnalysisResult {
  content: string
  references: KnowledgeReference[]
  suggestions: string[]
}

export const emptyProfile = (): RoleProfile => ({
  realm: '',
  build: '',
  currentStats: '',
  targetStats: '',
  spiritBeast: '',
  budget: '',
})
