import { describe, expect, it } from 'vitest'
import { answerQuestion, suggestCategory } from '@/pages/library/ai'
import { createSeed } from '@/pages/library/seed'
import { available, removeBook } from '@/pages/library/model'
const today = '2026-10-12'

describe('local library assistant', () => {
  it('matches metadata and coding synonyms deterministically without changing data', () => {
    const state = createSeed(today)
    const before = JSON.stringify(state)
    const result = answerQuestion(state, '推荐写代码的书')
    expect(result.sources.some(source => source.bookId === 'book-5')).toBe(true)
    expect(result.sources.every(source => source.reason.includes('编程'))).toBe(true)
    expect(answerQuestion(state, '推荐写代码的书')).toEqual(result)
    expect(JSON.stringify(state)).toBe(before)
  })
  it('returns an existing book for direct title, author, category and tag queries', () => {
    const state = createSeed(today)
    expect(answerQuestion(state, '三体可借吗').sources.map(source => source.bookId)).toContain(
      'book-1'
    )
    expect(answerQuestion(state, '余华的书').sources.map(source => source.bookId)).toEqual([
      'book-2',
    ])
    expect(
      answerQuestion(state, '推荐历史人文类图书').sources.every(
        source => state.books.find(book => book.id === source.bookId)?.category === '历史人文'
      )
    ).toBe(true)
    expect(answerQuestion(state, '推荐宇宙主题').sources.length).toBeGreaterThan(0)
  })
  it('filters availability and excludes archived titles', () => {
    const state = createSeed(today)
    state.books[0].copies = 1
    expect(available(state, 'book-1')).toBe(0)
    expect(answerQuestion(state, '推荐可借的科幻书').sources).toHaveLength(0)
    const archived = removeBook(state, 'book-9')
    expect(answerQuestion(archived, '乡土中国').sources).toHaveLength(0)
    expect(
      answerQuestion(archived, '推荐几本书').sources.every(source =>
        archived.books.some(book => book.id === source.bookId && !book.archived)
      )
    ).toBe(true)
  })
  it('does not invent external titles or silently claim unsupported criteria', () => {
    const state = createSeed(today)
    expect(answerQuestion(state, '推荐火星种植技术').sources).toHaveLength(0)
    for (const query of ['评分最高的书', '适合8岁的书', '最新出版的书', '不要科幻书', '今天天气']) {
      expect(answerQuestion(state, query).content).toContain('暂不支持')
      expect(answerQuestion(state, query).sources).toHaveLength(0)
    }
    expect(answerQuestion(state, '科幻但要火星种植').content).toContain('未作为筛选条件')
  })
  it('reports exact current statistics and has no sources for summary answers', () => {
    const result = answerQuestion(createSeed(today), '馆藏概况', today)
    expect(result.content).toContain('24 种、84 册')
    expect(result.content).toContain('未归还 8 笔，其中逾期 2 笔')
    expect(result.sources).toHaveLength(0)
  })
  it('offers explainable category suggestions without fabricating metadata', () => {
    expect(suggestCategory('Python 编程 算法')).toEqual({
      category: '科技编程',
      reason: expect.stringContaining('编程'),
    })
    expect(suggestCategory('')).toBeNull()
    expect(suggestCategory('没有明确主题')).toBeNull()
  })
  it('treats malicious text as data and limits result size', () => {
    const state = createSeed(today)
    const result = answerQuestion(state, '<img src=x onerror=alert(1)>')
    expect(result.sources).toHaveLength(0)
    expect(answerQuestion(state, '推荐几本书').sources.length).toBeLessThanOrEqual(6)
  })
})
