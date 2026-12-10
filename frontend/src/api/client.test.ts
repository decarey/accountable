import { afterEach, describe, expect, it, vi } from 'vitest'
import { jsonResponse } from '../test/render'
import { apiFetch, setTokenSource } from './client'

function stubFetch(response: () => Response) {
  const fetch = vi.fn(async () => response())
  vi.stubGlobal('fetch', fetch)
  return fetch
}

function headersOf(fetch: ReturnType<typeof stubFetch>, call = 0): Record<string, string> {
  const init = fetch.mock.calls[call] as unknown as [string, RequestInit]
  return (init[1].headers ?? {}) as Record<string, string>
}

describe('apiFetch and the session token', () => {
  afterEach(() => {
    setTokenSource(null)
    vi.unstubAllGlobals()
  })

  it('[AU7] sends the session token with every request', async () => {
    const fetch = stubFetch(() => jsonResponse(200, { ok: true }))
    setTokenSource({ token: async () => 'tok-1', onRefused: vi.fn() })
    await apiFetch('/organizations')
    await apiFetch('/organizations', { method: 'POST', body: { name: 'Acme' } })
    expect(headersOf(fetch, 0)).toEqual({ Authorization: 'Bearer tok-1' })
    expect(headersOf(fetch, 1)).toEqual({
      Authorization: 'Bearer tok-1',
      'Content-Type': 'application/json',
    })
  })

  it('[AU7] sends no Authorization header without a session', async () => {
    const fetch = stubFetch(() => jsonResponse(200, {}))
    await apiFetch('/auth/config')
    expect(headersOf(fetch)).toEqual({})
  })

  it('[AU3] [AU7] a 401 ends the session and still fails the request', async () => {
    stubFetch(() =>
      jsonResponse(401, { error: { code: 'unauthorized', message: 'Sign in to continue.' } }),
    )
    const onRefused = vi.fn()
    setTokenSource({ token: async () => 'stale', onRefused })
    await expect(apiFetch('/organizations')).rejects.toMatchObject({ status: 401 })
    expect(onRefused).toHaveBeenCalledTimes(1)
  })

  it('[AU3] any other failure leaves the session alone', async () => {
    stubFetch(() => jsonResponse(404, { error: { code: 'not_found', message: 'Gone' } }))
    const onRefused = vi.fn()
    setTokenSource({ token: async () => 'tok', onRefused })
    await expect(apiFetch('/deals/9')).rejects.toMatchObject({ status: 404 })
    expect(onRefused).not.toHaveBeenCalled()
  })
})
