import { describe, expect, it } from 'vitest'
import {
  STORAGE_KEY,
  actionableTasks,
  blockingRisks,
  commit,
  criticalPassed,
  csv,
  gateBlockers,
  gateReasons,
  isValidState,
  loadState,
  resetState,
  seed,
  type ReleaseStateData,
} from '@/pages/release-gate/model'

function memoryStorage(initial: Record<string, string> = {}): Storage {
  const data: Record<string, string> = { ...initial }
  return {
    get length() {
      return Object.keys(data).length
    },
    clear() {
      for (const key of Object.keys(data)) delete data[key]
    },
    getItem(key: string) {
      return Object.prototype.hasOwnProperty.call(data, key) ? data[key] : null
    },
    key(index: number) {
      return Object.keys(data)[index] ?? null
    },
    removeItem(key: string) {
      delete data[key]
    },
    setItem(key: string, value: string) {
      data[key] = value
    },
  }
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T
}

function passTask(
  state: ReleaseStateData,
  id: string,
  evidence: string,
  storage: Storage
): ReleaseStateData {
  const result = commit(state, '执行者', { type: 'task', id, state: 'pass', evidence }, storage)
  if (!result.ok) throw new Error(result.message)
  return result.state as ReleaseStateData
}

describe('release gate domain model', () => {
  it('seeds the PRD archive and reports real blockers', () => {
    const state = seed()
    expect(state.schemaVersion).toBe(3)
    expect(state.status).toBe('review')
    expect(state.tasks.map(task => task.id)).toEqual(['T01', 'T02', 'T03', 'T04', 'T05', 'T06'])
    expect(state.tasks[0].evidence).not.toBe('')
    expect(criticalPassed(state)).toBe(1)
    expect(blockingRisks(state)).toHaveLength(1)
    expect(gateReasons(state)).toEqual([
      'T02 支付幂等验证待通过',
      'T03 安卓弱网回归待通过',
      'T06 回滚预案演练待通过',
      'R01 安卓弱网回执重复未处理',
    ])
  })

  it('rejects unmet prerequisites, empty critical evidence and regressions without writing', () => {
    const storage = memoryStorage()
    const state = seed()
    storage.setItem(STORAGE_KEY, JSON.stringify(state))
    const before = storage.getItem(STORAGE_KEY)

    const blocked = commit(
      state,
      '执行者',
      { type: 'task', id: 'T03', state: 'pass', evidence: '弱网回归完成。' },
      storage
    )
    expect(blocked.ok).toBe(false)
    expect(blocked.message).toContain('前置验收尚未通过：T02')

    const empty = commit(
      state,
      '执行者',
      { type: 'task', id: 'T02', state: 'pass', evidence: '   ' },
      storage
    )
    expect(empty.ok).toBe(false)
    expect(empty.message).toContain('关键项通过前请填写证据')

    const regress = commit(
      state,
      '执行者',
      { type: 'task', id: 'T01', state: 'doing', evidence: '重新核对' },
      storage
    )
    expect(regress.ok).toBe(false)
    expect(regress.message).toContain('仍有已通过的依赖项：T04')

    expect(state.tasks[1].state).toBe('doing')
    expect(state.audit).toHaveLength(2)
    expect(storage.getItem(STORAGE_KEY)).toBe(before)
  })

  it('persists the next revision together with its audit entry', () => {
    const storage = memoryStorage()
    const state = seed()
    const result = commit(
      state,
      '执行者',
      { type: 'task', id: 'T02', state: 'pass', evidence: '  幂等压测通过。 ' },
      storage
    )
    expect(result.ok).toBe(true)
    const next = result.state as ReleaseStateData
    expect(next.revision).toBe(state.revision + 1)
    expect(next.tasks[1].state).toBe('pass')
    expect(next.tasks[1].evidence).toBe('幂等压测通过。')
    expect(next.audit[0]).toMatchObject({
      role: '执行者',
      target: 'T02',
      action: '更新验收状态',
    })
    expect(JSON.parse(storage.getItem(STORAGE_KEY) as string)).toEqual(next)
    expect(loadState(storage).state).toEqual(next)
    expect(state.tasks[1].state).toBe('doing')
  })

  it('keeps committed data and skips audits when persistence fails', () => {
    const storage = memoryStorage()
    storage.setItem = () => {
      throw new Error('quota exceeded')
    }
    const state = seed()
    const result = commit(
      state,
      '执行者',
      { type: 'task', id: 'T02', state: 'pass', evidence: '幂等验证通过。' },
      storage
    )
    expect(result.ok).toBe(false)
    expect(result.state).toBeUndefined()
    expect(result.message).toContain('保存失败')
    expect(state.tasks[1].state).toBe('doing')
    expect(state.audit).toHaveLength(2)
  })

  it('lists only actionable checks and reveals T03 once T02 passes', () => {
    const storage = memoryStorage()
    const state = seed()
    expect(actionableTasks(state).map(task => task.id)).toEqual(['T02', 'T06'])
    const next = passTask(state, 'T02', '幂等验证通过。', storage)
    expect(actionableTasks(next).map(task => task.id)).toEqual(['T03', 'T06'])
  })

  it('walks a blocking waiver through pending, rejection and approval', () => {
    const storage = memoryStorage()
    let state = seed()

    const watchWaiver = commit(
      state,
      '执行者',
      { type: 'risk', id: 'R02', action: 'request-waiver', reason: '持续观察' },
      storage
    )
    expect(watchWaiver.ok).toBe(false)
    expect(watchWaiver.message).toContain('观察项可直接解决，无需申请豁免')

    const blank = commit(
      state,
      '执行者',
      { type: 'risk', id: 'R01', action: 'request-waiver', reason: ' ' },
      storage
    )
    expect(blank.ok).toBe(false)
    expect(blank.message).toContain('请填写处理说明')

    const requested = commit(
      state,
      '执行者',
      { type: 'risk', id: 'R01', action: 'request-waiver', reason: '已加入回执去重' },
      storage
    )
    expect(requested.ok).toBe(true)
    state = requested.state as ReleaseStateData
    expect(state.risks[0].state).toBe('pending')
    expect(gateReasons(state)).toContain('R01 安卓弱网回执重复豁免待审')

    const executorApprove = commit(
      state,
      '执行者',
      { type: 'risk', id: 'R01', action: 'approve-waiver', reason: '同意' },
      storage
    )
    expect(executorApprove.ok).toBe(false)
    expect(executorApprove.message).toContain('只有审批者可以审核豁免')

    const rejected = commit(
      state,
      '审批者',
      { type: 'risk', id: 'R01', action: 'reject-waiver', reason: '证据不足' },
      storage
    )
    expect(rejected.ok).toBe(true)
    state = rejected.state as ReleaseStateData
    expect(state.risks[0].state).toBe('open')
    expect(state.risks[0].reason).toBe('已加入回执去重')
    expect(state.audit[0]).toMatchObject({
      role: '审批者',
      target: 'R01',
      action: '退回处理',
      detail: '证据不足',
    })

    state = commit(
      state,
      '执行者',
      { type: 'risk', id: 'R01', action: 'request-waiver', reason: '补充弱网回执证据' },
      storage
    ).state as ReleaseStateData
    state = commit(
      state,
      '审批者',
      { type: 'risk', id: 'R01', action: 'approve-waiver', reason: '证据齐全，同意豁免' },
      storage
    ).state as ReleaseStateData
    expect(state.risks[0].state).toBe('waived')
    expect(state.risks[0].reason).toBe('补充弱网回执证据')
    expect(state.audit[0]).toMatchObject({ action: '批准豁免', target: 'R01' })
    expect(gateReasons(state).some(text => text.startsWith('R01'))).toBe(false)
  })

  it('lets the executor resolve a watch risk', () => {
    const resolved = commit(
      seed(),
      '执行者',
      { type: 'risk', id: 'R02', action: 'resolve', reason: '已补充埋点上报' },
      memoryStorage()
    )
    expect(resolved.ok).toBe(true)
    expect((resolved.state as ReleaseStateData).risks[1].state).toBe('resolved')
    expect((resolved.state as ReleaseStateData).audit[0].action).toBe('解决风险')
  })

  it('runs the blocked to released to rolled back path with audit targets', () => {
    const storage = memoryStorage()
    let state = seed()

    const stillBlocked = commit(state, '审批者', { type: 'release' }, storage)
    expect(stillBlocked.ok).toBe(false)
    expect(stillBlocked.message).toContain('仍有 4 项未满足')

    state = passTask(state, 'T02', '幂等压测通过。', storage)
    state = passTask(state, 'T03', '安卓弱网回归通过。', storage)
    state = passTask(state, 'T06', '回滚演练完成。', storage)
    expect(gateReasons(state)).toEqual(['R01 安卓弱网回执重复未处理'])

    state = commit(
      state,
      '执行者',
      { type: 'risk', id: 'R01', action: 'resolve', reason: '已加入回执去重' },
      storage
    ).state as ReleaseStateData
    expect(gateReasons(state)).toEqual([])

    const executorRelease = commit(state, '执行者', { type: 'release' }, storage)
    expect(executorRelease.ok).toBe(false)
    expect(executorRelease.message).toContain('只有审批者可以确认发布')

    const released = commit(state, '审批者', { type: 'release' }, storage)
    expect(released.ok).toBe(true)
    state = released.state as ReleaseStateData
    expect(state.status).toBe('released')
    expect(state.audit[0]).toMatchObject({
      role: '审批者',
      target: 'RLS-241',
      action: '确认发布',
    })

    const frozenTask = commit(
      state,
      '执行者',
      { type: 'task', id: 'T05', state: 'doing', evidence: '' },
      storage
    )
    expect(frozenTask.ok).toBe(false)
    expect(frozenTask.message).toContain('已冻结')
    expect(
      commit(state, '执行者', { type: 'risk', id: 'R02', action: 'resolve', reason: 'x' }, storage)
        .ok
    ).toBe(false)

    expect(commit(state, '审批者', { type: 'rollback', reason: '  ' }, storage).ok).toBe(false)
    expect(commit(state, '执行者', { type: 'rollback', reason: '线上异常' }, storage).ok).toBe(
      false
    )

    const rolled = commit(state, '审批者', { type: 'rollback', reason: '线上错误率上升' }, storage)
    expect(rolled.ok).toBe(true)
    state = rolled.state as ReleaseStateData
    expect(state.status).toBe('rolledback')
    expect(state.audit[0]).toMatchObject({
      role: '审批者',
      target: 'RLS-241',
      action: '确认回滚',
      detail: '线上错误率上升',
    })
    expect(csv(state)).toContain('"T06"')
    expect(loadState(storage).state.status).toBe('rolledback')
  })

  it('deeply validates version, ids, fields and references', () => {
    const state = seed()
    expect(isValidState(state)).toBe(true)
    expect(isValidState({ ...state, schemaVersion: 2 })).toBe(false)

    const fewer = clone(state)
    fewer.tasks = fewer.tasks.slice(1)
    expect(isValidState(fewer)).toBe(false)

    const renamed = clone(state)
    renamed.tasks[0].title = '改写标题'
    expect(isValidState(renamed)).toBe(false)

    const badDependency = clone(state)
    badDependency.tasks[1].dependency = ['T03']
    expect(isValidState(badDependency)).toBe(false)

    const badTaskState = clone(state)
    ;(badTaskState.tasks[1] as unknown as { state: string }).state = 'done'
    expect(isValidState(badTaskState)).toBe(false)

    const badRisk = clone(state)
    badRisk.risks[0].severity = 'watch'
    expect(isValidState(badRisk)).toBe(false)

    const badAudit = clone(state)
    badAudit.audit[0].at = 'not-a-date'
    expect(isValidState(badAudit)).toBe(false)
  })

  it('keeps corrupt storage intact until an explicit reset', () => {
    const broken = '{"schemaVersion":3,"tasks":[]}'
    const storage = memoryStorage({ [STORAGE_KEY]: broken })
    const loaded = loadState(storage)
    expect(loaded.corrupt).toBe(true)
    expect(loaded.raw).toBe(broken)
    expect(loaded.state.status).toBe('review')
    expect(storage.getItem(STORAGE_KEY)).toBe(broken)

    const reset = resetState(storage)
    expect(reset.ok).toBe(true)
    expect(loadState(storage).corrupt).toBe(false)
    expect(loadState(storage).state.tasks).toHaveLength(6)
  })

  it('exports all six checks with escaping and formula protection', () => {
    const state = seed()
    state.tasks[0].evidence = '已核对, "引号"\n第二行'
    state.tasks[1].evidence = '=1+1'
    state.tasks[2].evidence = '@cmd'
    const text = csv(state)
    const rows = text.split('\r\n')
    expect(rows[0]).toBe('"编号","名称","关键性","状态","前置编号","证据"')
    expect(rows).toHaveLength(7)
    expect(text).toContain('"已核对, ""引号""\n第二行"')
    expect(text).toContain('"\'=1+1"')
    expect(text).toContain('"\'@cmd"')
    expect(text).toContain('"T06","回滚预案演练","关键","未开始","无",""')
  })
})

// 跨轮基线：首轮验收关注的「门禁阻断、双角色豁免、CSV 转义与版本校验」继续保留，
// 断言按本轮收紧后的结构化输出表达，不删除原关注点、不降低通过条件。
describe('release gate original acceptance baseline', () => {
  it('blocks release when critical evidence or risks are incomplete', () => {
    const state = seed()
    expect(gateReasons(state)).toHaveLength(4)
    expect(gateBlockers(state).filter(item => item.kind === 'task')).toHaveLength(3)
    expect(gateBlockers(state).filter(item => item.kind === 'risk')).toHaveLength(1)
    expect(gateReasons(state).join(' ')).toMatch(/T02.*T03.*T06.*R01/)
  })

  it('requires two roles to waive a blocking risk', () => {
    const storage = memoryStorage()
    const requested = commit(
      seed(),
      '执行者',
      { type: 'risk', id: 'R01', action: 'request-waiver', reason: '已加入回执去重' },
      storage
    )
    expect(requested.ok).toBe(true)
    expect((requested.state as ReleaseStateData).risks[0].state).toBe('pending')
    expect(gateReasons(requested.state as ReleaseStateData)).toContain(
      'R01 安卓弱网回执重复豁免待审'
    )

    const approved = commit(
      requested.state as ReleaseStateData,
      '审批者',
      { type: 'risk', id: 'R01', action: 'approve-waiver', reason: '同意豁免' },
      storage
    )
    expect(approved.ok).toBe(true)
    expect((approved.state as ReleaseStateData).risks[0].state).toBe('waived')
    expect(
      gateReasons(approved.state as ReleaseStateData).some(text => text.startsWith('R01'))
    ).toBe(false)
  })

  it('exports escaped CSV and validates the versioned shape', () => {
    const state = seed()
    state.tasks[0].evidence = '已通过, "确认"'
    expect(csv(state)).toContain('"已通过, ""确认"""')
    expect(isValidState(state)).toBe(true)
    expect(isValidState({ ...state, schemaVersion: 2 })).toBe(false)
  })
})
