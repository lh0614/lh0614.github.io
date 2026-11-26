import { afterEach, describe, expect, it, vi } from 'vitest'
import { api } from '@/api'
import { statuses, transitions } from '@/model'

afterEach(() => vi.unstubAllGlobals())

describe('API client', () => {
  it('encodes search and filters and omits an empty status', async () => {
    const fetcher = vi.fn().mockResolvedValue(new Response(JSON.stringify({ items: [] })))
    vi.stubGlobal('fetch', fetcher)
    await api.list({
      q: '网络 & 100%',
      status: '',
      page: 2,
      page_size: 50,
      sort_by: 'priority',
      sort_order: 'asc',
    })
    const url = new URL(fetcher.mock.calls[0][0], 'http://localhost')
    expect(url.searchParams.get('q')).toBe('网络 & 100%')
    expect(url.searchParams.get('page')).toBe('2')
    expect(url.searchParams.get('page_size')).toBe('50')
    expect(url.searchParams.get('sort_by')).toBe('priority')
    expect(url.searchParams.get('sort_order')).toBe('asc')
    expect(url.searchParams.has('status')).toBe(false)
  })

  it('keeps backward compatible default sorting and labels invalid pagination fields', async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(new Response('{"items": []}'))
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ detail: [{ loc: ['query', 'page_size'] }] }), { status: 422 })
      )
    vi.stubGlobal('fetch', fetcher)
    const filters = { q: '', status: '' as const, page: 1, page_size: 10 }
    await api.list(filters)
    const url = new URL(fetcher.mock.calls[0][0], 'http://localhost')
    expect(url.searchParams.get('sort_by')).toBe('created_at')
    expect(url.searchParams.get('sort_order')).toBe('desc')
    await expect(api.list({ ...filters, page_size: 101 })).rejects.toMatchObject({
      status: 422,
      message: expect.stringContaining('每页条数'),
    })
  })

  it('uses same-origin cookies and CSRF header, handles logout and expiry', async () => {
    const expired = vi.fn()
    window.addEventListener('workorder-unauthorized', expired)
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(new Response('{}', { status: 401 }))
    vi.stubGlobal('fetch', fetcher)
    try {
      await expect(api.logout()).resolves.toBeUndefined()
      expect(fetcher).toHaveBeenCalledWith(
        '/api/auth/logout',
        expect.objectContaining({
          credentials: 'same-origin',
          headers: expect.objectContaining({ 'X-Workorder-Client': 'web' }),
        })
      )
      await expect(api.me()).rejects.toMatchObject({ status: 401 })
      expect(expired).toHaveBeenCalledTimes(1)
    } finally {
      window.removeEventListener('workorder-unauthorized', expired)
    }
  })

  it('sends the target status and a trimmed note', async () => {
    const fetcher = vi.fn().mockResolvedValue(new Response('{}'))
    vi.stubGlobal('fetch', fetcher)
    await api.update(7, 'in_progress', '  开始排查  ')
    expect(fetcher).toHaveBeenCalledWith(
      '/api/work-orders/7/status',
      expect.objectContaining({
        method: 'PATCH',
        body: JSON.stringify({ target_status: 'in_progress', note: '开始排查' }),
      })
    )
  })

  it('handles validation and conflict errors', async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ detail: [{ loc: ['body', 'title'] }] }), { status: 422 })
      )
      .mockResolvedValueOnce(new Response(JSON.stringify({ detail: '状态冲突' }), { status: 409 }))
    vi.stubGlobal('fetch', fetcher)
    await expect(api.detail(1)).rejects.toThrow('标题格式不正确')
    await expect(api.detail(1)).rejects.toMatchObject({ status: 409, message: '状态冲突' })
  })

  it('reports network errors and non-JSON proxy errors', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockRejectedValueOnce(new TypeError('Failed to fetch'))
        .mockResolvedValueOnce(new Response('Bad Gateway', { status: 502 }))
    )
    await expect(api.detail(1)).rejects.toThrow('避免重复提交')
    await expect(api.detail(1)).rejects.toThrow('502')
  })
})

it('only exposes the four permitted state transitions', () => {
  expect(statuses).toHaveLength(4)
  expect(transitions).toEqual({
    pending: ['in_progress', 'cancelled'],
    in_progress: ['completed', 'cancelled'],
    completed: [],
    cancelled: [],
  })
})
