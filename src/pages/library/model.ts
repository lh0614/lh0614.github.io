import {
  categories,
  type BookInput,
  type LibraryState,
  type Loan,
  type LoanInput,
  type ReaderInput,
} from './types'

export function assertRule(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message)
}
export function localDay(now = new Date()): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate()
  ).padStart(2, '0')}`
}
export function validDay(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const date = new Date(`${value}T12:00:00`)
  return (
    Number.isFinite(date.getTime()) &&
    localDay(date) === value &&
    value >= '1900-01-01' &&
    value <= '9998-12-31'
  )
}
export function addDays(day: string, count: number): string {
  assertRule(validDay(day), '日期无效')
  const date = new Date(`${day}T12:00:00`)
  date.setDate(date.getDate() + count)
  return localDay(date)
}
export function makeId(prefix: string): string {
  return `${prefix}-${crypto.randomUUID()}`
}
export function normalizeISBN(value: string): string {
  return value.replace(/[\s-]/g, '').toUpperCase()
}
export function validISBN(value: string): boolean {
  const isbn = normalizeISBN(value)
  if (!isbn) return true
  if (/^\d{9}[\dX]$/.test(isbn)) {
    return (
      [...isbn].reduce(
        (sum, digit, index) => sum + (10 - index) * (digit === 'X' ? 10 : Number(digit)),
        0
      ) %
        11 ===
      0
    )
  }
  return (
    /^(978|979)\d{10}$/.test(isbn) &&
    [...isbn].reduce((sum, digit, index) => sum + Number(digit) * (index % 2 ? 3 : 1), 0) % 10 === 0
  )
}
// ISBN-10 与对应的 ISBN-13 共用唯一性标识。
export function isbnKey(value: string): string {
  const isbn = normalizeISBN(value)
  if (isbn.length !== 10) return isbn
  const body = `978${isbn.slice(0, 9)}`
  const sum = [...body].reduce((n, digit, index) => n + Number(digit) * (index % 2 ? 3 : 1), 0)
  return `${body}${(10 - (sum % 10)) % 10}`
}
export function activeCount(state: LibraryState, bookId: string): number {
  return state.loans.filter(loan => loan.bookId === bookId && !loan.returnedOn).length
}
export function available(state: LibraryState, bookId: string): number {
  const book = state.books.find(item => item.id === bookId)
  return book && !book.archived ? book.copies - activeCount(state, bookId) : 0
}
export function overdue(loan: Loan, today = localDay()): boolean {
  return !loan.returnedOn && loan.dueOn < today
}
export function dueSoonLoans(loans: Loan[], today = localDay()): Loan[] {
  const lastDueOn = addDays(today, 7)
  return loans.filter(
    loan => !loan.returnedOn && loan.dueOn >= today && loan.dueOn <= lastDueOn
  )
}
export function loanStatus(loan: Loan, today = localDay()): string {
  return loan.returnedOn ? '已归还' : overdue(loan, today) ? '已逾期' : '借阅中'
}
export function validateBook(input: BookInput, state: LibraryState, id?: string) {
  assertRule(input.title.trim() && input.author.trim(), '请填写书名和作者')
  assertRule(input.title.length <= 120 && input.author.length <= 100, '书名或作者过长')
  assertRule(categories.includes(input.category), '请选择有效分类')
  assertRule(validISBN(input.isbn), 'ISBN 格式或校验位不正确')
  assertRule(
    !input.isbn ||
      !state.books.some(book => book.id !== id && isbnKey(book.isbn) === isbnKey(input.isbn)),
    'ISBN 已存在（含归档图书）'
  )
  assertRule(
    Number.isInteger(input.copies) && input.copies >= 1 && input.copies <= 9999,
    '总册数须为 1–9999 的整数'
  )
  assertRule(input.copies >= activeCount(state, id || ''), '总册数不能少于当前未归还册数')
  assertRule(
    input.year === null ||
      (Number.isInteger(input.year) && input.year >= 1000 && input.year <= 9998),
    '出版年份须为四位整数，或留空'
  )
  assertRule(
    input.publisher.length <= 100 && input.location.length <= 80 && input.summary.length <= 2000,
    '出版社、位置或简介超出长度限制'
  )
  assertRule(
    input.tags.length <= 10 && input.tags.every(tag => tag.trim() && tag.length <= 30),
    '最多 10 个标签，每个 1–30 字'
  )
}
export function saveBook(
  state: LibraryState,
  input: BookInput,
  id?: string,
  today = localDay()
): LibraryState {
  validateBook(input, state, id)
  const previous = state.books.find(book => book.id === id)
  assertRule(!id || previous, '图书不存在')
  const book = {
    ...input,
    title: input.title.trim(),
    author: input.author.trim(),
    isbn: normalizeISBN(input.isbn),
    tags: [...new Set(input.tags.map(tag => tag.trim()))],
    id: id || makeId('book'),
    archived: previous?.archived || false,
    createdOn: previous?.createdOn || today,
  }
  return {
    ...state,
    books: previous
      ? state.books.map(item => (item.id === id ? book : item))
      : [book, ...state.books],
  }
}
export function removeBook(state: LibraryState, id: string): LibraryState {
  assertRule(
    state.books.some(book => book.id === id),
    '图书不存在'
  )
  assertRule(activeCount(state, id) === 0, '仍有未归还图书，不能删除或归档')
  const history = state.loans.some(loan => loan.bookId === id)
  return {
    ...state,
    books: history
      ? state.books.map(book => (book.id === id ? { ...book, archived: true } : book))
      : state.books.filter(book => book.id !== id),
    messages: state.messages.map(message => ({
      ...message,
      sources: message.sources.filter(source => source.bookId !== id),
    })),
  }
}
export function saveReader(state: LibraryState, input: ReaderInput, id?: string): LibraryState {
  assertRule(input.name.trim() && input.code.trim(), '请填写姓名和读者编号')
  assertRule(
    input.name.length <= 60 &&
      input.code.length <= 40 &&
      input.group.length <= 80 &&
      input.note.length <= 500,
    '读者字段超出长度限制'
  )
  assertRule(
    !state.readers.some(
      reader => reader.id !== id && reader.code.toLowerCase() === input.code.trim().toLowerCase()
    ),
    '读者编号已存在'
  )
  assertRule(!id || state.readers.some(reader => reader.id === id), '读者不存在')
  const reader = {
    ...input,
    name: input.name.trim(),
    code: input.code.trim(),
    id: id || makeId('reader'),
  }
  return {
    ...state,
    readers: id
      ? state.readers.map(item => (item.id === id ? reader : item))
      : [reader, ...state.readers],
  }
}
export function removeReader(state: LibraryState, id: string): LibraryState {
  assertRule(
    state.readers.some(reader => reader.id === id),
    '读者不存在'
  )
  assertRule(
    !state.loans.some(loan => loan.readerId === id),
    '读者有关联借阅，请使用停用以保留历史'
  )
  return { ...state, readers: state.readers.filter(reader => reader.id !== id) }
}
export function borrowBook(
  state: LibraryState,
  input: LoanInput,
  today = localDay()
): LibraryState {
  const book = state.books.find(item => item.id === input.bookId)
  assertRule(book && !book.archived, '请选择有效图书')
  assertRule(
    state.readers.some(reader => reader.id === input.readerId && reader.active),
    '请选择启用的读者'
  )
  assertRule(available(state, input.bookId) > 0, '可借库存不足')
  assertRule(
    !state.loans.some(
      loan => loan.bookId === input.bookId && loan.readerId === input.readerId && !loan.returnedOn
    ),
    '该读者已经借阅此书，归还后才能再次借阅'
  )
  assertRule(validDay(input.borrowedOn) && validDay(input.dueOn), '借出日或应还日无效')
  assertRule(
    input.borrowedOn <= today && input.dueOn >= input.borrowedOn,
    '借出日不能在未来，应还日不能早于借出日'
  )
  return {
    ...state,
    loans: [{ ...input, id: makeId('loan'), returnedOn: null, renewals: 0 }, ...state.loans],
  }
}
export function returnBook(state: LibraryState, id: string, today = localDay()): LibraryState {
  const loan = state.loans.find(item => item.id === id)
  assertRule(loan && !loan.returnedOn, '借阅不存在或已归还，不能重复归还')
  assertRule(validDay(today) && today >= loan.borrowedOn, '归还日不能早于借出日')
  return {
    ...state,
    loans: state.loans.map(item => (item.id === id ? { ...item, returnedOn: today } : item)),
  }
}
export function renewBook(state: LibraryState, id: string, today = localDay()): LibraryState {
  const loan = state.loans.find(item => item.id === id)
  assertRule(loan && !loan.returnedOn, '仅未归还记录可以续借')
  assertRule(!overdue(loan, today), '逾期图书不能续借，请先归还')
  assertRule(loan.renewals === 0, '每笔借阅只能续借一次')
  const dueOn = addDays(loan.dueOn, 14)
  assertRule(validDay(dueOn), '续借日期超出支持范围')
  return {
    ...state,
    loans: state.loans.map(item => (item.id === id ? { ...item, dueOn, renewals: 1 } : item)),
  }
}
export function statistics(state: LibraryState, today = localDay()) {
  const books = state.books.filter(book => !book.archived)
  const active = state.loans.filter(loan => !loan.returnedOn)
  const total = books.reduce((sum, book) => sum + book.copies, 0)
  return {
    titles: books.length,
    total,
    available: total - active.length,
    active: active.length,
    overdue: active.filter(loan => overdue(loan, today)).length,
    readers: state.readers.filter(reader => reader.active).length,
    categories: categories.map(category => ({
      category,
      count: books
        .filter(book => book.category === category)
        .reduce((sum, book) => sum + book.copies, 0),
    })),
    trend: Array.from({ length: 30 }, (_, index) => {
      const day = addDays(today, index - 29)
      return {
        day,
        borrowed: state.loans.filter(loan => loan.borrowedOn === day).length,
        returned: state.loans.filter(loan => loan.returnedOn === day).length,
      }
    }),
  }
}
