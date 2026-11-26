import { assertRule, isbnKey, localDay, validDay, validateBook } from './model'
import { createSeed, emptyState } from './seed'
import type { LibraryState } from './types'

export const STORAGE_KEY = 'ai-library-state-v1'
export const MAX_BYTES = 4 * 1024 * 1024
export const limits = { books: 1000, readers: 1000, loans: 5000, messages: 80 }
export type StoragePort = Pick<Storage, 'getItem' | 'setItem'>
const record = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === 'object' && !Array.isArray(value)
function text(value: unknown, max: number, required = false): value is string {
  return typeof value === 'string' && value.length <= max && (!required || !!value.trim())
}

// 所有恢复路径使用同一边界；先完整校验，再允许整体替换，绝不部分导入。
export function validateState(value: unknown, today = localDay()): LibraryState {
  assertRule(record(value) && value.version === 1, '备份版本不受支持（需要 version: 1）')
  for (const [key, max] of Object.entries(limits)) {
    assertRule(
      Array.isArray(value[key]) && value[key].length <= max,
      `${key} 记录类型错误或超过上限 ${max}`
    )
  }
  assertRule(
    record(value.preferences) && ['grid', 'table'].includes(String(value.preferences.catalogView)),
    '视图偏好无效'
  )
  const state = value as unknown as LibraryState
  const ids = new Set<string>()
  for (const item of [...state.books, ...state.readers, ...state.loans, ...state.messages]) {
    assertRule(
      record(item) && text(item.id, 80, true) && /^[a-zA-Z0-9][\w-]*$/.test(item.id),
      '记录 ID 无效'
    )
    assertRule(!ids.has(item.id), '存在重复 ID')
    ids.add(item.id)
  }
  const isbns = new Set<string>()
  const codes = new Set<string>()
  const books = new Map(state.books.map(book => [book.id, book]))
  const readers = new Set(state.readers.map(reader => reader.id))
  const stock = new Map<string, number>()
  const pending = new Set<string>()
  for (const book of state.books) {
    assertRule(
      text(book.title, 120, true) &&
        text(book.author, 100, true) &&
        text(book.isbn, 30) &&
        text(book.publisher, 100) &&
        text(book.location, 80) &&
        text(book.summary, 2000),
      '图书文本字段无效'
    )
    assertRule(
      typeof book.archived === 'boolean' && validDay(book.createdOn) && book.createdOn <= today,
      '图书状态或录入日期无效'
    )
    assertRule(
      Array.isArray(book.tags) &&
        book.tags.length <= 10 &&
        book.tags.every(tag => text(tag, 30, true)),
      '图书标签无效'
    )
    validateBook(book, emptyState())
    const key = isbnKey(book.isbn)
    assertRule(!key || !isbns.has(key), '存在重复 ISBN')
    if (key) isbns.add(key)
  }
  for (const reader of state.readers) {
    assertRule(
      text(reader.name, 60, true) &&
        text(reader.code, 40, true) &&
        text(reader.group, 80) &&
        text(reader.note, 500) &&
        typeof reader.active === 'boolean',
      '读者字段无效'
    )
    const key = reader.code.trim().toLowerCase()
    assertRule(!codes.has(key), '存在重复读者编号')
    codes.add(key)
  }
  for (const loan of state.loans) {
    const book = books.get(loan.bookId)
    assertRule(book && readers.has(loan.readerId), '借阅引用了不存在的图书或读者')
    assertRule(
      validDay(loan.borrowedOn) &&
        validDay(loan.dueOn) &&
        loan.borrowedOn <= today &&
        loan.dueOn >= loan.borrowedOn,
      '借阅日期无效'
    )
    assertRule(
      loan.returnedOn === null ||
        (validDay(loan.returnedOn) &&
          loan.returnedOn >= loan.borrowedOn &&
          loan.returnedOn <= today),
      '归还日期无效'
    )
    assertRule(loan.renewals === 0 || loan.renewals === 1, '续借次数无效')
    if (!loan.returnedOn) {
      assertRule(!book.archived, '归档图书不能存在未归还记录')
      const key = `${loan.bookId}/${loan.readerId}`
      assertRule(!pending.has(key), '存在同一读者同一本书的重复在借记录')
      pending.add(key)
      stock.set(book.id, (stock.get(book.id) || 0) + 1)
      assertRule((stock.get(book.id) || 0) <= book.copies, '未归还数量超过馆藏册数')
    }
  }
  for (const message of state.messages) {
    assertRule(
      ['user', 'assistant'].includes(message.role) &&
        text(message.content, message.role === 'user' ? 500 : 4000, true) &&
        validDay(message.createdOn),
      '助手消息字段无效'
    )
    assertRule(Array.isArray(message.sources) && message.sources.length <= 6, '助手引用无效')
    const seen = new Set<string>()
    for (const source of message.sources) {
      assertRule(
        record(source) &&
          text(source.reason, 300, true) &&
          books.has(source.bookId) &&
          !seen.has(source.bookId),
        '助手引用图书不存在或重复'
      )
      seen.add(source.bookId)
    }
  }
  // JSON 副本断开外部对象引用；所有展示均是纯文本，不执行导入字段。
  return JSON.parse(JSON.stringify(state)) as LibraryState
}
export function parseBackup(raw: string, today = localDay()): LibraryState {
  assertRule(new Blob([raw]).size <= MAX_BYTES, '文件超过 4 MB 限制')
  let value: unknown
  try {
    value = JSON.parse(raw)
  } catch {
    throw new Error('JSON 格式损坏，当前数据未更改')
  }
  return validateState(value, today)
}
export function exportBackup(state: LibraryState): string {
  return JSON.stringify(state, null, 2)
}
export function browserStorage(): StoragePort | undefined {
  try {
    return window.localStorage
  } catch {
    return undefined
  }
}
export function loadState(storage: StoragePort | undefined, today = localDay()) {
  if (!storage)
    return {
      state: emptyState(),
      blocked: true,
      warning: '浏览器存储不可用，当前为临时内存模式。请导出备份。',
    }
  try {
    const raw = storage.getItem(STORAGE_KEY)
    if (raw === null) return { state: createSeed(today), blocked: false, warning: '' }
    return { state: parseBackup(raw, today), blocked: false, warning: '' }
  } catch (error) {
    return {
      state: emptyState(),
      blocked: true,
      warning: `本地数据未加载，原始数据已保留。${
        error instanceof Error ? error.message : '读取存储失败'
      }。请到数据管理导入或重置。`,
    }
  }
}
export function persistState(storage: StoragePort | undefined, state: LibraryState): string {
  try {
    assertRule(storage, '存储不可用')
    const raw = exportBackup(state)
    assertRule(new Blob([raw]).size <= MAX_BYTES, '数据超过容量限制')
    storage.setItem(STORAGE_KEY, raw)
    return ''
  } catch {
    return '无法持久保存：浏览器权限受限或空间不足。操作仅保留在本页内存，请立即导出备份。'
  }
}
