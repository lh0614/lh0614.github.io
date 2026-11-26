<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import {
  RELEASE,
  RELEASE_STATUS_LABEL,
  RISK_STATE_LABEL,
  ROLES,
  TASK_STATES,
  TASK_STATE_LABEL,
  blockingRisks,
  commit,
  criticalPassed,
  csv,
  gateBlockers,
  isActionable,
  loadState,
  resetState,
  type CommitResult,
  type GateBlocker,
  type ReleaseStateData,
  type ReleaseStatus,
  type Risk,
  type RiskAction,
  type RiskState,
  type Role,
  type Task,
  type TaskState,
} from './model'

const PAGES = ['overview', 'checklist', 'risks', 'activity'] as const
type Page = (typeof PAGES)[number]

const PAGE_LABEL: Record<Page, string> = {
  overview: '发布总览',
  checklist: '验收清单',
  risks: '阻断与豁免',
  activity: '操作记录',
}
const PAGE_ICON: Record<Page, string> = {
  overview: '▦',
  checklist: '☷',
  risks: '◇',
  activity: '≋',
}

const loaded = loadState()
const state = ref<ReleaseStateData>(loaded.state)
const corrupt = ref(loaded.corrupt)
const role = ref<Role>('执行者')
const active = ref<Page>(pageFromHash())
const toast = ref('')
const focused = ref('')

const search = ref('')
const stateFilter = ref<'' | TaskState>('')
const onlyActionable = ref(false)
const auditRole = ref<'' | Role>('')
const auditAction = ref('')

interface TaskDialog {
  kind: 'task'
  id: string
  title: string
  description: string
  readOnly: boolean
  state: TaskState
  evidence: string
}
interface RiskDialog {
  kind: 'risk'
  id: string
  title: string
  description: string
  action: RiskAction
  reason: string
  options: Array<{ value: RiskAction; label: string }>
}
interface ReleaseDialog {
  kind: 'release'
  title: string
  description: string
}
interface RollbackDialog {
  kind: 'rollback'
  title: string
  description: string
  reason: string
}
interface InfoDialog {
  kind: 'info'
  title: string
  description: string
}
interface ResetDialog {
  kind: 'reset'
  title: string
  description: string
}
type DialogState =
  | TaskDialog
  | RiskDialog
  | ReleaseDialog
  | RollbackDialog
  | InfoDialog
  | ResetDialog

const dialog = ref<DialogState | null>(null)
const dialogError = ref('')
const dialogRef = ref<HTMLFormElement | null>(null)
let trigger: HTMLElement | null = null
let toastTimer: number | undefined

const taskDialog = computed(() => {
  const current = dialog.value
  return current?.kind === 'task' ? current : null
})
const editableTask = computed(() => {
  const current = taskDialog.value
  return current && !current.readOnly ? current : null
})
const riskDialog = computed(() => {
  const current = dialog.value
  return current?.kind === 'risk' ? current : null
})
const rollbackDialog = computed(() => {
  const current = dialog.value
  return current?.kind === 'rollback' ? current : null
})
const dialogTitle = computed(() => dialog.value?.title ?? '')
const dialogDescription = computed(() => dialog.value?.description ?? '')
const dialogConfirmable = computed(() => {
  const current = dialog.value
  if (!current) return false
  if (current.kind === 'task') return !current.readOnly
  return current.kind !== 'info'
})
const dialogConfirmLabel = computed(() => {
  const current = dialog.value
  if (!current) return '关闭'
  if (current.kind === 'task') return '保存验收'
  if (current.kind === 'risk') return '保存处理'
  if (current.kind === 'release') return '确认发布'
  if (current.kind === 'rollback') return '确认回滚'
  if (current.kind === 'reset') return '确认重置'
  return '关闭'
})

const locked = computed(() => state.value.status !== 'review')
const canEditTasks = computed(
  () => !corrupt.value && state.value.status === 'review' && role.value === '执行者'
)
const blockers = computed(() => gateBlockers(state.value))
const passedCount = computed(() => state.value.tasks.filter(task => task.state === 'pass').length)
const criticalTotal = computed(() => state.value.tasks.filter(task => task.critical).length)
const criticalCount = computed(() => criticalPassed(state.value))
const blockingCount = computed(() => blockingRisks(state.value).length)
const pendingCount = computed(
  () => state.value.risks.filter(risk => risk.state === 'pending').length
)
const nextTasks = computed(() => state.value.tasks.filter(task => task.state !== 'pass'))
const auditActions = computed(() => [...new Set(state.value.audit.map(item => item.action))])

const filteredTasks = computed(() => {
  const needle = search.value.trim().toLowerCase()
  return state.value.tasks.filter(task => {
    if (stateFilter.value && task.state !== stateFilter.value) return false
    if (onlyActionable.value && !isActionable(task, state.value)) return false
    if (!needle) return true
    return `${task.id} ${task.title} ${task.owner} ${task.group}`.toLowerCase().includes(needle)
  })
})
const filteredAudits = computed(() =>
  state.value.audit.filter(
    item =>
      (!auditRole.value || item.role === auditRole.value) &&
      (!auditAction.value || item.action === auditAction.value)
  )
)
const filterCleared = computed(() => !auditRole.value && !auditAction.value)

function pageFromHash(): Page {
  const key = location.hash.replace(/^#\/?/, '')
  return (PAGES as readonly string[]).includes(key) ? (key as Page) : 'overview'
}
function onHashChange() {
  active.value = pageFromHash()
}
onMounted(() => window.addEventListener('hashchange', onHashChange))
onBeforeUnmount(() => {
  window.removeEventListener('hashchange', onHashChange)
  if (toastTimer) window.clearTimeout(toastTimer)
})

function notify(message: string) {
  toast.value = message
  if (toastTimer) window.clearTimeout(toastTimer)
  toastTimer = window.setTimeout(() => {
    toast.value = ''
  }, 2800)
}

function badgeClass(key: TaskState | RiskState | ReleaseStatus): string {
  if (key === 'pass' || key === 'released' || key === 'waived' || key === 'resolved') return 'ok'
  if (key === 'doing') return 'active'
  if (key === 'open' || key === 'pending' || key === 'review') return 'wait'
  return ''
}

function formatTime(value: string): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return new Intl.DateTimeFormat('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date)
}

function info(title: string, description: string) {
  dialog.value = { kind: 'info', title, description }
}

function guardWritable(): boolean {
  if (!corrupt.value) return true
  info('需要先重置数据', '本机存在无法读取的发布档案，确认重置后才能继续写入。')
  return false
}

function openTask(task: Task) {
  const editable = canEditTasks.value
  const preconditions = task.dependency.length ? task.dependency.join('、') : '无'
  const hint = task.critical ? '关键项通过前必须填写证据。' : '保存状态与验收证据。'
  dialog.value = {
    kind: 'task',
    id: task.id,
    title: task.title,
    description: editable
      ? `前置验收：${preconditions}。${hint}`
      : `${task.evidence || '尚未填写证据。'} 当前状态：${TASK_STATE_LABEL[task.state]}。`,
    readOnly: !editable,
    state: task.state,
    evidence: task.evidence,
  }
}

function riskOptions(risk: Risk): Array<{ value: RiskAction; label: string }> {
  if (corrupt.value || state.value.status !== 'review') return []
  if (risk.state === 'open' && role.value === '执行者') {
    const options: Array<{ value: RiskAction; label: string }> = [
      { value: 'resolve', label: '解决风险' },
    ]
    if (risk.severity === 'block') options.push({ value: 'request-waiver', label: '申请豁免' })
    return options
  }
  if (risk.state === 'pending' && role.value === '审批者') {
    return [
      { value: 'approve-waiver', label: '批准豁免' },
      { value: 'reject-waiver', label: '退回处理' },
    ]
  }
  return []
}

function openRisk(risk: Risk) {
  const options = riskOptions(risk)
  if (!options.length) {
    const hint = locked.value
      ? '发布档案已冻结，当前仅可查看。'
      : risk.state === 'pending'
      ? '豁免待审，等待审批者审核。'
      : '当前角色或状态没有可执行的处置。'
    info(
      risk.title,
      `${risk.reason || '暂无处置说明。'} 当前状态：${RISK_STATE_LABEL[risk.state]}。${hint}`
    )
    return
  }
  dialog.value = {
    kind: 'risk',
    id: risk.id,
    title: risk.title,
    description: risk.reason ? `前次说明：${risk.reason}` : '处置说明会保留在操作记录中。',
    action: options[0].value,
    reason: '',
    options,
  }
}

function openRelease() {
  if (!guardWritable() || state.value.status !== 'review') return
  if (blockers.value.length) {
    info('暂不能放行', `${blockers.value.map(item => item.text).join('；')}。`)
    return
  }
  if (role.value !== '审批者') {
    info('等待审批者', '切换到审批者角色后确认发布。')
    return
  }
  dialog.value = {
    kind: 'release',
    title: `确认发布 ${RELEASE.version}`,
    description: '发布后验收与风险记录将冻结，仍可填写原因后回滚。',
  }
}

function openRollback() {
  if (!guardWritable() || state.value.status !== 'released') return
  if (role.value !== '审批者') {
    info('等待审批者', '请由审批者填写回滚原因。')
    return
  }
  dialog.value = {
    kind: 'rollback',
    title: `回滚 ${RELEASE.version}`,
    description: '回滚将结束当前批次，并保留全部操作记录。',
    reason: '',
  }
}

function openReset() {
  dialog.value = {
    kind: 'reset',
    title: '重置本机档案',
    description: corrupt.value
      ? '当前本机数据无法读取，原始文本会在重置后被替换。确认恢复演示数据？'
      : '将清除当前本机发布档案，恢复 PRD 初始数据，此操作不可撤销。',
  }
}

function closeDialog() {
  dialog.value = null
  dialogError.value = ''
}

function finish(result: CommitResult) {
  if (!result.ok) {
    if (dialog.value) dialogError.value = result.message
    else notify(result.message)
    return
  }
  state.value = result.state as ReleaseStateData
  dialog.value = null
  notify(result.message)
}

function confirmDialog() {
  const current = dialog.value
  if (!current) return
  dialogError.value = ''
  if (current.kind === 'task') {
    if (current.readOnly) return closeDialog()
    finish(
      commit(state.value, role.value, {
        type: 'task',
        id: current.id,
        state: current.state,
        evidence: current.evidence,
      })
    )
    return
  }
  if (current.kind === 'risk') {
    finish(
      commit(state.value, role.value, {
        type: 'risk',
        id: current.id,
        action: current.action,
        reason: current.reason,
      })
    )
    return
  }
  if (current.kind === 'release') {
    finish(commit(state.value, role.value, { type: 'release' }))
    return
  }
  if (current.kind === 'rollback') {
    finish(commit(state.value, role.value, { type: 'rollback', reason: current.reason }))
    return
  }
  if (current.kind === 'reset') {
    const result = resetState()
    if (!result.ok) {
      dialogError.value = result.error as string
      return
    }
    state.value = result.state as ReleaseStateData
    corrupt.value = false
    search.value = ''
    stateFilter.value = ''
    onlyActionable.value = false
    auditRole.value = ''
    auditAction.value = ''
    dialog.value = null
    notify('已恢复演示数据。')
  }
}

function exportCsv() {
  try {
    const blob = new Blob([`\ufeff${csv(state.value)}`], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `${RELEASE.code}-验收清单.csv`
    document.body.appendChild(link)
    link.click()
    link.remove()
    window.setTimeout(() => URL.revokeObjectURL(url), 0)
    notify('已导出验收清单。')
  } catch {
    notify('导出失败，请稍后重试。')
  }
}

function clearAuditFilters() {
  auditRole.value = ''
  auditAction.value = ''
}

function focusTarget(blocker: GateBlocker) {
  focused.value = blocker.id
  if (blocker.kind === 'task') {
    search.value = ''
    stateFilter.value = ''
    onlyActionable.value = false
  }
}

watch(dialog, async value => {
  dialogError.value = ''
  if (value) {
    trigger = document.activeElement as HTMLElement | null
    await nextTick()
    dialogRef.value?.querySelector<HTMLElement>('select, textarea, input, button')?.focus()
  } else if (trigger) {
    const element = trigger
    trigger = null
    element.focus?.()
  }
})
</script>

<template>
  <div class="layout">
    <aside class="rail">
      <a class="brand" href="#/overview">
        <span class="brand-mark" aria-hidden="true">
          <i></i>
          <b></b>
        </span>
        <span>
          启航台
          <small>Release Desk</small>
        </span>
      </a>
      <div class="release-picker">
        <span class="version-dot" aria-hidden="true" />
        <span>
          <strong>{{ RELEASE.name }}</strong>
          <small>{{ RELEASE.code }} / {{ RELEASE.version }}</small>
        </span>
      </div>
      <nav aria-label="发布工作台">
        <a
          v-for="page in PAGES"
          :key="page"
          :href="`#/${page}`"
          :aria-current="active === page ? 'page' : undefined"
        >
          <span class="nav-icon" aria-hidden="true">{{ PAGE_ICON[page] }}</span>
          {{ PAGE_LABEL[page] }}
        </a>
      </nav>
      <div class="rail-end">
        <span>本机演示档案 · 数据仅保存在此浏览器</span>
        <button type="button" class="reset-link" @click="openReset">重置演示数据</button>
      </div>
    </aside>

    <main class="main">
      <header class="topbar">
        <div class="location">
          发布工作台
          <span aria-hidden="true">/</span>
          <strong>{{ PAGE_LABEL[active] }}</strong>
        </div>
        <label class="role-control">
          当前角色
          <select v-model="role" data-testid="role-select">
            <option v-for="item in ROLES" :key="item" :value="item">{{ item }}</option>
          </select>
        </label>
      </header>

      <div class="page">
        <div v-if="corrupt" class="notice" role="alert" data-testid="corrupt-notice">
          <span>发现无法读取的本机发布档案，原始数据已保留，确认重置前不会覆盖。</span>
          <button type="button" class="button" @click="openReset">确认重置</button>
        </div>

        <template v-if="active === 'overview'">
          <section class="hero">
            <div>
              <span class="badge" :class="badgeClass(state.status)" data-testid="release-status">
                {{ RELEASE_STATUS_LABEL[state.status] }}
              </span>
              <h1>{{ RELEASE.name }}</h1>
              <p>
                {{ RELEASE.code }} / {{ RELEASE.version }} · 负责人 {{ RELEASE.owner }}
                <br />
                {{ RELEASE.window }}
              </p>
              <div class="hero-action">
                <button
                  v-if="state.status === 'review'"
                  type="button"
                  class="button primary"
                  data-testid="release-check"
                  @click="openRelease"
                >
                  检查放行条件
                </button>
                <button
                  v-else-if="state.status === 'released'"
                  type="button"
                  class="button primary"
                  data-testid="rollback-open"
                  @click="openRollback"
                >
                  申请回滚
                </button>
                <a class="button" href="#/checklist">查看验收清单</a>
              </div>
            </div>
            <div class="gate-visual">
              <strong>
                {{
                  state.status === 'released'
                    ? '该批次已发布'
                    : state.status === 'rolledback'
                    ? '该批次已回滚'
                    : blockers.length
                    ? `仍有 ${blockers.length} 项需要处理`
                    : '放行条件已满足'
                }}
              </strong>
              <p>关键项通过且阻断清零后，由审批者确认发布。</p>
              <div class="track">
                <span class="track-item" :class="{ ok: state.tasks[0].state === 'pass' }">
                  <i />
                  接口契约
                </span>
                <span class="track-item" :class="{ ok: criticalCount === criticalTotal }">
                  <i />
                  关键验收
                </span>
                <span class="track-item" :class="{ ok: blockingCount === 0 }">
                  <i />
                  风险清零
                </span>
                <span class="track-item" :class="{ ok: state.status === 'released' }">
                  <i />
                  发布
                </span>
              </div>
            </div>
          </section>

          <section class="summary" aria-label="验收进度">
            <article class="metric">
              <span>已通过</span>
              <strong>{{ passedCount }} / {{ state.tasks.length }}</strong>
              <small>本批次验收项</small>
            </article>
            <article class="metric">
              <span>关键项</span>
              <strong>{{ criticalCount }} / {{ criticalTotal }}</strong>
              <small>关键项需填写证据</small>
            </article>
            <article class="metric">
              <span>阻断风险</span>
              <strong data-testid="blocking-count">{{ blockingCount }}</strong>
              <small>待审豁免 {{ pendingCount }} 项</small>
            </article>
          </section>

          <div class="columns">
            <section class="panel">
              <div class="panel-head">
                <h2>接下来的验收</h2>
                <a href="#/checklist">查看全部</a>
              </div>
              <div v-for="task in nextTasks" :key="task.id" class="row" :id="`overview-${task.id}`">
                <div class="row-main">
                  <span class="item-id">{{ task.id }}</span>
                  <div>
                    <strong>{{ task.title }}</strong>
                    <p>
                      {{ task.group }} / {{ task.owner }}
                      <span v-if="task.critical">/ 必验</span>
                    </p>
                  </div>
                </div>
                <div class="row-end">
                  <span class="badge" :class="badgeClass(task.state)">
                    {{ TASK_STATE_LABEL[task.state] }}
                  </span>
                  <button type="button" class="button" @click="openTask(task)">查看</button>
                </div>
              </div>
              <div v-if="!nextTasks.length" class="empty">验收项已全部通过。</div>
              <div class="panel-foot">
                <button type="button" class="button" @click="exportCsv">导出完整清单</button>
              </div>
            </section>

            <section class="panel right-card">
              <div class="panel-head">
                <h2>放行检查</h2>
                <span class="count">{{ blockers.length }} 项</span>
              </div>
              <a
                v-for="item in blockers"
                :key="item.id"
                class="reason"
                :href="item.kind === 'task' ? '#/checklist' : '#/risks'"
                :data-testid="`blocker-${item.id}`"
                @click="focusTarget(item)"
              >
                {{ item.text }}
              </a>
              <p v-if="!blockers.length" class="ok-line">全部放行检查已通过。</p>
              <p v-if="state.status !== 'review'" class="muted">
                该批次已{{ state.status === 'released' ? '发布' : '回滚' }}，门禁条件仅作历史记录。
              </p>
            </section>
          </div>
        </template>

        <template v-else-if="active === 'checklist'">
          <div class="heading">
            <div>
              <span class="eyebrow">验收工作流</span>
              <h1>验收清单</h1>
              <p>关键项通过前需补齐证据。存在前置项时，按依赖顺序验收。</p>
            </div>
            <div class="toolbar">
              <input
                v-model="search"
                type="search"
                autocomplete="off"
                aria-label="搜索验收项"
                placeholder="搜索名称、负责人…"
                data-testid="task-search"
              />
              <select v-model="stateFilter" aria-label="筛选状态" data-testid="task-filter">
                <option value="">全部状态</option>
                <option v-for="key in TASK_STATES" :key="key" :value="key">
                  {{ TASK_STATE_LABEL[key] }}
                </option>
              </select>
              <label class="switch">
                <input v-model="onlyActionable" type="checkbox" data-testid="only-actionable" />
                只看当前可处理
              </label>
              <button type="button" class="button" data-testid="export-csv" @click="exportCsv">
                导出清单
              </button>
            </div>
          </div>

          <section class="panel">
            <div class="panel-head">
              <h2>验收项 {{ filteredTasks.length }} / {{ state.tasks.length }}</h2>
              <span v-if="locked || corrupt" class="muted">
                {{ corrupt ? '数据待重置' : '已冻结' }}
              </span>
            </div>
            <div
              v-for="task in filteredTasks"
              :key="task.id"
              :id="task.id"
              class="row"
              :class="{ focused: focused === task.id }"
            >
              <div class="row-main">
                <span class="item-id">{{ task.id }}</span>
                <div>
                  <strong>
                    {{ task.title }}
                    <span v-if="task.critical" class="critical">关键</span>
                  </strong>
                  <p>
                    {{ task.group }} / {{ task.owner }} / 前置
                    {{ task.dependency.join('、') || '无' }}
                  </p>
                  <p class="evidence">{{ task.evidence || '尚未填写证据。' }}</p>
                </div>
              </div>
              <div class="row-end">
                <span class="badge" :class="badgeClass(task.state)">
                  {{ TASK_STATE_LABEL[task.state] }}
                </span>
                <span v-if="isActionable(task, state)" class="tag-action">可处理</span>
                <button
                  type="button"
                  class="button"
                  data-testid="task-open"
                  @click="openTask(task)"
                >
                  {{ canEditTasks ? '更新' : '查看' }}
                </button>
              </div>
            </div>
            <div v-if="!filteredTasks.length" class="empty" data-testid="task-empty">
              没有匹配项。可清空搜索、更换状态或关闭「只看当前可处理」。
            </div>
          </section>
        </template>

        <template v-else-if="active === 'risks'">
          <div class="heading">
            <span class="eyebrow">风险治理</span>
            <h1>阻断与豁免</h1>
            <p>阻断项必须解决或由审批者核准豁免，待审期间仍阻止发布。</p>
          </div>
          <section class="panel">
            <div class="panel-head">
              <h2>风险处理</h2>
              <span class="count">阻断 {{ blockingCount }} 项</span>
            </div>
            <div
              v-for="risk in state.risks"
              :key="risk.id"
              :id="risk.id"
              class="row"
              :class="{ focused: focused === risk.id }"
            >
              <div class="row-main">
                <span class="item-id">{{ risk.id }}</span>
                <div>
                  <strong>{{ risk.title }}</strong>
                  <p>
                    {{ risk.severity === 'block' ? '阻断' : '观察' }} / {{ risk.owner }}
                    <span v-if="risk.reason">/ 说明：{{ risk.reason }}</span>
                  </p>
                  <p v-if="risk.state === 'pending'" class="muted">等待审批者审核豁免。</p>
                </div>
              </div>
              <div class="row-end">
                <span class="badge" :class="badgeClass(risk.state)">
                  {{ RISK_STATE_LABEL[risk.state] }}
                </span>
                <button
                  type="button"
                  class="button"
                  data-testid="risk-open"
                  @click="openRisk(risk)"
                >
                  处理
                </button>
              </div>
            </div>
          </section>
        </template>

        <template v-else>
          <div class="heading">
            <span class="eyebrow">变更追踪</span>
            <h1>操作记录</h1>
            <p>查看本批次的验收、风险处置、发布及回滚记录，时间倒序排列。</p>
          </div>
          <section class="panel">
            <div class="panel-head">
              <h2>操作记录 {{ filteredAudits.length }} 条</h2>
              <span v-if="filterCleared" class="muted">未筛选</span>
            </div>
            <div class="toolbar audit-toolbar">
              <select v-model="auditRole" aria-label="筛选操作角色" data-testid="audit-role">
                <option value="">全部角色</option>
                <option v-for="item in ROLES" :key="item" :value="item">{{ item }}</option>
              </select>
              <select v-model="auditAction" aria-label="筛选操作类型" data-testid="audit-action">
                <option value="">全部动作</option>
                <option v-for="action in auditActions" :key="action" :value="action">
                  {{ action }}
                </option>
              </select>
              <button
                type="button"
                class="button"
                :disabled="filterCleared"
                data-testid="audit-clear"
                @click="clearAuditFilters"
              >
                清除筛选
              </button>
            </div>
            <div v-for="item in filteredAudits" :key="item.id" class="row">
              <div class="row-main">
                <span class="item-id">{{ item.target }}</span>
                <div>
                  <strong>{{ item.action }}</strong>
                  <p>{{ item.role }} / {{ item.detail }}</p>
                </div>
              </div>
              <span class="timestamp">{{ formatTime(item.at) }}</span>
            </div>
            <div v-if="!filteredAudits.length" class="empty" data-testid="audit-empty">
              没有匹配的操作记录，可清除筛选后重试。
            </div>
          </section>
        </template>
      </div>
    </main>

    <div v-if="dialog" class="modal" @click.self="closeDialog" @keydown.esc="closeDialog">
      <form
        ref="dialogRef"
        class="dialog-card"
        role="dialog"
        aria-modal="true"
        :aria-label="dialogTitle"
        @submit.prevent="confirmDialog"
      >
        <h2>{{ dialogTitle }}</h2>
        <p class="dialog-copy">{{ dialogDescription }}</p>

        <div v-if="editableTask" class="fields">
          <label class="field">
            验收状态
            <select v-model="editableTask.state" data-testid="task-state">
              <option v-for="key in TASK_STATES" :key="key" :value="key">
                {{ TASK_STATE_LABEL[key] }}
              </option>
            </select>
          </label>
          <label class="field">
            验收证据
            <textarea
              v-model="editableTask.evidence"
              data-testid="task-evidence"
              placeholder="关键项通过前必须填写证据"
            />
          </label>
        </div>

        <div v-if="riskDialog" class="fields">
          <label class="field">
            处理方式
            <select v-model="riskDialog.action" data-testid="risk-action">
              <option
                v-for="option in riskDialog.options"
                :key="option.value"
                :value="option.value"
              >
                {{ option.label }}
              </option>
            </select>
          </label>
          <label class="field">
            处理说明
            <textarea
              v-model="riskDialog.reason"
              data-testid="risk-reason"
              placeholder="说明会保留在操作记录中"
            />
          </label>
        </div>

        <div v-if="rollbackDialog" class="fields">
          <label class="field">
            回滚原因
            <textarea
              v-model="rollbackDialog.reason"
              data-testid="rollback-reason"
              placeholder="填写非空原因"
            />
          </label>
        </div>

        <p v-if="dialogError" class="error" role="alert" data-testid="dialog-error">
          {{ dialogError }}
        </p>
        <div class="modal-actions">
          <button type="button" class="button" @click="closeDialog">
            {{ dialogConfirmable ? '取消' : '关闭' }}
          </button>
          <button
            v-if="dialogConfirmable"
            type="submit"
            class="button primary"
            data-testid="dialog-confirm"
          >
            {{ dialogConfirmLabel }}
          </button>
        </div>
      </form>
    </div>

    <div v-if="toast" class="toast" role="status" data-testid="toast">{{ toast }}</div>
  </div>
</template>
