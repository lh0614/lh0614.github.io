import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  DOMWrapper,
  enableAutoUnmount,
  flushPromises,
  mount,
  type VueWrapper,
} from '@vue/test-utils'
import { createMemoryHistory } from 'vue-router'
import { nextTick } from 'vue'
import App from '@/pages/library/App.vue'
import ModalDialog from '@/pages/library/components/ModalDialog.vue'
import { createLibraryRouter, navigation } from '@/pages/library/router'
import { createLibrary, libraryKey } from '@/pages/library/useLibrary'
import { exportBackup, STORAGE_KEY } from '@/pages/library/storage'
import { createSeed } from '@/pages/library/seed'
import { dueSoonLoans } from '@/pages/library/model'

const clock = () => new Date(2026, 9, 12, 12)
enableAutoUnmount(afterEach)
beforeEach(() => localStorage.clear())
afterEach(() => {
  vi.restoreAllMocks()
  document.body.innerHTML = ''
})
async function setup(path = '/') {
  const router = createLibraryRouter(createMemoryHistory())
  const library = createLibrary(localStorage, clock)
  await router.push(path)
  const wrapper = mount(App, {
    attachTo: document.body,
    global: { plugins: [router], provide: { [libraryKey as symbol]: library } },
  })
  await router.isReady()
  await flushPromises()
  return { wrapper, library, router }
}
function dialog() {
  return new DOMWrapper(document.querySelector('[role="dialog"]') as HTMLElement)
}
function readBlob(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(reader.error)
    reader.readAsText(blob)
  })
}
async function click(root: VueWrapper | DOMWrapper<Element>, text: string) {
  const button = root.findAll('button').find(item => item.text() === text)
  expect(button, `button ${text}`).toBeDefined()
  await button!.trigger('click')
  await flushPromises()
}
async function importFile(wrapper: VueWrapper, content: string) {
  const input = wrapper.get('input[type="file"]')
  Object.defineProperty(input.element, 'files', {
    configurable: true,
    value: [new File([content], 'backup.json', { type: 'application/json' })],
  })
  await input.trigger('change')
  await vi.waitFor(() =>
    expect(
      document.querySelector('[role="dialog"]') || wrapper.find('.form-error').exists()
    ).toBeTruthy()
  )
  await flushPromises()
}

describe('library interface', () => {
  it('navigates all six real routes, falls back from unknown URLs and searches globally', async () => {
    const { wrapper, router } = await setup('/not-found')
    expect(router.currentRoute.value.path).toBe('/')
    for (const item of navigation) {
      await wrapper.get(`.sidebar nav a[href="${item.path}"]`).trigger('click')
      await flushPromises()
      expect(router.currentRoute.value.path).toBe(item.path)
      expect(wrapper.get('h1').text().length).toBeGreaterThan(0)
    }
    await wrapper.get('[aria-label="全局搜索图书"]').setValue('三体')
    await wrapper.get('.global-search').trigger('submit')
    await flushPromises()
    expect(router.currentRoute.value.query.q).toBe('三体')
    expect(wrapper.findAll('.book-card')).toHaveLength(1)
    await wrapper.get('[aria-label="打开导航"]').trigger('click')
    expect(dialog().findAll('a')).toHaveLength(6)
    await dialog().get('a[href="/readers"]').trigger('click')
    await flushPromises()
    expect(document.querySelector('[role="dialog"]')).toBeNull()
  })
  it('filters, sorts, paginates and restores the table preference', async () => {
    const { wrapper, library } = await setup('/catalog')
    expect(wrapper.findAll('.book-card')).toHaveLength(8)
    await click(wrapper, '下一页')
    expect(wrapper.get('.pagination').text()).toContain('2 / 3')
    await wrapper.get('[aria-label="筛选分类"]').setValue('文学小说')
    expect(wrapper.findAll('.book-card')).toHaveLength(3)
    expect(wrapper.get('.pagination').text()).toContain('1 / 1')
    await wrapper.get('[aria-label="排序方式"]').setValue('title')
    await wrapper.get('[aria-label="搜索馆藏"]').setValue('不存在的书')
    expect(wrapper.find('.empty-state').exists()).toBe(true)
    await click(wrapper, '清除筛选')
    await wrapper.get('[aria-label="表格视图"]').trigger('click')
    expect(wrapper.find('table').exists()).toBe(true)
    expect(library.state.value.preferences.catalogView).toBe('table')
    expect(createLibrary(localStorage, clock).state.value.preferences.catalogView).toBe('table')
  })
  it('shows book summaries in both card and table catalog views', async () => {
    const { wrapper } = await setup('/catalog')
    await wrapper.get('[aria-label="搜索馆藏"]').setValue('三体')
    const card = wrapper.findAll('.book-card').find(item => item.text().includes('三体'))
    expect(card).toBeDefined()
    expect(card!.get('.book-summary').text()).toContain('在宇宙尺度上思考文明与人类的处境')

    await wrapper.get('[aria-label="表格视图"]').trigger('click')
    await flushPromises()
    const row = wrapper.findAll('tbody tr').find(item => item.text().includes('三体'))
    expect(row).toBeDefined()
    expect(row!.get('.book-list-summary').text()).toContain('在宇宙尺度上思考文明与人类的处境')
  })
  it('validates book forms, explicitly adopts classification, edits and confirms deletion', async () => {
    const { wrapper, library } = await setup('/catalog?new=1')
    await dialog().get('form').trigger('submit')
    expect(dialog().text()).toContain('请填写书名和作者')
    await dialog().get('[name="title"]').setValue('Python 编程实验')
    await dialog().get('[name="author"]').setValue('测试作者')
    await click(dialog(), '智能分类建议')
    expect((dialog().get('[name="category"]').element as HTMLSelectElement).value).toBe('文学小说')
    await click(dialog(), '采纳分类')
    expect((dialog().get('[name="category"]').element as HTMLSelectElement).value).toBe('科技编程')
    await dialog().get('[name="isbn"]').setValue('123')
    await dialog().get('form').trigger('submit')
    expect(dialog().text()).toContain('ISBN 格式或校验位不正确')
    await dialog().get('[name="isbn"]').setValue('')
    await dialog().get('form').trigger('submit')
    await flushPromises()
    expect(library.state.value.books).toHaveLength(25)
    await wrapper.get('[aria-label="搜索馆藏"]').setValue('Python 编程实验')
    await click(wrapper, '编辑')
    await dialog().get('[name="copies"]').setValue('3')
    await dialog().get('form').trigger('submit')
    await flushPromises()
    expect(library.state.value.books[0].copies).toBe(3)
    await click(wrapper, '删除')
    await click(dialog(), '取消')
    expect(library.state.value.books).toHaveLength(25)
    await click(wrapper, '删除')
    await click(dialog(), '确认处理')
    expect(library.state.value.books).toHaveLength(24)
  })
  it('clears stale category recommendations when title, tags or summary changes', async () => {
    const { wrapper } = await setup('/catalog?new=1')
    const form = dialog()
    await form.get('[name="title"]').setValue('Python 编程书')
    await click(form, '智能分类建议')
    expect(form.get('.suggestion-box p strong').text()).toBe('科技编程')

    await form.get('[name="title"]').setValue('活着')
    expect(form.find('.suggestion-box p strong').exists()).toBe(false)
    await click(form, '智能分类建议')
    expect(form.get('.suggestion-box').text()).toContain('暂未匹配到明确分类')

    await form.get('[name="summary"]').setValue('历史人文')
    expect(form.find('.suggestion-box').text()).not.toContain('暂未匹配到明确分类')
    await click(form, '智能分类建议')
    expect(form.get('.suggestion-box p strong').text()).toBe('历史人文')

    await form.get('[name="summary"]').setValue('')
    expect(form.find('.suggestion-box p strong').exists()).toBe(false)
    await form.get('[name="tags"]').setValue('心理学')
    await click(form, '智能分类建议')
    expect(form.get('.suggestion-box p strong').text()).toBe('心理成长')
    await form.get('[name="tags"]').setValue('')
    expect(form.find('.suggestion-box p strong').exists()).toBe(false)
    await click(form, '取消')
    expect(wrapper.find('[role="dialog"]').exists()).toBe(false)
  })
  it('creates and edits readers, toggles activity, opens history and preserves relations', async () => {
    const { wrapper, library } = await setup('/readers')
    await click(wrapper, '新增读者')
    await dialog().get('form').trigger('submit')
    expect(dialog().text()).toContain('请填写姓名和读者编号')
    await dialog().get('[name="readerName"]').setValue('测试读者')
    await dialog().get('[name="readerCode"]').setValue('ZY0001')
    await dialog().get('form').trigger('submit')
    expect(dialog().text()).toContain('读者编号已存在')
    await dialog().get('[name="readerCode"]').setValue('TEST')
    await dialog().get('form').trigger('submit')
    await flushPromises()
    await wrapper.get('[aria-label="搜索读者"]').setValue('TEST')
    await click(wrapper, '停用')
    expect(library.state.value.readers[0].active).toBe(false)
    await click(wrapper, '编辑')
    await dialog().get('[name="readerGroup"]').setValue('测试组')
    await dialog().get('form').trigger('submit')
    await flushPromises()
    expect(library.state.value.readers[0].group).toBe('测试组')
    await click(wrapper, '借阅记录')
    expect(dialog().text()).toContain('还没有借阅记录')
    await click(dialog(), '关闭记录')
    await click(wrapper, '删除')
    await click(dialog(), '确认删除')
    expect(library.state.value.readers).toHaveLength(10)
    await wrapper.get('[aria-label="搜索读者"]').setValue('ZY0001')
    expect(
      wrapper
        .findAll('button')
        .find(button => button.text() === '删除')
        ?.attributes('disabled')
    ).toBeDefined()
  })
  it('shows due-soon loans from the deep link and keeps filter buttons and query in sync', async () => {
    const { wrapper, router } = await setup('/loans?status=due-soon')
    expect(wrapper.get('.pagination').text()).toContain(
      `共 ${dueSoonLoans(createSeed('2026-10-12').loans, '2026-10-12').length} 笔记录`
    )
    expect(wrapper.get('.filter-tabs').text()).toContain('7 日内到期')
    expect(wrapper.get('.filter-tabs button[aria-pressed="true"]').text()).toBe('7 日内到期')
    expect(wrapper.get('tbody').text()).not.toContain('已逾期')

    await click(wrapper, '全部记录')
    expect(router.currentRoute.value.query.status).toBeUndefined()
    expect(wrapper.get('.pagination').text()).toContain('共 20 笔记录')
    await router.push('/loans?status=overdue')
    await flushPromises()
    expect(wrapper.get('.filter-tabs button[aria-pressed="true"]').text()).toBe('已逾期')
    await router.push('/loans?status=due-soon')
    await flushPromises()
    expect(wrapper.get('.filter-tabs button[aria-pressed="true"]').text()).toBe('7 日内到期')
  })
  it('shows upcoming due loans on the dashboard and links to the due-soon filter', async () => {
    const { wrapper, router, library } = await setup('/')
    expect(wrapper.get('.reading-note').text()).toContain('7 日内到期')
    expect(wrapper.get('.reading-note').text()).toContain('查看 7 日内到期记录')
    await wrapper.get('.reading-note a[href="/loans?status=due-soon"]').trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.query.status).toBe('due-soon')

    library.state.value.loans = library.state.value.loans.map(loan => ({
      ...loan,
      dueOn: '2026-11-01',
    }))
    await router.push('/')
    await flushPromises()
    expect(wrapper.get('.reading-note').text()).toContain('未来 7 日内暂无待到期借阅')
  })
  it('completes borrow, cancel return, renew, return and refresh with linked stock', async () => {
    const { wrapper, library } = await setup('/loans?book=book-24')
    const stock = library.available('book-24')
    await dialog().get('form').trigger('submit')
    expect(dialog().text()).toContain('启用的读者')
    await dialog().get('[name="readerId"]').setValue('reader-1')
    await dialog().get('form').trigger('submit')
    await flushPromises()
    expect(library.available('book-24')).toBe(stock - 1)
    await wrapper.get('[aria-label="搜索借阅记录"]').setValue('厨房')
    await click(wrapper, '归还')
    await click(dialog(), '取消')
    expect(library.available('book-24')).toBe(stock - 1)
    await click(wrapper, '续借')
    await click(dialog(), '确认续借')
    expect(library.state.value.loans[0].dueOn).toBe('2026-11-09')
    await click(wrapper, '归还')
    await click(dialog(), '确认归还')
    expect(library.available('book-24')).toBe(stock)
    expect(wrapper.get('tbody').text()).toContain('已归还')
    expect(createLibrary(localStorage, clock).state.value.loans[0].returnedOn).toBe('2026-10-12')
  })
  it('preserves a manually chosen due date when the borrow date changes', async () => {
    const { wrapper } = await setup('/loans?new=1')
    const loanDialog = dialog()
    const borrowedOn = loanDialog.get('[name="borrowedOn"]')
    const dueOn = loanDialog.get('[name="dueOn"]')

    expect((dueOn.element as HTMLInputElement).value).toBe('2026-10-26')
    await borrowedOn.setValue('2026-10-10')
    expect((dueOn.element as HTMLInputElement).value).toBe('2026-10-24')
    await dueOn.setValue('2026-11-15')
    await borrowedOn.setValue('2026-10-09')
    expect((dueOn.element as HTMLInputElement).value).toBe('2026-11-15')

    await click(loanDialog, '取消')
    await click(wrapper, '办理借阅')
    const reopenedDialog = dialog()
    expect((reopenedDialog.get('[name="dueOn"]').element as HTMLInputElement).value).toBe(
      '2026-10-26'
    )
    await reopenedDialog.get('[name="borrowedOn"]').setValue('2026-10-08')
    expect((reopenedDialog.get('[name="dueOn"]').element as HTMLInputElement).value).toBe(
      '2026-10-22'
    )
    await click(reopenedDialog, '取消')
  })
  it('renders adversarial book/message strings only as text and links assistant results', async () => {
    const { wrapper, library, router } = await setup('/assistant')
    await wrapper.get('#assistant-input').setValue('<img src=x onerror=alert(1)>')
    await wrapper.get('.composer').trigger('submit')
    expect(wrapper.find('img').exists()).toBe(false)
    expect(wrapper.text()).toContain('<img src=x onerror=alert(1)>')
    await wrapper.get('#assistant-input').setValue('三体可借吗')
    await wrapper.get('.composer').trigger('submit')
    await flushPromises()
    expect(wrapper.find('.source-book').exists()).toBe(true)
    await wrapper.get('.source-book').trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.query.book).toBe('book-1')
    expect(dialog().text()).toContain('三体')
    await dialog().get('[aria-label="关闭弹窗"]').trigger('click')
    await router.push('/assistant')
    await flushPromises()
    await click(wrapper, '清空会话')
    await click(dialog(), '取消')
    expect(library.state.value.messages).toHaveLength(4)
    await click(wrapper, '清空会话')
    await click(dialog(), '确认清空')
    expect(library.state.value.messages).toHaveLength(0)
    const first = library.state.value.books[0]
    library.saveBook({ ...first, title: '<svg onload=alert(1)>恶意书名' }, first.id)
    await router.push(`/catalog?book=${first.id}`)
    await flushPromises()
    expect(dialog().text()).toContain('<svg onload=alert(1)>恶意书名')
    expect(document.querySelector('[onload]')).toBeNull()
  })
  it('exports, validates import before confirmation, restores and requires typed reset', async () => {
    const { wrapper, library } = await setup('/data')
    Object.defineProperty(URL, 'createObjectURL', {
      configurable: true,
      value: vi.fn(() => 'blob:backup'),
    })
    Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: vi.fn() })
    const download = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => undefined)
    await click(wrapper, '导出 JSON 备份')
    expect(download).toHaveBeenCalledOnce()
    expect(URL.createObjectURL).toHaveBeenCalledOnce()
    await importFile(wrapper, '{broken')
    expect(wrapper.text()).toContain('JSON 格式损坏')
    expect(library.state.value.books).toHaveLength(24)
    const backup = createSeed('2026-10-12')
    backup.books[0].title = '恢复后的书'
    await importFile(wrapper, exportBackup(backup))
    expect(library.state.value.books[0].title).toBe('三体')
    await click(dialog(), '取消')
    await importFile(wrapper, exportBackup(backup))
    await click(dialog(), '确认替换数据')
    expect(library.state.value.books[0].title).toBe('恢复后的书')
    await click(wrapper, '重置为演示数据')
    expect(
      dialog()
        .findAll('button')
        .find(button => button.text() === '确认重置')
        ?.attributes('disabled')
    ).toBeDefined()
    await dialog().get('input').setValue('重置')
    await click(dialog(), '确认重置')
    expect(library.state.value.books[0].title).toBe('三体')
  })
  it('downloads separate CSV reports without changing library state or storage', async () => {
    const { wrapper, library } = await setup('/data')
    const blobs: Blob[] = []
    Object.defineProperty(URL, 'createObjectURL', {
      configurable: true,
      value: vi.fn((blob: Blob) => {
        blobs.push(blob)
        return `blob:report-${blobs.length}`
      }),
    })
    Object.defineProperty(URL, 'revokeObjectURL', {
      configurable: true,
      value: vi.fn(),
    })
    const filenames: string[] = []
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      filenames.push(this.download)
    })
    const before = exportBackup(library.state.value)
    const storedBefore = localStorage.getItem(STORAGE_KEY)

    await click(wrapper, '导出馆藏 CSV')
    await click(wrapper, '导出读者 CSV')
    await click(wrapper, '导出借阅 CSV')

    expect(blobs.map(blob => blob.type)).toEqual(Array(3).fill('text/csv;charset=utf-8'))
    expect(await readBlob(blobs[0])).toContain('"图书编号"')
    expect(await readBlob(blobs[1])).not.toContain('虚构演示读者')
    expect(await readBlob(blobs[2])).not.toContain('你好，我是攻略助手')
    expect(filenames).toEqual([
      '知阅馆藏-2026-10-12.csv',
      '知阅读者-2026-10-12.csv',
      '知阅借阅-2026-10-12.csv',
    ])
    expect(wrapper.text()).toContain('CSV 可能包含读者个人信息')
    expect(exportBackup(library.state.value)).toBe(before)
    expect(localStorage.getItem(STORAGE_KEY)).toBe(storedBefore)
  })
  it('reports CSV download failures without changing data', async () => {
    const { wrapper, library } = await setup('/data')
    Object.defineProperty(URL, 'createObjectURL', {
      configurable: true,
      value: vi.fn(() => {
        throw new Error('download denied')
      }),
    })
    const before = exportBackup(library.state.value)
    await click(wrapper, '导出馆藏 CSV')
    expect(wrapper.get('.toast[role="alert"]').text()).toContain('无法发起下载')
    expect(exportBackup(library.state.value)).toBe(before)
  })
  it('shows corrupt-storage warning and does not overwrite until explicitly reset', async () => {
    localStorage.setItem(STORAGE_KEY, 'corrupt')
    const { wrapper } = await setup('/data')
    expect(wrapper.get('.warning-banner').text()).toContain('原始数据已保留')
    expect(wrapper.text()).toContain('临时内存模式')
    expect(localStorage.getItem(STORAGE_KEY)).toBe('corrupt')
  })
  it('traps keyboard focus, supports Escape and restores the opener', async () => {
    const opener = document.createElement('button')
    document.body.append(opener)
    opener.focus()
    const wrapper = mount(ModalDialog, {
      attachTo: document.body,
      props: { title: '键盘测试' },
      slots: { default: '<input aria-label="field"><button id="last">确认</button>' },
    })
    await nextTick()
    const element = document.querySelector('[role="dialog"]') as HTMLElement
    expect(document.activeElement).toBe(element)
    await dialog().trigger('keydown', { key: 'Tab', shiftKey: true })
    expect((document.activeElement as HTMLElement).id).toBe('last')
    await dialog().trigger('keydown', { key: 'Tab' })
    expect((document.activeElement as HTMLElement).getAttribute('aria-label')).toBe('关闭弹窗')
    await dialog().trigger('keydown', { key: 'Escape' })
    expect(wrapper.emitted('close')).toHaveLength(1)
    wrapper.unmount()
    expect(document.activeElement).toBe(opener)
  })
})
