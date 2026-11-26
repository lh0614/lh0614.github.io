import { flushPromises, mount, DOMWrapper, type VueWrapper } from '@vue/test-utils'
import ElementPlus, { ElPagination, ElSelect } from 'element-plus'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import App from '@/App.vue'
import { api, ApiError } from '@/api'
import type { OrderDetail } from '@/model'

vi.mock('@/api', async importOriginal => ({
  ...(await importOriginal<typeof import('@/api')>()),
  api: {
    list: vi.fn(),
    detail: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    me: vi.fn(),
    login: vi.fn(),
    register: vi.fn(),
    logout: vi.fn(),
  },
}))

const order: OrderDetail = {
  id: 1,
  creator_id: 1,
  legacy_imported: false,
  priority: 2,
  title: '打印机离线',
  description: '三楼无法打印 <script>alert(1)</script>',
  requester_name: '小张',
  requester_email: null,
  status: 'pending',
  created_at: '2026-10-15T03:00:00Z',
  updated_at: '2026-10-15T03:00:00Z',
  status_history: [
    {
      id: 1,
      actor_id: 1,
      from_status: null,
      to_status: 'pending',
      note: '创建工单',
      changed_at: '2026-10-15T03:00:00Z',
    },
  ],
}
let wrapper: VueWrapper
const page = () => new DOMWrapper(document.body)

async function setup() {
  wrapper = mount(App, {
    attachTo: document.body,
    global: { plugins: [ElementPlus] },
  })
  await flushPromises()
}

async function click(label: string) {
  const button = page()
    .findAll('button')
    .find(item => item.text() === label)
  expect(button, `button ${label}`).toBeDefined()
  await button!.trigger('click')
  await flushPromises()
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(api.me).mockResolvedValue({ id: 1, username: 'test-user', role: 'USER' })
  vi.mocked(api.list).mockResolvedValue({ items: [order], total: 1, page: 1, page_size: 10 })
  vi.mocked(api.detail).mockResolvedValue(structuredClone(order))
  vi.mocked(api.create).mockResolvedValue(structuredClone(order))
})

afterEach(() => {
  wrapper?.unmount()
  document.body.innerHTML = ''
})

it('requires login before requesting or displaying orders', async () => {
  vi.mocked(api.me).mockRejectedValueOnce(new ApiError('请登录', 401))
  await setup()
  expect(page().text()).toContain('登录工单系统')
  expect(api.list).not.toHaveBeenCalled()
  expect(page().find('[data-testid="new-order"]').exists()).toBe(false)
})

it('registers USER without a role field, then logs in and logs out', async () => {
  vi.mocked(api.me).mockRejectedValueOnce(new ApiError('请登录', 401))
  const user = { id: 2, username: 'new-user', role: 'USER' as const }
  vi.mocked(api.register).mockResolvedValueOnce(user)
  vi.mocked(api.login).mockResolvedValueOnce(user)
  vi.mocked(api.logout).mockResolvedValueOnce(undefined)
  await setup()
  await click('注册新账号')
  const password = crypto.randomUUID()
  await page().get('input[name="username"]').setValue(user.username)
  await page().get('input[name="password"]').setValue(password)
  await page().get('input[name="confirm"]').setValue(password)
  await page().get('form.auth-form').trigger('submit')
  await flushPromises()
  expect(api.register).toHaveBeenCalledWith({ username: user.username, password })
  expect(api.list).not.toHaveBeenCalled()
  expect(page().text()).toContain('注册成功')
  expect((page().get('input[name="password"]').element as HTMLInputElement).value).toBe('')
  await page().get('input[name="password"]').setValue(password)
  await page().get('form.auth-form').trigger('submit')
  await flushPromises()
  expect(api.login).toHaveBeenCalledWith({ username: user.username, password })
  expect(page().text()).toContain('我的工单')
  expect(page().text()).toContain('普通用户 USER')
  await click('退出登录')
  expect(api.logout).toHaveBeenCalledTimes(1)
  expect(page().text()).toContain('登录工单系统')
  expect(page().text()).not.toContain('打印机离线')
})

it('shows admin scope and clears teleported detail on session expiry', async () => {
  vi.mocked(api.me).mockResolvedValueOnce({ id: 3, username: 'local-admin', role: 'ADMIN' })
  vi.mocked(api.detail).mockResolvedValueOnce({
    ...order,
    legacy_imported: true,
    status_history: order.status_history.map(entry => ({ ...entry, actor_id: null })),
  })
  await setup()
  expect(page().text()).toContain('全部工单')
  await click('详情')
  expect(page().text()).toContain('历史导入归属（非原始创建者）')
  expect(page().text()).toContain('历史记录／未知')
  window.dispatchEvent(new Event('workorder-unauthorized'))
  await flushPromises()
  expect(page().text()).toContain('登录工单系统')
  expect(page().text()).not.toContain('打印机离线')
})

it('keeps the session visible if server logout fails', async () => {
  vi.mocked(api.logout).mockRejectedValueOnce(new Error('连接失败'))
  await setup()
  await click('退出登录')
  expect(page().text()).toContain('连接失败')
  expect(page().text()).toContain('我的工单')
})

it('loads and searches the list and filters by status', async () => {
  await setup()
  expect(page().text()).toContain('打印机离线')
  await page().get('input[aria-label="搜索工单"]').setValue('网络')
  await page().get('form.filters').trigger('submit')
  await flushPromises()
  expect(api.list).toHaveBeenLastCalledWith({
    q: '网络',
    status: '',
    page: 1,
    page_size: 10,
    sort_by: 'created_at',
    sort_order: 'desc',
  })
  wrapper.findAllComponents(ElSelect)[0].vm.$emit('update:modelValue', 'cancelled')
  wrapper.findAllComponents(ElSelect)[0].vm.$emit('change', 'cancelled')
  await flushPromises()
  expect(api.list).toHaveBeenLastCalledWith({
    q: '网络',
    status: 'cancelled',
    page: 1,
    page_size: 10,
    sort_by: 'created_at',
    sort_order: 'desc',
  })
})

it('requests server pages, resets after page size/sort/filter changes and shows only returned rows', async () => {
  vi.mocked(api.list).mockImplementation(async filters => ({
    items: [{ ...order, id: filters.page, title: `服务端第 ${filters.page} 页` }],
    total: 125,
    page: filters.page,
    page_size: filters.page_size,
  }))
  await setup()
  const pagination = wrapper.getComponent(ElPagination)
  expect(pagination.props('pageSizes')).toEqual([10, 20, 50, 100])
  expect(pagination.props('layout')).toContain('jumper')
  await page().get('.btn-next').trigger('click')
  await flushPromises()
  expect(api.list).toHaveBeenLastCalledWith(expect.objectContaining({ page: 2, page_size: 10 }))
  expect(page().text()).toContain('服务端第 2 页')
  expect(page().text()).not.toContain('服务端第 1 页')
  const sizes = pagination.getComponent(ElSelect)
  sizes.vm.$emit('change', 50)
  await flushPromises()
  expect(api.list).toHaveBeenLastCalledWith(expect.objectContaining({ page: 1, page_size: 50 }))
  expect(pagination.props('currentPage')).toBe(1)
  await page().get('.btn-next').trigger('click')
  await flushPromises()
  const sort = wrapper
    .findAllComponents(ElSelect)
    .find(select => select.props('ariaLabel') === '排序字段')!
  sort.vm.$emit('update:modelValue', 'priority')
  sort.vm.$emit('change', 'priority')
  await flushPromises()
  expect(api.list).toHaveBeenLastCalledWith(
    expect.objectContaining({ page: 1, page_size: 50, sort_by: 'priority' })
  )
  const direction = wrapper
    .findAllComponents(ElSelect)
    .find(select => select.props('ariaLabel') === '排序方向')!
  direction.vm.$emit('update:modelValue', 'asc')
  direction.vm.$emit('change', 'asc')
  await flushPromises()
  expect(api.list).toHaveBeenLastCalledWith(
    expect.objectContaining({ sort_order: 'asc', sort_by: 'priority' })
  )
  await page().get('.btn-next').trigger('click')
  await flushPromises()
  await page().get('input[aria-label="搜索工单"]').setValue('网络')
  await page().get('form.filters').trigger('submit')
  await flushPromises()
  expect(api.list).toHaveBeenLastCalledWith(
    expect.objectContaining({ q: '网络', page: 1, sort_by: 'priority', sort_order: 'asc' })
  )
  await click('重置')
  expect(api.list).toHaveBeenLastCalledWith({
    q: '',
    status: '',
    page: 1,
    page_size: 50,
    sort_by: 'created_at',
    sort_order: 'desc',
  })
})

it('ignores stale list responses and recovers an emptied last page', async () => {
  vi.mocked(api.list).mockResolvedValue({ items: [order], total: 11, page: 1, page_size: 10 })
  await setup()
  let resolveOld!: (value: Awaited<ReturnType<typeof api.list>>) => void
  vi.mocked(api.list).mockImplementationOnce(
    () =>
      new Promise(resolve => {
        resolveOld = resolve
      })
  )
  await page().get('.btn-next').trigger('click')
  await flushPromises()
  vi.mocked(api.list).mockResolvedValueOnce({
    items: [{ ...order, title: '最新结果' }],
    total: 1,
    page: 1,
    page_size: 10,
  })
  await page().get('form.filters').trigger('submit')
  await flushPromises()
  resolveOld({ items: [{ ...order, title: '过期结果' }], total: 11, page: 2, page_size: 10 })
  await flushPromises()
  expect(page().text()).toContain('最新结果')
  expect(page().text()).not.toContain('过期结果')
  await click('刷新')
  vi.mocked(api.list)
    .mockResolvedValueOnce({ items: [], total: 10, page: 2, page_size: 10 })
    .mockResolvedValueOnce({ items: [order], total: 10, page: 1, page_size: 10 })
  await page().get('.btn-next').trigger('click')
  await flushPromises()
  expect(api.list).toHaveBeenLastCalledWith(expect.objectContaining({ page: 1 }))
  expect(wrapper.getComponent(ElPagination).props('currentPage')).toBe(1)
  expect(page().text()).toContain('打印机离线')
})

it('finishes authentication before starting list loading', async () => {
  let resolveMe!: (value: Awaited<ReturnType<typeof api.me>>) => void
  vi.mocked(api.me).mockImplementationOnce(
    () =>
      new Promise(resolve => {
        resolveMe = resolve
      })
  )
  vi.mocked(api.list).mockImplementationOnce(() => new Promise(() => {}))
  await setup()
  expect(page().text()).toContain('正在检查登录状态')
  expect(api.list).not.toHaveBeenCalled()
  resolveMe({ id: 1, username: 'test-user', role: 'USER' })
  await flushPromises()
  expect(api.list).toHaveBeenCalledTimes(1)
  expect(page().text()).not.toContain('正在检查登录状态')
  expect(page().text()).toContain('我的工单')
  expect(page().find('[data-testid="logout"]').exists()).toBe(true)
})

it.each(['网络连接失败', '请求超时（15 秒）'])(
  'allows retry after auth failure: %s',
  async message => {
    vi.mocked(api.me).mockRejectedValueOnce(new ApiError(message, 0))
    await setup()
    expect(page().text()).not.toContain('正在检查登录状态')
    expect(page().text()).not.toContain('登录工单系统')
    expect(page().text()).toContain(message)
    expect(api.list).not.toHaveBeenCalled()
    await click('重试登录检查')
    expect(api.me).toHaveBeenCalledTimes(2)
    expect(page().text()).toContain('我的工单')
  }
)

it.each([0, 401, 503])('keeps the authenticated shell after list failure %s', async status => {
  vi.mocked(api.list).mockRejectedValueOnce(new ApiError('列表加载失败或超时', status))
  await setup()
  expect(page().text()).toContain('列表加载失败或超时')
  expect(page().text()).toContain('test-user')
  expect(page().text()).toContain('普通用户 USER')
  expect(page().text()).not.toContain('登录工单系统')
  expect(page().text()).not.toContain('正在检查登录状态')
  await click('刷新')
  expect(page().text()).toContain('打印机离线')
  expect(api.me).toHaveBeenCalledTimes(1)
})

it('reports a load error and allows retry', async () => {
  vi.mocked(api.list).mockRejectedValueOnce(new Error('数据库暂不可用'))
  await setup()
  expect(page().text()).toContain('数据库暂不可用')
  await click('刷新')
  expect(page().text()).not.toContain('数据库暂不可用')
  expect(page().text()).toContain('打印机离线')
})

it('validates and creates an order then opens its detail', async () => {
  await setup()
  await page().get('[data-testid="new-order"]').trigger('click')
  await flushPromises()
  const form = page().get('.el-dialog form')
  await form.trigger('submit')
  await flushPromises()
  expect(api.create).not.toHaveBeenCalled()
  await form.findAll('input')[0].setValue('打印机离线')
  await form.get('textarea').setValue('三楼无法打印')
  await form.findAll('input')[1].setValue('小张')
  await form.trigger('submit')
  await flushPromises()
  expect(api.create).toHaveBeenCalledWith({
    title: '打印机离线',
    description: '三楼无法打印',
    requester_name: '小张',
    requester_email: null,
    priority: 2,
  })
  expect(page().text()).toContain('工单 #1')
  expect(page().text()).toContain('<script>alert(1)</script>')
  expect(page().find('script').exists()).toBe(false)
})

it('submits a selected priority and resets it for the next order', async () => {
  await setup()
  await page().get('[data-testid="new-order"]').trigger('click')
  await flushPromises()
  const priority = wrapper
    .findAllComponents(ElSelect)
    .find(select => select.props('ariaLabel') === '工单优先级')!
  priority.vm.$emit('update:modelValue', 3)
  const form = page().get('.el-dialog form')
  await form.findAll('input')[0].setValue('紧急工单')
  await form.get('textarea').setValue('需要优先处理')
  await form.findAll('input')[1].setValue('小张')
  await form.trigger('submit')
  await flushPromises()
  expect(api.create).toHaveBeenCalledWith(expect.objectContaining({ priority: 3 }))
  await page().get('[data-testid="new-order"]').trigger('click')
  await flushPromises()
  const resetPriority = wrapper
    .findAllComponents(ElSelect)
    .find(select => select.props('ariaLabel') === '工单优先级')!
  expect(resetPriority.props('modelValue')).toBe(2)
})

it('does not create duplicates when submitted twice during validation', async () => {
  await setup()
  await page().get('[data-testid="new-order"]').trigger('click')
  await flushPromises()
  const form = page().get('.el-dialog form')
  await form.findAll('input')[0].setValue('打印机离线')
  await form.get('textarea').setValue('三楼无法打印')
  await form.findAll('input')[1].setValue('小张')
  await Promise.all([form.trigger('submit'), form.trigger('submit')])
  await flushPromises()
  expect(api.create).toHaveBeenCalledTimes(1)
})

it('updates a status and renders the new history', async () => {
  vi.mocked(api.update).mockResolvedValue({
    ...order,
    status: 'in_progress',
    status_history: [
      ...order.status_history,
      {
        id: 2,
        actor_id: 1,
        from_status: 'pending',
        to_status: 'in_progress',
        note: '开始排查',
        changed_at: '2026-10-15T04:00:00Z',
      },
    ],
  })
  await setup()
  await click('详情')
  const select = wrapper.findAllComponents(ElSelect).at(-1)!
  select.vm.$emit('update:modelValue', 'in_progress')
  await page().get('.status-form textarea').setValue('开始排查')
  await page().get('.status-form form').trigger('submit')
  await flushPromises()
  expect(api.update).toHaveBeenCalledWith(1, 'in_progress', '开始排查')
  expect(page().get('.history').text()).toContain('待处理 → 处理中')
  expect(page().get('.history').text()).toContain('开始排查')
})

it.each(['completed', 'cancelled'] as const)('disables transitions for %s', async status => {
  vi.mocked(api.detail).mockResolvedValue({ ...order, status })
  await setup()
  await click('详情')
  expect(page().text()).toContain('该工单已结束，不能再变更状态')
  expect(page().find('.status-form form').exists()).toBe(false)
})
