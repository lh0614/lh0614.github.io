export type GatewayPage = 'overview' | 'models' | 'keys' | 'logs' | 'playground' | 'settings'
export type GatewayTheme = 'light' | 'dark'
export type LogStatus = 'success' | 'error'

export interface DemoModel {
  id: string
  name: string
  provider: string
  family: string
  latency: number
  enabled: boolean
  color: string
}

export interface DemoKey {
  id: string
  name: string
  maskedValue: string
  createdAt: number
  enabled: boolean
}

export interface DemoLog {
  id: string
  model: string
  keyName: string
  method: string
  path: string
  status: LogStatus
  latency: number
  tokens: number
  createdAt: number
}

export interface ChatMessage {
  id: string
  role: 'assistant' | 'user'
  content: string
  createdAt: number
}

export interface GatewayState {
  version: 1
  theme: GatewayTheme
  models: DemoModel[]
  keys: DemoKey[]
  logs: DemoLog[]
  messages: ChatMessage[]
  callsToday: number
  tokensToday: number
}

export const GATEWAY_STORAGE_KEY = 'relay-gateway-demo-v1'

const DAY = 24 * 60 * 60 * 1000

function makeId(prefix: string) {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`
}

export function createInitialState(now = Date.now()): GatewayState {
  return {
    version: 1,
    theme: 'light',
    models: [
      {
        id: 'gpt-4o',
        name: 'GPT-4o',
        provider: 'OpenAI',
        family: '多模态 · 通用',
        latency: 820,
        enabled: true,
        color: 'violet',
      },
      {
        id: 'claude-3-7-sonnet',
        name: 'Claude 3.7 Sonnet',
        provider: 'Anthropic',
        family: '推理 · 编程',
        latency: 1120,
        enabled: true,
        color: 'orange',
      },
      {
        id: 'gemini-2-flash',
        name: 'Gemini 2.0 Flash',
        provider: 'Google',
        family: '快速 · 多模态',
        latency: 460,
        enabled: false,
        color: 'blue',
      },
      {
        id: 'deepseek-chat',
        name: 'DeepSeek V3',
        provider: 'DeepSeek',
        family: '对话 · 高性价比',
        latency: 960,
        enabled: true,
        color: 'teal',
      },
    ],
    keys: [
      {
        id: 'key-demo-1',
        name: '开发环境',
        maskedValue: 'sk-demo-••••••••-a81f',
        createdAt: now - 8 * DAY,
        enabled: true,
      },
      {
        id: 'key-demo-2',
        name: '个人项目',
        maskedValue: 'sk-demo-••••••••-c20b',
        createdAt: now - 3 * DAY,
        enabled: true,
      },
      {
        id: 'key-demo-3',
        name: '旧版测试',
        maskedValue: 'sk-demo-••••••••-f04a',
        createdAt: now - DAY,
        enabled: false,
      },
    ],
    logs: [
      {
        id: 'log-demo-1',
        model: 'GPT-4o',
        keyName: '开发环境',
        method: 'POST',
        path: '/v1/chat/completions',
        status: 'success',
        latency: 734,
        tokens: 1248,
        createdAt: now - 3 * 60 * 1000,
      },
      {
        id: 'log-demo-2',
        model: 'Claude 3.7 Sonnet',
        keyName: '个人项目',
        method: 'POST',
        path: '/v1/messages',
        status: 'success',
        latency: 1180,
        tokens: 2960,
        createdAt: now - 12 * 60 * 1000,
      },
      {
        id: 'log-demo-3',
        model: 'DeepSeek V3',
        keyName: '开发环境',
        method: 'POST',
        path: '/v1/chat/completions',
        status: 'success',
        latency: 916,
        tokens: 864,
        createdAt: now - 28 * 60 * 1000,
      },
      {
        id: 'log-demo-4',
        model: 'GPT-4o',
        keyName: '个人项目',
        method: 'POST',
        path: '/v1/chat/completions',
        status: 'error',
        latency: 2030,
        tokens: 0,
        createdAt: now - 51 * 60 * 1000,
      },
      {
        id: 'log-demo-5',
        model: 'DeepSeek V3',
        keyName: '开发环境',
        method: 'POST',
        path: '/v1/chat/completions',
        status: 'success',
        latency: 881,
        tokens: 1712,
        createdAt: now - 2 * 60 * 60 * 1000,
      },
      {
        id: 'log-demo-6',
        model: 'GPT-4o',
        keyName: '开发环境',
        method: 'POST',
        path: '/v1/chat/completions',
        status: 'success',
        latency: 792,
        tokens: 1056,
        createdAt: now - 4 * 60 * 60 * 1000,
      },
    ],
    messages: [
      {
        id: 'welcome',
        role: 'assistant',
        content: '你好！我是本地演示助手。可以试着问我：如何设计一个可靠的 API？',
        createdAt: now,
      },
    ],
    callsToday: 1284,
    tokensToday: 452800,
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function validModel(value: unknown): value is DemoModel {
  if (!isRecord(value)) return false
  return (
    typeof value.id === 'string' &&
    typeof value.name === 'string' &&
    typeof value.provider === 'string' &&
    typeof value.family === 'string' &&
    typeof value.latency === 'number' &&
    typeof value.enabled === 'boolean' &&
    typeof value.color === 'string'
  )
}

function validKey(value: unknown): value is DemoKey {
  if (!isRecord(value)) return false
  return (
    typeof value.id === 'string' &&
    typeof value.name === 'string' &&
    typeof value.maskedValue === 'string' &&
    value.maskedValue.startsWith('sk-demo-') &&
    typeof value.createdAt === 'number' &&
    typeof value.enabled === 'boolean'
  )
}

function validLog(value: unknown): value is DemoLog {
  if (!isRecord(value)) return false
  return (
    typeof value.id === 'string' &&
    typeof value.model === 'string' &&
    typeof value.keyName === 'string' &&
    typeof value.method === 'string' &&
    typeof value.path === 'string' &&
    (value.status === 'success' || value.status === 'error') &&
    typeof value.latency === 'number' &&
    typeof value.tokens === 'number' &&
    typeof value.createdAt === 'number'
  )
}

function validMessage(value: unknown): value is ChatMessage {
  if (!isRecord(value)) return false
  return (
    typeof value.id === 'string' &&
    (value.role === 'assistant' || value.role === 'user') &&
    typeof value.content === 'string' &&
    typeof value.createdAt === 'number'
  )
}

export function isGatewayState(value: unknown): value is GatewayState {
  if (!isRecord(value)) return false
  return (
    value.version === 1 &&
    (value.theme === 'light' || value.theme === 'dark') &&
    Array.isArray(value.models) &&
    value.models.length <= 50 &&
    value.models.every(validModel) &&
    Array.isArray(value.keys) &&
    value.keys.length <= 200 &&
    value.keys.every(validKey) &&
    Array.isArray(value.logs) &&
    value.logs.length <= 1000 &&
    value.logs.every(validLog) &&
    Array.isArray(value.messages) &&
    value.messages.length <= 200 &&
    value.messages.every(validMessage) &&
    typeof value.callsToday === 'number' &&
    Number.isFinite(value.callsToday) &&
    typeof value.tokensToday === 'number' &&
    Number.isFinite(value.tokensToday)
  )
}

export function loadGatewayState(onWarning?: (message: string) => void): GatewayState {
  let raw: string | null
  try {
    raw = window.localStorage.getItem(GATEWAY_STORAGE_KEY)
  } catch {
    onWarning?.('浏览器存储暂不可用，仍可继续体验；刷新后可能无法保留修改。')
    return createInitialState()
  }

  if (!raw) return createInitialState()

  try {
    const parsed: unknown = JSON.parse(raw)
    if (isGatewayState(parsed)) return parsed
  } catch {
    // Invalid JSON is treated as corrupted demo data below.
  }

  onWarning?.('本地演示数据格式无效，已使用临时示例数据。')
  return createInitialState()
}

export function saveGatewayState(state: GatewayState): boolean {
  try {
    // Playground prompts may contain arbitrary text; keep conversation content memory-only.
    const persisted = { ...state, messages: [] }
    window.localStorage.setItem(GATEWAY_STORAGE_KEY, JSON.stringify(persisted))
    return true
  } catch {
    return false
  }
}

export function createDemoKey(name: string, now = Date.now()): DemoKey {
  const suffix = Math.random().toString(16).slice(2, 6).padEnd(4, '0')
  return {
    id: makeId('key'),
    name: name.trim().slice(0, 40) || '新建演示 Key',
    maskedValue: `sk-demo-••••••••-${suffix}`,
    createdAt: now,
    enabled: true,
  }
}

export function createDemoLog(model: string, now = Date.now()): DemoLog {
  return {
    id: makeId('log'),
    model,
    keyName: 'Playground 演示',
    method: 'POST',
    path: '/v1/chat/completions',
    status: 'success',
    latency: 480 + Math.floor(Math.random() * 720),
    tokens: 64 + Math.floor(Math.random() * 900),
    createdAt: now,
  }
}

export function simulateReply(question: string, model: string): string {
  const cleanQuestion = question.trim()
  const lead = `这是 ${model} 的本地模拟回复，不会连接模型服务或转发请求。`
  if (/api|接口|请求|中转/i.test(cleanQuestion)) {
    return `${lead}\n\n设计 API 中转层时，可以先明确认证、限流、错误处理与日志字段，再通过统一接口适配不同上游。真实环境的密钥应只保存在受控的服务端。`
  }
  if (/你好|嗨|hello/i.test(cleanQuestion)) {
    return `${lead}\n\n你好！你可以在 Playground 继续提问，或切换模型查看演示状态。`
  }
  return `${lead}\n\n我收到了你的问题：“${cleanQuestion.slice(0, 180)}”。这个静态原型只展示交互流程，回答内容为固定规则生成的示例文本。`
}

export function formatNumber(value: number): string {
  return new Intl.NumberFormat('zh-CN').format(value)
}

export function formatTime(value: number): string {
  return new Intl.DateTimeFormat('zh-CN', {
    hour: '2-digit',
    minute: '2-digit',
  }).format(value)
}

export function formatDate(value: number): string {
  return new Intl.DateTimeFormat('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(value)
}
