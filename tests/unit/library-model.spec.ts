import { describe, expect, it } from 'vitest'
import { createSeed } from '@/pages/library/seed'
import {
  addDays,
  activeCount,
  available,
  borrowBook,
  dueSoonLoans,
  isbnKey,
  loanStatus,
  localDay,
  overdue,
  removeBook,
  removeReader,
  renewBook,
  returnBook,
  saveBook,
  saveReader,
  statistics,
  validDay,
  validISBN,
} from '@/pages/library/model'

const today = '2026-10-12'
const seed = () => createSeed(today)
const loanInput = {
  bookId: 'book-24',
  readerId: 'reader-1',
  borrowedOn: today,
  dueOn: addDays(today, 14),
}

describe('library domain invariants', () => {
  it('seeds 24 titles, 10 fictional readers and all loan states', () => {
    const state = seed()
    expect(state.books).toHaveLength(24)
    expect(state.readers).toHaveLength(10)
    expect(new Set(state.loans.map(loan => loanStatus(loan, today)))).toEqual(
      new Set(['已归还', '已逾期', '借阅中'])
    )
    expect(statistics(state, today).available).toBe(statistics(state, today).total - 8)
  })
  it('uses local calendar dates, validates impossible dates and handles leap years', () => {
    expect(localDay(new Date(2026, 9, 12, 0, 1))).toBe(today)
    expect(validDay('2026-02-30')).toBe(false)
    expect(validDay('2024-02-29')).toBe(true)
    expect(validDay('2026-2-01')).toBe(false)
    expect(addDays('2024-02-28', 2)).toBe('2024-03-01')
    expect(addDays('2026-03-08', 1)).toBe('2026-03-09')
    expect(() => addDays('bad', 1)).toThrow('日期无效')
  })
  it('treats the due date as on time until the next local day', () => {
    const loan = { ...seed().loans[0], dueOn: today }
    expect(overdue(loan, today)).toBe(false)
    expect(overdue(loan, addDays(today, 1))).toBe(true)
    expect(overdue({ ...loan, returnedOn: today }, addDays(today, 1))).toBe(false)
  })
  it('finds active loans due today through the seventh day, excluding overdue and returned loans', () => {
    const base = seed().loans[0]
    const loans = [
      { ...base, id: 'today', dueOn: today },
      { ...base, id: 'seventh-day', dueOn: addDays(today, 7) },
      { ...base, id: 'outside-window', dueOn: addDays(today, 8) },
      { ...base, id: 'overdue', dueOn: addDays(today, -1) },
      { ...base, id: 'returned', dueOn: today, returnedOn: today },
    ]
    expect(dueSoonLoans(loans, today).map(loan => loan.id)).toEqual(['today', 'seventh-day'])
  })
  it.each(['978-0-306-40615-7', '0-306-40615-2', '9780306406157', ''])(
    'accepts valid optional ISBN %s',
    isbn => {
      expect(validISBN(isbn)).toBe(true)
    }
  )
  it.each(['9780306406158', '123', '030640615X', '1111111111111'])(
    'rejects invalid ISBN %s',
    isbn => {
      expect(validISBN(isbn)).toBe(false)
    }
  )
  it('checks normalized duplicates including ISBN-10/13 equivalents', () => {
    const state = seed()
    const first = saveBook(state, { ...state.books[0], isbn: '0-306-40615-2' }, state.books[0].id)
    expect(isbnKey('0306406152')).toBe('9780306406157')
    expect(() =>
      saveBook(first, { ...state.books[1], isbn: '9780306406157' }, state.books[1].id)
    ).toThrow('ISBN 已存在')
  })
  it('performs borrow-renew-return atomically and updates all statistics', () => {
    const original = seed()
    const stock = available(original, loanInput.bookId)
    const borrowed = borrowBook(original, loanInput, today)
    expect(original.loans).toHaveLength(20)
    const id = borrowed.loans[0].id
    expect(available(borrowed, loanInput.bookId)).toBe(stock - 1)
    expect(statistics(borrowed, today).active).toBe(9)
    const renewed = renewBook(borrowed, id, today)
    expect(renewed.loans[0].dueOn).toBe(addDays(today, 28))
    const returned = returnBook(renewed, id, today)
    expect(available(returned, loanInput.bookId)).toBe(stock)
    expect(statistics(returned, today).active).toBe(8)
    expect(() => returnBook(returned, id, today)).toThrow('已归还')
    expect(() => renewBook(returned, id, today)).toThrow('未归还')
  })
  it('blocks duplicate active borrowing, inactive readers, bad dates and empty stock', () => {
    const state = seed()
    expect(() => borrowBook(state, { ...loanInput, readerId: 'reader-10' }, today)).toThrow('启用')
    expect(() => borrowBook(state, { ...loanInput, borrowedOn: '2026-10-13' }, today)).toThrow(
      '未来'
    )
    expect(() => borrowBook(state, { ...loanInput, dueOn: '2026-10-11' }, today)).toThrow('早于')
    expect(() => borrowBook(state, { ...loanInput, dueOn: '2026-02-30' }, today)).toThrow('无效')
    const borrowed = borrowBook(state, loanInput, today)
    expect(() => borrowBook(borrowed, loanInput, today)).toThrow('已经借阅')
    const one = saveBook(state, { ...state.books[23], copies: 1 }, 'book-24')
    const exhausted = borrowBook(one, loanInput, today)
    expect(() => borrowBook(exhausted, { ...loanInput, readerId: 'reader-2' }, today)).toThrow(
      '库存不足'
    )
  })
  it('prevents second or overdue renewal and allows renewal on the due day', () => {
    const state = seed()
    expect(() => renewBook(state, 'loan-7', today)).toThrow('逾期')
    const renewed = renewBook(state, 'loan-1', state.loans[0].dueOn)
    expect(() => renewBook(renewed, 'loan-1', today)).toThrow('只能续借一次')
  })
  it('allows inactive readers to return but preserves associated history', () => {
    const state = seed()
    const disabled = saveReader(state, { ...state.readers[0], active: false }, 'reader-1')
    expect(returnBook(disabled, 'loan-1', today).loans[0].returnedOn).toBe(today)
    expect(() => removeReader(disabled, 'reader-1')).toThrow('保留历史')
    expect(removeReader(state, 'reader-10').readers).toHaveLength(9)
  })
  it('protects loan-related books and archives returned history without cascading', () => {
    const state = seed()
    expect(() => removeBook(state, 'book-1')).toThrow('未归还')
    const archived = removeBook(state, 'book-9')
    expect(archived.books.find(book => book.id === 'book-9')?.archived).toBe(true)
    expect(archived.loans).toHaveLength(state.loans.length)
    expect(available(archived, 'book-9')).toBe(0)
    expect(removeBook(state, 'book-24').books).toHaveLength(23)
    expect(() => borrowBook(archived, { ...loanInput, bookId: 'book-9' }, today)).toThrow(
      '有效图书'
    )
  })
  it('validates copies, required fields, years and reader code uniqueness', () => {
    const state = borrowBook(
      seed(),
      { ...loanInput, bookId: 'book-1', readerId: 'reader-2' },
      today
    )
    expect(activeCount(state, 'book-1')).toBe(2)
    expect(() => saveBook(state, { ...state.books[0], copies: 1 }, 'book-1')).toThrow('未归还册数')
    for (const copies of [0, 1.5, 10000, NaN])
      expect(() => saveBook(state, { ...state.books[0], copies }, 'book-1')).toThrow('整数')
    expect(() => saveBook(state, { ...state.books[0], title: ' ' }, 'book-1')).toThrow('书名和作者')
    expect(() => saveBook(state, { ...state.books[0], year: 2 }, 'book-1')).toThrow('年份')
    expect(() => saveReader(state, { ...state.readers[1], code: ' zy0001 ' }, 'reader-2')).toThrow(
      '编号已存在'
    )
  })
  it('computes exact 30-day totals from live operations', () => {
    const state = borrowBook(seed(), loanInput, today)
    const stats = statistics(state, today)
    expect(stats.trend).toHaveLength(30)
    expect(stats.trend[29]).toEqual({ day: today, borrowed: 2, returned: 1 })
    expect(stats.categories.reduce((sum, item) => sum + item.count, 0)).toBe(stats.total)
  })
})
