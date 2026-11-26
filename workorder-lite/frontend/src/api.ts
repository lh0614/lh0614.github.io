import type { AuthUser, OrderDetail, OrderFilters, OrderInput, OrderPage, Status } from '@/model'

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number
  ) {
    super(message)
  }
}

const fieldLabels: Record<string, string> = {
  title: '标题',
  description: '问题描述',
  requester_name: '申请人',
  requester_email: '联系邮箱',
  note: '变更说明',
  username: '用户名',
  password: '密码',
  priority: '优先级',
  page: '页码',
  page_size: '每页条数',
  sort_by: '排序字段',
  sort_order: '排序方向',
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const controller = new AbortController()
  let timer: ReturnType<typeof setTimeout> | undefined
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      reject(new ApiError('请求超时（15 秒），请重试；提交操作请先刷新确认结果，避免重复提交。', 0))
      controller.abort()
    }, 15000)
  })
  const execute = async (): Promise<T> => {
    const response = await fetch(`/api${path}`, {
      ...options,
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        'X-Workorder-Client': 'web',
        ...options.headers,
      },
      signal: controller.signal,
    })
    controller.signal.throwIfAborted()
    if (!response.ok) {
      // A list failure must not discard the authenticated application shell.
      if (response.status === 401 && path !== '/auth/login' && !path.startsWith('/work-orders?')) {
        window.dispatchEvent(new Event('workorder-unauthorized'))
      }
      const body = await response.json().catch(() => null)
      let message = `请求失败（${response.status}），请稍后重试`
      if (typeof body?.detail === 'string') message = body.detail
      if (response.status === 422 && Array.isArray(body?.detail)) {
        const field = body.detail[0]?.loc?.at(-1)
        message = `${fieldLabels[field] || '输入内容'}格式不正确或超出长度限制，请检查后重试`
      }
      throw new ApiError(message, response.status)
    }
    if (response.status === 204) return undefined as T
    return response.json()
  }
  try {
    // Bound both fetch and body consumption, even if a transport ignores abort.
    return await Promise.race([execute(), timeout])
  } catch (reason) {
    if (reason instanceof ApiError) throw reason
    throw new ApiError(
      '连接失败或响应读取失败，请检查网络后重试；提交操作请先刷新确认结果，避免重复提交。',
      0
    )
  } finally {
    clearTimeout(timer)
  }
}

export const api = {
  me: () => request<AuthUser>('/auth/me'),
  register: (credentials: { username: string; password: string }) =>
    request<AuthUser>('/auth/register', { method: 'POST', body: JSON.stringify(credentials) }),
  login: (credentials: { username: string; password: string }) =>
    request<AuthUser>('/auth/login', { method: 'POST', body: JSON.stringify(credentials) }),
  logout: () => request<void>('/auth/logout', { method: 'POST' }),
  list: (filters: OrderFilters) => {
    const query = new URLSearchParams({
      q: filters.q,
      page: String(filters.page),
      page_size: String(filters.page_size),
      sort_by: filters.sort_by ?? 'created_at',
      sort_order: filters.sort_order ?? 'desc',
    })
    if (filters.status) query.set('status', filters.status)
    return request<OrderPage>(`/work-orders?${query}`)
  },
  detail: (id: number) => request<OrderDetail>(`/work-orders/${id}`),
  create: (input: OrderInput) =>
    request<OrderDetail>('/work-orders', { method: 'POST', body: JSON.stringify(input) }),
  update: (id: number, target_status: Status, note: string) =>
    request<OrderDetail>(`/work-orders/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ target_status, note: note.trim() || null }),
    }),
}
