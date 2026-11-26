import { available, loanStatus } from './model'
import type { Book, LibraryState, Loan, Reader } from './types'

export type CsvReportType = 'books' | 'readers' | 'loans'

type CsvValue = string | number | null

type CsvColumn<T> = {
  label: string
  value: (item: T) => CsvValue
}

function safeCell(value: CsvValue): string {
  const text = (value == null ? '' : String(value)).replace(/\r\n|\r|\n/g, '\r\n')
  const protectedText = /^[\s\uFEFF]*[=+\-@]/.test(text) ? `'${text}` : text
  return `"${protectedText.replace(/"/g, '""')}"`
}

function serialize<T>(columns: CsvColumn<T>[], records: T[]): string {
  const header = columns.map(column => safeCell(column.label)).join(',')
  const rows = records.map(record =>
    columns.map(column => safeCell(column.value(record))).join(',')
  )
  return `\uFEFF${[header, ...rows].join('\r\n')}\r\n`
}

export function createCsvReport(
  type: CsvReportType,
  state: LibraryState,
  today: string
): string {
  if (type === 'books') {
    const columns: CsvColumn<Book>[] = [
      { label: '图书编号', value: book => book.id },
      { label: '书名', value: book => book.title },
      { label: '作者', value: book => book.author },
      { label: '分类', value: book => book.category },
      { label: 'ISBN', value: book => book.isbn },
      { label: '出版社', value: book => book.publisher },
      { label: '出版年份', value: book => book.year },
      { label: '标签', value: book => book.tags.join('；') },
      { label: '简介', value: book => book.summary },
      { label: '馆藏册数', value: book => book.copies },
      { label: '可借册数', value: book => available(state, book.id) },
      { label: '馆藏位置', value: book => book.location },
      { label: '状态', value: book => (book.archived ? '已归档' : '在馆') },
      { label: '录入日期', value: book => book.createdOn },
    ]
    return serialize(columns, state.books)
  }

  if (type === 'readers') {
    const columns: CsvColumn<Reader>[] = [
      { label: '读者编号', value: reader => reader.id },
      { label: '姓名', value: reader => reader.name },
      { label: '借阅卡号', value: reader => reader.code },
      { label: '所属', value: reader => reader.group },
      { label: '状态', value: reader => (reader.active ? '启用' : '停用') },
      {
        label: '未归还笔数',
        value: reader => state.loans.filter(loan => loan.readerId === reader.id && !loan.returnedOn).length,
      },
      {
        label: '历史借阅笔数',
        value: reader => state.loans.filter(loan => loan.readerId === reader.id).length,
      },
    ]
    return serialize(columns, state.readers)
  }

  const books = new Map(state.books.map(book => [book.id, book]))
  const readers = new Map(state.readers.map(reader => [reader.id, reader]))
  const columns: CsvColumn<Loan>[] = [
    { label: '借阅记录编号', value: loan => loan.id },
    { label: '图书编号', value: loan => loan.bookId },
    { label: '图书名称', value: loan => books.get(loan.bookId)?.title ?? '未知图书' },
    { label: '读者编号', value: loan => loan.readerId },
    { label: '读者姓名', value: loan => readers.get(loan.readerId)?.name ?? '未知读者' },
    { label: '借出日期', value: loan => loan.borrowedOn },
    { label: '应还日期', value: loan => loan.dueOn },
    { label: '归还日期', value: loan => loan.returnedOn },
    { label: '续借次数', value: loan => loan.renewals },
    { label: '状态', value: loan => loanStatus(loan, today) },
  ]
  return serialize(columns, state.loans)
}
