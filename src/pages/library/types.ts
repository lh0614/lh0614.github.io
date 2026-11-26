export const categories = [
  '文学小说',
  '科技编程',
  '历史人文',
  '经济管理',
  '艺术设计',
  '心理成长',
  '自然科学',
  '生活旅行',
] as const
export type Category = (typeof categories)[number]
export interface Book {
  id: string
  title: string
  author: string
  category: Category
  isbn: string
  publisher: string
  year: number | null
  tags: string[]
  summary: string
  location: string
  copies: number
  archived: boolean
  createdOn: string
}
export type BookInput = Omit<Book, 'id' | 'archived' | 'createdOn'>
export interface Reader {
  id: string
  name: string
  code: string
  group: string
  note: string
  active: boolean
}
export type ReaderInput = Omit<Reader, 'id'>
export interface Loan {
  id: string
  bookId: string
  readerId: string
  borrowedOn: string
  dueOn: string
  returnedOn: string | null
  renewals: number
}
export interface Recommendation {
  bookId: string
  reason: string
}
export interface Message {
  id: string
  role: 'user' | 'assistant'
  content: string
  sources: Recommendation[]
  createdOn: string
}
export interface LibraryState {
  version: 1
  books: Book[]
  readers: Reader[]
  loans: Loan[]
  messages: Message[]
  preferences: { catalogView: 'grid' | 'table' }
}
export interface LoanInput {
  bookId: string
  readerId: string
  borrowedOn: string
  dueOn: string
}
