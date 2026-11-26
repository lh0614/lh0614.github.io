import { afterEach, expect, it, vi } from 'vitest'
import { api } from '@/api'

const filters = { q: '', status: '' as const, page: 1, page_size: 10 }

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

it.each([
  ['me', () => api.me()],
  ['login', () => api.login({ username: 'test', password: 'test-only' })],
  ['register', () => api.register({ username: 'test', password: 'test-only' })],
  ['logout', () => api.logout()],
  ['list', () => api.list(filters)],
  ['detail', () => api.detail(1)],
  [
    'create',
    () =>
      api.create({
        title: 'test',
        description: 'test',
        requester_name: 'test',
        requester_email: null,
        priority: 2,
      }),
  ],
  ['update', () => api.update(1, 'in_progress', '')],
] as const)('bounds %s to 15 seconds even when fetch ignores abort', async (_, call) => {
  vi.useFakeTimers()
  const fetcher = vi.fn(() => new Promise<Response>(() => {}))
  vi.stubGlobal('fetch', fetcher)
  const result = expect(call()).rejects.toMatchObject({
    status: 0,
    message: expect.stringContaining('超时'),
  })
  await vi.advanceTimersByTimeAsync(15000)
  await result
  expect((fetcher.mock.calls[0] as unknown as [string, RequestInit])[1].signal?.aborted).toBe(true)
  expect(vi.getTimerCount()).toBe(0)
})

it.each([200, 502])('bounds stalled response bodies for status %s', async status => {
  vi.useFakeTimers()
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValue({
      ok: status === 200,
      status,
      json: () => new Promise(() => {}),
    })
  )
  const result = expect(api.me()).rejects.toMatchObject({
    status: 0,
    message: expect.stringContaining('超时'),
  })
  await vi.advanceTimersByTimeAsync(15000)
  await result
})

it('does not expire the application on a list 401', async () => {
  const expired = vi.fn()
  window.addEventListener('workorder-unauthorized', expired)
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('{}', { status: 401 })))
  try {
    await expect(api.list(filters)).rejects.toMatchObject({ status: 401 })
    expect(expired).not.toHaveBeenCalled()
  } finally {
    window.removeEventListener('workorder-unauthorized', expired)
  }
})

it('clears the deadline after successful authentication', async () => {
  vi.useFakeTimers()
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('{"id":1}')))
  await expect(api.me()).resolves.toEqual({ id: 1 })
  expect(vi.getTimerCount()).toBe(0)
})
