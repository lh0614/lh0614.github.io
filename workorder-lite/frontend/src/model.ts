export const statusLabels = {
  pending: '待处理',
  in_progress: '处理中',
  completed: '已完成',
  cancelled: '已取消',
} as const

export type Status = keyof typeof statusLabels
export const statuses = Object.keys(statusLabels) as Status[]
export const transitions: Record<Status, Status[]> = {
  pending: ['in_progress', 'cancelled'],
  in_progress: ['completed', 'cancelled'],
  completed: [],
  cancelled: [],
}

export const statusColors: Record<Status, 'warning' | 'primary' | 'success' | 'info'> = {
  pending: 'warning',
  in_progress: 'primary',
  completed: 'success',
  cancelled: 'info',
}

export const priorityLabels = { 1: '低', 2: '普通', 3: '高' } as const
export type Priority = keyof typeof priorityLabels
export const priorities: Priority[] = [1, 2, 3]
export type SortField = 'created_at' | 'priority'
export type SortOrder = 'asc' | 'desc'
export const pageSizes = [10, 20, 50, 100]

export interface OrderFilters {
  q: string
  status: Status | ''
  page: number
  page_size: number
  sort_by?: SortField
  sort_order?: SortOrder
}

export interface AuthUser {
  id: number
  username: string
  role: 'USER' | 'ADMIN'
}

export interface OrderSummary {
  id: number
  title: string
  creator_id: number | null
  legacy_imported: boolean
  priority: Priority
  requester_name: string
  requester_email: string | null
  status: Status
  created_at: string
  updated_at: string
}

export interface HistoryEntry {
  id: number
  actor_id: number | null
  from_status: Status | null
  to_status: Status
  note: string | null
  changed_at: string
}

export interface OrderDetail extends OrderSummary {
  description: string
  status_history: HistoryEntry[]
}

export interface OrderInput {
  priority?: Priority
  title: string
  description: string
  requester_name: string
  requester_email: string | null
}

export interface OrderPage {
  items: OrderSummary[]
  total: number
  page: number
  page_size: number
}

export function formatDate(value: string): string {
  return new Intl.DateTimeFormat('zh-CN', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(value))
}
