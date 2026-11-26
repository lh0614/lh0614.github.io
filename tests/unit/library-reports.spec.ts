import { describe, expect, it } from 'vitest'
import { createSeed } from '@/pages/library/seed'
import { createCsvReport, type CsvReportType } from '@/pages/library/reports'
import type { LibraryState } from '@/pages/library/types'

const today = '2026-10-12'

function parseCsv(source: string): string[][] {
  const text = source.startsWith('\uFEFF') ? source.slice(1) : source
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let quoted = false

  for (let index = 0; index < text.length; index += 1) {
    const char = text[index]
    if (quoted) {
      if (char === '"' && text[index + 1] === '"') {
        cell += '"'
        index += 1
      } else if (char === '"') {
        quoted = false
      } else {
        cell += char
      }
    } else if (char === '"') {
      quoted = true
    } else if (char === ',') {
      row.push(cell)
      cell = ''
    } else if (char === '\r' && text[index + 1] === '\n') {
      row.push(cell)
      rows.push(row)
      row = []
      cell = ''
      index += 1
    } else {
      cell += char
    }
  }

  if (quoted) throw new Error('CSV contains an unclosed quoted field')
  if (row.length || cell) {
    row.push(cell)
    rows.push(row)
  }
  return rows
}

function report(type: CsvReportType, state = createSeed(today)) {
  return createCsvReport(type, state, today)
}

describe('library CSV reports', () => {
  it('exports the intended book columns as UTF-8 text with BOM, CRLF and escaped fields', () => {
    const state = createSeed(today)
    state.books[0].title = '=SUM(1,2)'
    state.books[0].publisher = '+HYPERLINK("https://example.test","open")'
    state.books[0].summary = '摘要,含"引号"\n第二行'

    const csv = report('books', state)
    const rows = parseCsv(csv)

    expect(csv.charCodeAt(0)).toBe(0xfeff)
    expect(csv.endsWith('\r\n')).toBe(true)
    expect(csv.slice(1).match(/\r\n/g)?.length).toBeGreaterThan(rows.length - 1)
    expect(rows[0]).toEqual([
      '图书编号',
      '书名',
      '作者',
      '分类',
      'ISBN',
      '出版社',
      '出版年份',
      '标签',
      '简介',
      '馆藏册数',
      '可借册数',
      '馆藏位置',
      '状态',
      '录入日期',
    ])
    expect(rows[1][1]).toBe("'=SUM(1,2)")
    expect(rows[1][5]).toBe("'+HYPERLINK(\"https://example.test\",\"open\")")
    expect(rows[1][8]).toBe('摘要,含"引号"\r\n第二行')
  })

  it('exports reader summaries without private notes and guards formula-like names', () => {
    const state = createSeed(today)
    state.readers[0].name = '\t=HYPERLINK("https://example.test")'

    const rows = parseCsv(report('readers', state))

    expect(rows[0]).toEqual([
      '读者编号',
      '姓名',
      '借阅卡号',
      '所属',
      '状态',
      '未归还笔数',
      '历史借阅笔数',
    ])
    expect(rows[1][1]).toBe("'\t=HYPERLINK(\"https://example.test\")")
    expect(rows[1]).not.toContain('虚构演示读者')
    expect(rows.flat().join(',')).not.toContain('note')
  })

  it('exports loan identifiers, dates, renewals and derived statuses without conversations', () => {
    const state = createSeed(today)
    state.messages.push({
      id: 'message-test',
      role: 'assistant',
      content: 'PRIVATE ASSISTANT CONVERSATION',
      sources: [],
      createdOn: today,
    })

    const csv = report('loans', state)
    const rows = parseCsv(csv)

    expect(rows[0]).toEqual([
      '借阅记录编号',
      '图书编号',
      '图书名称',
      '读者编号',
      '读者姓名',
      '借出日期',
      '应还日期',
      '归还日期',
      '续借次数',
      '状态',
    ])
    expect(rows[1]).toHaveLength(10)
    expect(rows.flat().join(',')).not.toContain('PRIVATE ASSISTANT CONVERSATION')
    expect(rows.flat().join(',')).not.toContain('虚构演示读者')
  })

  it.each(['books', 'readers', 'loans'] as const)(
    'does not mutate library state while generating the %s report',
    type => {
      const state: LibraryState = createSeed(today)
      const before = JSON.stringify(state)
      createCsvReport(type, state, today)
      expect(JSON.stringify(state)).toBe(before)
    }
  )
})
