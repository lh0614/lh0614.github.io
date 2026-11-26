// 启航台领域模型：状态结构、深度校验、门禁规则与保存顺序都集中在这里，
// 界面只调用 commit / resetState，不直接改状态，避免校验散落在各个组件里。

export type Role = '执行者' | '审批者'
export type TaskState = 'todo' | 'doing' | 'pass'
export type RiskState = 'open' | 'pending' | 'waived' | 'resolved'
export type ReleaseStatus = 'review' | 'released' | 'rolledback'

export interface Task {
  id: string
  title: string
  owner: string
  group: string
  critical: boolean
  dependency: string[]
  state: TaskState
  evidence: string
}

export interface Risk {
  id: string
  title: string
  owner: string
  severity: 'block' | 'watch'
  state: RiskState
  reason: string
}

export interface AuditEntry {
  id: string
  at: string
  role: Role
  target: string
  action: string
  detail: string
}

export interface ReleaseStateData {
  schemaVersion: number
  revision: number
  status: ReleaseStatus
  tasks: Task[]
  risks: Risk[]
  audit: AuditEntry[]
}

export const ROLES: Role[] = ['执行者', '审批者']
export const TASK_STATES: TaskState[] = ['todo', 'doing', 'pass']
export const RISK_STATES: RiskState[] = ['open', 'pending', 'waived', 'resolved']
export const RELEASE_STATUSES: ReleaseStatus[] = ['review', 'released', 'rolledback']

export const TASK_STATE_LABEL: Record<TaskState, string> = {
  todo: '未开始',
  doing: '进行中',
  pass: '已通过',
}
export const RISK_STATE_LABEL: Record<RiskState, string> = {
  open: '待处置',
  pending: '豁免待审',
  waived: '已豁免',
  resolved: '已解决',
}
export const RELEASE_STATUS_LABEL: Record<ReleaseStatus, string> = {
  review: '待发布',
  released: '已发布',
  rolledback: '已回滚',
}

// 数据结构有变更时同时升级版本号与存储键，旧键不再读取也不覆盖。
export const SCHEMA_VERSION = 3
export const STORAGE_KEY = 'release-gate-state-v3'

export const RELEASE = {
  name: '移动端结算改版',
  code: 'RLS-241',
  version: 'v2.14.0',
  owner: '林夏',
  window: '11 月 27 日 20:00–21:30（北京时间）',
} as const

interface TaskSeed {
  id: string
  title: string
  owner: string
  group: string
  critical: boolean
  dependency: string[]
}

interface RiskSeed {
  id: string
  title: string
  owner: string
  severity: 'block' | 'watch'
}

const TASK_SEEDS: TaskSeed[] = [
  {
    id: 'T01',
    title: '接口契约',
    owner: '周宁',
    group: '服务端',
    critical: true,
    dependency: [],
  },
  {
    id: 'T02',
    title: '支付幂等验证',
    owner: '程言',
    group: '服务端',
    critical: true,
    dependency: ['T01'],
  },
  {
    id: 'T03',
    title: '安卓弱网回归',
    owner: '高然',
    group: '客户端',
    critical: true,
    dependency: ['T02'],
  },
  {
    id: 'T04',
    title: 'iOS 结算验收',
    owner: '姜宁',
    group: '客户端',
    critical: false,
    dependency: ['T01'],
  },
  {
    id: 'T05',
    title: '监控告警确认',
    owner: '林夏',
    group: '运维',
    critical: false,
    dependency: [],
  },
  {
    id: 'T06',
    title: '回滚预案演练',
    owner: '林夏',
    group: '运维',
    critical: true,
    dependency: [],
  },
]

const RISK_SEEDS: RiskSeed[] = [
  { id: 'R01', title: '安卓弱网回执重复', owner: '高然', severity: 'block' },
  { id: 'R02', title: '旧版本埋点延迟', owner: '林夏', severity: 'watch' },
]

const SEED_TASK_STATE: Record<string, { state: TaskState; evidence: string }> = {
  T01: { state: 'pass', evidence: '结算接口契约核对完成，兼容字段检查通过。' },
  T02: { state: 'doing', evidence: '' },
  T03: { state: 'todo', evidence: '' },
  T04: { state: 'pass', evidence: '设备验收清单通过。' },
  T05: { state: 'pass', evidence: '告警接收人已确认。' },
  T06: { state: 'todo', evidence: '' },
}

export const TASK_IDS = TASK_SEEDS.map(item => item.id)
export const RISK_IDS = RISK_SEEDS.map(item => item.id)

export function seed(): ReleaseStateData {
  return {
    schemaVersion: SCHEMA_VERSION,
    revision: 1,
    status: 'review',
    tasks: TASK_SEEDS.map(item => ({
      ...item,
      dependency: [...item.dependency],
      state: SEED_TASK_STATE[item.id].state,
      evidence: SEED_TASK_STATE[item.id].evidence,
    })),
    risks: RISK_SEEDS.map(item => ({ ...item, state: 'open', reason: '' })),
    audit: [
      {
        id: 'A-0002',
        at: '2026-11-25T01:10:00.000Z',
        role: '执行者',
        target: 'T01',
        action: '更新验收状态',
        detail: '接口契约 / 已通过',
      },
      {
        id: 'A-0001',
        at: '2026-11-25T00:45:00.000Z',
        role: '执行者',
        target: RELEASE.code,
        action: '建立发布批次',
        detail: '移动端结算改版 v2.14.0',
      },
    ],
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function oneOf<T extends string>(options: readonly T[], value: unknown): value is T {
  return typeof value === 'string' && (options as readonly string[]).includes(value)
}

/**
 * 深度校验：版本、固定编号、字段、状态枚举、前置引用与记录结构。
 * 结构不符即按损坏数据处理，不做部分修复。
 */
export function isValidState(value: unknown): value is ReleaseStateData {
  if (!isRecord(value)) return false
  if (value.schemaVersion !== SCHEMA_VERSION) return false
  if (typeof value.revision !== 'number' || !Number.isInteger(value.revision) || value.revision < 0)
    return false
  if (!oneOf(RELEASE_STATUSES, value.status)) return false
  if (!Array.isArray(value.tasks) || value.tasks.length !== TASK_SEEDS.length) return false
  if (!Array.isArray(value.risks) || value.risks.length !== RISK_SEEDS.length) return false
  if (!Array.isArray(value.audit)) return false

  const seenTasks = new Set<string>()
  for (const task of value.tasks) {
    if (!isRecord(task)) return false
    const meta = TASK_SEEDS.find(item => item.id === task.id)
    if (!meta || seenTasks.has(meta.id)) return false
    seenTasks.add(meta.id)
    if (task.title !== meta.title || task.owner !== meta.owner || task.group !== meta.group)
      return false
    if (task.critical !== meta.critical) return false
    if (!Array.isArray(task.dependency)) return false
    if (task.dependency.join(',') !== meta.dependency.join(',')) return false
    if (task.dependency.some(id => typeof id !== 'string' || !TASK_IDS.includes(id))) return false
    if (!oneOf(TASK_STATES, task.state)) return false
    if (typeof task.evidence !== 'string') return false
  }

  const seenRisks = new Set<string>()
  for (const risk of value.risks) {
    if (!isRecord(risk)) return false
    const meta = RISK_SEEDS.find(item => item.id === risk.id)
    if (!meta || seenRisks.has(meta.id)) return false
    seenRisks.add(meta.id)
    if (risk.title !== meta.title || risk.owner !== meta.owner) return false
    if (risk.severity !== meta.severity) return false
    if (!oneOf(RISK_STATES, risk.state)) return false
    if (typeof risk.reason !== 'string') return false
  }

  const seenAudits = new Set<string>()
  for (const entry of value.audit) {
    if (!isRecord(entry)) return false
    if (typeof entry.id !== 'string' || !entry.id || seenAudits.has(entry.id)) return false
    seenAudits.add(entry.id)
    if (typeof entry.at !== 'string' || !Number.isFinite(Date.parse(entry.at))) return false
    if (!oneOf(ROLES, entry.role)) return false
    if (typeof entry.target !== 'string' || !entry.target) return false
    if (typeof entry.action !== 'string' || !entry.action) return false
    if (typeof entry.detail !== 'string') return false
  }

  return true
}

function getStorage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage
  } catch {
    return null
  }
}

export interface LoadResult {
  state: ReleaseStateData
  raw: string
  corrupt: boolean
}

/**
 * 读取本机档案。数据缺失时载入种子；损坏时保留原始文本并提示，
 * 在用户确认重置前不写入存储。
 */
export function loadState(storage: Storage | null = getStorage()): LoadResult {
  const fallback = seed()
  if (!storage) return { state: fallback, raw: '', corrupt: false }
  let raw: string | null = null
  try {
    raw = storage.getItem(STORAGE_KEY)
  } catch {
    return { state: fallback, raw: '', corrupt: true }
  }
  if (raw === null) return { state: fallback, raw: '', corrupt: false }
  try {
    const parsed: unknown = JSON.parse(raw)
    if (isValidState(parsed)) return { state: parsed, raw, corrupt: false }
  } catch {
    // 交给下方统一按损坏数据处理。
  }
  return { state: fallback, raw, corrupt: true }
}

export interface WriteResult {
  ok: boolean
  state?: ReleaseStateData
  error?: string
}

export function writeState(
  state: ReleaseStateData,
  storage: Storage | null = getStorage()
): WriteResult {
  const next: ReleaseStateData = {
    ...JSON.parse(JSON.stringify(state)),
    revision: state.revision + 1,
  }
  if (!storage) return { ok: false, error: '本机存储不可用，变更未保存。' }
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(next))
    return { ok: true, state: next }
  } catch {
    return { ok: false, error: '保存失败，已保留原有数据与记录。' }
  }
}

export function resetState(storage: Storage | null = getStorage()): WriteResult {
  const fresh = seed()
  if (!storage) return { ok: false, error: '本机存储不可用，无法重置。' }
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(fresh))
    return { ok: true, state: fresh }
  } catch {
    return { ok: false, error: '重置失败，原始数据仍然保留。' }
  }
}

export interface GateBlocker {
  id: string
  kind: 'task' | 'risk'
  text: string
}

/** 放行门禁：关键项通过且有证据，阻断风险不带 open / pending。 */
export function gateBlockers(state: ReleaseStateData): GateBlocker[] {
  const list: GateBlocker[] = []
  for (const task of state.tasks) {
    if (!task.critical) continue
    if (task.state !== 'pass') {
      list.push({ id: task.id, kind: 'task', text: `${task.id} ${task.title}待通过` })
    } else if (!task.evidence.trim()) {
      list.push({ id: task.id, kind: 'task', text: `${task.id} ${task.title}缺少证据` })
    }
  }
  for (const risk of state.risks) {
    if (risk.severity !== 'block') continue
    if (risk.state === 'open') {
      list.push({ id: risk.id, kind: 'risk', text: `${risk.id} ${risk.title}未处理` })
    } else if (risk.state === 'pending') {
      list.push({ id: risk.id, kind: 'risk', text: `${risk.id} ${risk.title}豁免待审` })
    }
  }
  return list
}

export function gateReasons(state: ReleaseStateData): string[] {
  return gateBlockers(state).map(item => item.text)
}

export function blockingRisks(state: ReleaseStateData): Risk[] {
  return state.risks.filter(
    risk => risk.severity === 'block' && (risk.state === 'open' || risk.state === 'pending')
  )
}

export function isActionable(task: Task, state: ReleaseStateData): boolean {
  return (
    state.status === 'review' &&
    task.state !== 'pass' &&
    task.dependency.every(id => state.tasks.find(item => item.id === id)?.state === 'pass')
  )
}

export function actionableTasks(state: ReleaseStateData): Task[] {
  return state.tasks.filter(task => isActionable(task, state))
}

export function criticalPassed(state: ReleaseStateData): number {
  return state.tasks.filter(task => task.critical && task.state === 'pass').length
}

export type RiskAction = 'resolve' | 'request-waiver' | 'approve-waiver' | 'reject-waiver'

export type Mutation =
  | { type: 'task'; id: string; state: TaskState; evidence: string }
  | { type: 'risk'; id: string; action: RiskAction; reason: string }
  | { type: 'release' }
  | { type: 'rollback'; reason: string }

export interface CommitResult {
  ok: boolean
  message: string
  state?: ReleaseStateData
}

function clone(state: ReleaseStateData): ReleaseStateData {
  return JSON.parse(JSON.stringify(state)) as ReleaseStateData
}

function reject(message: string): CommitResult {
  return { ok: false, message }
}

function auditId(state: ReleaseStateData): string {
  return `A-${Date.now().toString(36)}-${state.audit.length + 1}`
}

/**
 * 统一状态更新：校验 → 生成下一版状态与审计 → 先落盘 → 成功后才交给界面。
 * 任何校验失败或写入失败都不改变已保存数据，也不追加虚构活动。
 */
export function commit(
  current: ReleaseStateData,
  role: Role,
  mutation: Mutation,
  storage: Storage | null = getStorage()
): CommitResult {
  const next = clone(current)
  let target = ''
  let action = ''
  let detail = ''
  let message = ''

  if (mutation.type === 'task') {
    if (next.status !== 'review') return reject('发布档案已冻结，无法修改验收项。')
    if (role !== '执行者') return reject('只有执行者可以更新验收项。')
    const task = next.tasks.find(item => item.id === mutation.id)
    if (!task) return reject('未找到该验收项。')
    if (!oneOf(TASK_STATES, mutation.state)) return reject('无效的验收状态。')
    const evidence = mutation.evidence.trim()
    const unmet = task.dependency.filter(
      id => next.tasks.find(item => item.id === id)?.state !== 'pass'
    )
    if (mutation.state === 'pass' && unmet.length)
      return reject(`前置验收尚未通过：${unmet.join('、')}。`)
    if (mutation.state === 'pass' && task.critical && !evidence)
      return reject('关键项通过前请填写证据。')
    const dependents = next.tasks.filter(
      item => item.dependency.includes(task.id) && item.state === 'pass'
    )
    if (mutation.state !== 'pass' && task.state === 'pass' && dependents.length)
      return reject(`仍有已通过的依赖项：${dependents.map(item => item.id).join('、')}。`)
    if (task.state === mutation.state && task.evidence === evidence)
      return reject('验收状态与证据没有变化。')
    task.state = mutation.state
    task.evidence = evidence
    target = task.id
    action = '更新验收状态'
    detail = `${task.title} / ${TASK_STATE_LABEL[mutation.state]}`
    message = '验收已保存。'
  } else if (mutation.type === 'risk') {
    if (next.status !== 'review') return reject('发布档案已冻结，无法处置风险。')
    const risk = next.risks.find(item => item.id === mutation.id)
    if (!risk) return reject('未找到该风险。')
    const reason = mutation.reason.trim()
    if (!reason) return reject('请填写处理说明。')
    if (mutation.action === 'resolve' || mutation.action === 'request-waiver') {
      if (role !== '执行者') return reject('只有执行者可以处置开放风险。')
      if (risk.state !== 'open') return reject('该风险已有处置结果，等待审批者复核。')
      if (mutation.action === 'resolve') {
        risk.state = 'resolved'
        risk.reason = reason
        action = '解决风险'
      } else if (risk.severity === 'block') {
        risk.state = 'pending'
        risk.reason = reason
        action = '申请豁免'
      } else {
        return reject('观察项可直接解决，无需申请豁免。')
      }
    } else {
      if (role !== '审批者') return reject('只有审批者可以审核豁免。')
      if (risk.state !== 'pending') return reject('该风险没有待审豁免。')
      if (mutation.action === 'approve-waiver') {
        risk.state = 'waived'
        action = '批准豁免'
      } else {
        risk.state = 'open'
        action = '退回处理'
      }
    }
    target = risk.id
    detail = reason
    message = '风险处理已保存。'
  } else if (mutation.type === 'release') {
    if (role !== '审批者') return reject('只有审批者可以确认发布。')
    if (next.status !== 'review') return reject('当前档案不在待发布状态。')
    const blockers = gateBlockers(next)
    if (blockers.length) return reject(`仍有 ${blockers.length} 项未满足：${blockers[0].text}。`)
    next.status = 'released'
    target = RELEASE.code
    action = '确认发布'
    detail = `${RELEASE.name} ${RELEASE.version}`
    message = '发布已确认。'
  } else {
    if (role !== '审批者') return reject('只有审批者可以确认回滚。')
    if (next.status !== 'released') return reject('只有已发布版本可以回滚。')
    const reason = mutation.reason.trim()
    if (!reason) return reject('请填写回滚原因。')
    next.status = 'rolledback'
    target = RELEASE.code
    action = '确认回滚'
    detail = reason
    message = '批次已回滚。'
  }

  next.audit.unshift({
    id: auditId(next),
    at: new Date().toISOString(),
    role,
    target,
    action,
    detail,
  })
  const written = writeState(next, storage)
  if (!written.ok) return reject(written.error as string)
  return { ok: true, message, state: written.state }
}

function csvCell(input: string): string {
  let value = String(input ?? '')
  if (/^[=+\-@\t\r]/.test(value)) value = `'${value}`
  return `"${value.replaceAll('"', '""')}"`
}

/** 始终导出全部六项，不受清单筛选影响。 */
export function csv(state: ReleaseStateData): string {
  const rows = [
    ['编号', '名称', '关键性', '状态', '前置编号', '证据'],
    ...state.tasks.map(task => [
      task.id,
      task.title,
      task.critical ? '关键' : '非关键',
      TASK_STATE_LABEL[task.state],
      task.dependency.join(' / ') || '无',
      task.evidence,
    ]),
  ]
  return rows.map(row => row.map(csvCell).join(',')).join('\r\n')
}
