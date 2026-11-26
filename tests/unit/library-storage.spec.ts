import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createSeed } from '@/pages/library/seed'
import {
  exportBackup,
  loadState,
  MAX_BYTES,
  parseBackup,
  persistState,
  STORAGE_KEY,
  validateState,
} from '@/pages/library/storage'
import { createLibrary } from '@/pages/library/useLibrary'
import type { LibraryState } from '@/pages/library/types'
const today = '2026-10-12'
const clock = () => new Date(2026, 9, 12, 12)
const seed = () => createSeed(today)
beforeEach(() => localStorage.clear())

describe('library persistence and import boundary', () => {
  it('restores the complete state without seeding again', () => {
    const library = createLibrary(localStorage, clock)
    expect(library.state.value.books).toHaveLength(24)
    library.saveReader({ name: '测试读者', code: 'NEW', group: '', note: '', active: true })
    library.setView('table')
    library.ask('推荐科幻书')
    const restored = createLibrary(localStorage, clock)
    expect(restored.state.value).toEqual(library.state.value)
    expect(restored.state.value.readers).toHaveLength(11)
    expect(parseBackup(exportBackup(restored.state.value), today)).toEqual(restored.state.value)
  })
  it('does not seed over an intentionally empty valid library', () => {
    const state = seed()
    state.books = []
    state.readers = []
    state.loans = []
    persistState(localStorage, state)
    expect(createLibrary(localStorage, clock).state.value.books).toHaveLength(0)
  })
  it.each(['{broken', '{"version":2}', 'null'])(
    'keeps corrupt/unsupported bytes intact: %s',
    raw => {
      localStorage.setItem(STORAGE_KEY, raw)
      const library = createLibrary(localStorage, clock)
      expect(library.warning.value).toContain('原始数据已保留')
      expect(library.state.value.books).toHaveLength(0)
      expect(
        library.saveReader({ name: '临时读者', code: 'TEMP', group: '', note: '', active: true })
      ).toBe(true)
      expect(localStorage.getItem(STORAGE_KEY)).toBe(raw)
      expect(library.notice.value).toContain('仅内存')
      library.reset()
      expect(library.warning.value).toBe('')
      expect(parseBackup(localStorage.getItem(STORAGE_KEY)!, today).books).toHaveLength(24)
    }
  )
  it('handles blocked getters and full storage without pretending to save', () => {
    expect(loadState(undefined, today).blocked).toBe(true)
    const storage = {
      getItem: vi.fn(() => null),
      setItem: vi.fn(() => {
        throw new Error('QuotaExceeded')
      }),
    }
    const library = createLibrary(storage, clock)
    expect(library.warning.value).toContain('无法持久保存')
    expect(
      library.saveReader({ name: '内存读者', code: 'TMP', group: '', note: '', active: true })
    ).toBe(true)
    expect(library.state.value.readers).toHaveLength(11)
    expect(library.notice.value).toContain('未持久保存')
    expect(JSON.parse(exportBackup(library.state.value)).readers).toHaveLength(11)
    const unreadable = {
      getItem: () => {
        throw new Error('SecurityError')
      },
      setItem: vi.fn(),
    }
    createLibrary(unreadable, clock)
    expect(unreadable.setItem).not.toHaveBeenCalled()
  })
  const invalid: [string, (state: LibraryState) => void][] = [
    [
      'duplicate IDs',
      state => {
        state.books[1].id = state.books[0].id
      },
    ],
    [
      'invalid ID',
      state => {
        state.books[0].id = '<script>'
      },
    ],
    [
      'bad field type',
      state => {
        ;(state.books[0] as any).title = 123
      },
    ],
    [
      'bad tags',
      state => {
        ;(state.books[0] as any).tags = [null]
      },
    ],
    [
      'unknown category',
      state => {
        ;(state.books[0] as any).category = '外部分类'
      },
    ],
    [
      'bad copies',
      state => {
        state.books[0].copies = -1
      },
    ],
    [
      'orphan loan',
      state => {
        state.loans[0].bookId = 'missing'
      },
    ],
    [
      'orphan reader',
      state => {
        state.loans[0].readerId = 'missing'
      },
    ],
    [
      'invalid dates',
      state => {
        state.loans[0].dueOn = '2026-02-30'
      },
    ],
    [
      'future borrow',
      state => {
        state.loans[0].borrowedOn = '2027-01-01'
      },
    ],
    [
      'invalid return',
      state => {
        state.loans[0].returnedOn = '1900-01-01'
      },
    ],
    [
      'duplicate code',
      state => {
        state.readers[1].code = ' zy0001 '
      },
    ],
    [
      'duplicate ISBN',
      state => {
        state.books[0].isbn = '0306406152'
        state.books[1].isbn = '9780306406157'
      },
    ],
    [
      'archived active loan',
      state => {
        state.books[0].archived = true
      },
    ],
    [
      'duplicate borrow',
      state => {
        state.loans.push({ ...state.loans[0], id: 'loan-unique' })
      },
    ],
    [
      'impossible stock',
      state => {
        state.books[0].copies = 1
        state.loans.push({ ...state.loans[0], id: 'loan-unique', readerId: 'reader-2' })
      },
    ],
    [
      'invalid renewals',
      state => {
        state.loans[0].renewals = 2
      },
    ],
    [
      'bad preference',
      state => {
        ;(state.preferences as any).catalogView = 'unknown'
      },
    ],
    [
      'oversized collection',
      state => {
        state.books = Array.from({ length: 1001 }, () => state.books[0])
      },
    ],
    [
      'orphan message source',
      state => {
        state.messages.push({
          id: 'message-1',
          role: 'assistant',
          content: 'hello',
          createdOn: today,
          sources: [{ bookId: 'missing', reason: 'reason' }],
        })
      },
    ],
  ]
  it.each(invalid)('rejects %s atomically', (_, mutate) => {
    const library = createLibrary(localStorage, clock)
    const before = exportBackup(library.state.value)
    const state = seed()
    mutate(state)
    expect(() => validateState(state, today)).toThrow()
    expect(library.restore(exportBackup(state))).toBe(false)
    expect(exportBackup(library.state.value)).toBe(before)
    expect(localStorage.getItem(STORAGE_KEY)).toBe(before)
  })
  it('enforces byte limits before parsing and message length limits', () => {
    expect(() => parseBackup(' '.repeat(MAX_BYTES + 1), today)).toThrow('4 MB')
    const library = createLibrary(localStorage, clock)
    expect(library.ask('')).toBe(false)
    expect(library.ask('字'.repeat(501))).toBe(false)
    expect(library.state.value.messages).toHaveLength(0)
    for (let index = 0; index < 42; index++) library.ask('馆藏概况')
    expect(library.state.value.messages).toHaveLength(80)
  })
  it('only writes its own key during reset and valid restore', () => {
    localStorage.setItem('ai-workbench-state-v2', 'original')
    const library = createLibrary(localStorage, clock)
    library.reset()
    library.restore(exportBackup(seed()))
    expect(localStorage.getItem('ai-workbench-state-v2')).toBe('original')
    expect(localStorage.length).toBe(2)
  })
  it('revalidates a candidate before changing any live state and copies external data', () => {
    const state = seed()
    const parsed = validateState(state, today)
    state.books[0].title = 'external mutation'
    expect(parsed.books[0].title).toBe('三体')
    const library = createLibrary(localStorage, clock)
    expect(
      library.borrow({ bookId: 'missing', readerId: 'reader-1', borrowedOn: today, dueOn: today })
    ).toBe(false)
    expect(library.state.value.loans).toHaveLength(20)
  })
})
