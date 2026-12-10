import type { SupabaseClient } from '@supabase/supabase-js'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { jsonResponse, stubApi } from '../../test/render'
import {
  LOCAL_SESSION_KEY,
  localSession,
  problemForSupabase,
  SIGN_IN_MESSAGES,
  SignInError,
  supabaseSession,
} from './session'

const LATER = '2999-01-01T00:00:00Z'

describe('the local session', () => {
  beforeEach(() => window.localStorage.clear())
  afterEach(() => vi.unstubAllGlobals())

  it('[AU6] [AU3] keeps its token in this browser after signing in, and signing out clears it', async () => {
    const calls = stubApi(() => ({ access_token: 'tok-1', expires_at: LATER }))
    const session = localSession()
    const changes: boolean[] = []
    session.onChange((signedIn) => changes.push(signedIn))

    await session.signIn('sam@example.com', 'accountable')
    expect(calls[0]?.url.pathname).toBe('/api/auth/local')
    expect(calls[0]?.body).toEqual({ email: 'sam@example.com', password: 'accountable' })
    expect(await session.token()).toBe('tok-1')
    expect(await localSession().token()).toBe('tok-1') // a reload, or another tab

    await session.signOut()
    expect(window.localStorage.getItem(LOCAL_SESSION_KEY)).toBeNull()
    expect(await session.token()).toBeNull()
    expect(changes).toEqual([true, false])
  })

  it('[AU3] treats an expired or unreadable token as no session', async () => {
    window.localStorage.setItem(
      LOCAL_SESSION_KEY,
      JSON.stringify({ access_token: 'old', expires_at: '2001-01-01T00:00:00Z' }),
    )
    expect(await localSession().token()).toBeNull()
    window.localStorage.setItem(LOCAL_SESSION_KEY, '{not json')
    expect(await localSession().token()).toBeNull()
  })

  it.each([
    [401, 'wrong'],
    [429, 'too-many'],
    [502, 'unreachable'],
  ] as const)('[AU6] [AU2] a %i is told as %s', async (status, problem) => {
    stubApi(() => jsonResponse(status, { error: { message: 'x' } }))
    await expect(localSession().signIn('sam@example.com', 'nope')).rejects.toMatchObject({
      problem,
      message: SIGN_IN_MESSAGES[problem],
    })
  })

  it('[AU2] a sign-in that cannot reach the server says so', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')))
    await expect(localSession().signIn('sam@example.com', 'x')).rejects.toBeInstanceOf(SignInError)
  })

  it('[AU3] [A23] renews a session past its half-life once, however many requests ask', async () => {
    const soon = new Date(Date.now() + 60 * 60 * 1000).toISOString()
    window.localStorage.setItem(
      LOCAL_SESSION_KEY,
      JSON.stringify({ access_token: 'old', expires_at: soon }),
    )
    const calls = stubApi(() => ({ access_token: 'new', expires_at: LATER }))
    const session = localSession()
    expect(await Promise.all([session.token(), session.token()])).toEqual(['new', 'new'])
    expect(calls.map((call) => call.url.pathname)).toEqual(['/api/auth/local/renew'])
    expect(await localSession().token()).toBe('new') // kept for a reload, with no more renewing
    expect(calls).toHaveLength(1)
  })

  it('[AU3] [A23] keeps the current token when a renewal fails, while it still works', async () => {
    const soon = new Date(Date.now() + 60 * 60 * 1000).toISOString()
    window.localStorage.setItem(
      LOCAL_SESSION_KEY,
      JSON.stringify({ access_token: 'old', expires_at: soon }),
    )
    stubApi(() => jsonResponse(503, {}))
    expect(await localSession().token()).toBe('old')
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')))
    expect(await localSession().token()).toBe('old')
  })

  it('[AU3] hears a sign-out in another tab', () => {
    const changes: boolean[] = []
    const stop = localSession().onChange((signedIn) => changes.push(signedIn))
    window.dispatchEvent(new StorageEvent('storage', { key: LOCAL_SESSION_KEY, newValue: null }))
    window.dispatchEvent(new StorageEvent('storage', { key: 'other', newValue: null }))
    stop()
    window.dispatchEvent(new StorageEvent('storage', { key: LOCAL_SESSION_KEY, newValue: null }))
    expect(changes).toEqual([false])
  })
})

describe('the Supabase session', () => {
  it.each([
    [{ code: 'invalid_credentials', status: 400 }, 'wrong'],
    [{ code: 'over_request_rate_limit', status: 429 }, 'too-many'],
    [{ status: 429 }, 'too-many'],
    [{ name: 'AuthRetryableFetchError', status: 0 }, 'unreachable'],
  ] as const)('[AU2] [AU3] maps a Supabase error %o to %s', (error, problem) => {
    expect(problemForSupabase(error)).toBe(problem)
  })

  function stubbedClient(signInResult: unknown, accessToken: string | null = 'sb-token') {
    const auth = {
      signInWithPassword: vi.fn().mockResolvedValue(signInResult),
      signOut: vi.fn().mockResolvedValue({ error: null }),
      getSession: vi.fn().mockResolvedValue({
        data: { session: accessToken ? { access_token: accessToken } : null },
      }),
      onAuthStateChange: vi.fn((listener: (event: string, session: unknown) => void) => {
        listener('SIGNED_OUT', null)
        return { data: { subscription: { unsubscribe: vi.fn() } } }
      }),
    }
    const create = vi.fn(() => ({ auth }) as unknown as SupabaseClient)
    return { auth, create }
  }

  it('[AU7] [AU4] signs in with supabase-js, gives its token and signs out of this browser only', async () => {
    const { auth, create } = stubbedClient({ data: {}, error: null })
    const session = supabaseSession('https://p.supabase.co', 'sb_publishable_x', create)
    expect(create).toHaveBeenCalledWith('https://p.supabase.co', 'sb_publishable_x')

    await session.signIn('dana@example.com', 'secret')
    expect(auth.signInWithPassword).toHaveBeenCalledWith({
      email: 'dana@example.com',
      password: 'secret',
    })
    expect(await session.token()).toBe('sb-token')
    await session.signOut()
    expect(auth.signOut).toHaveBeenCalledWith({ scope: 'local' })

    const changes: boolean[] = []
    session.onChange((signedIn) => changes.push(signedIn))()
    expect(changes).toEqual([false])
  })

  it('[AU2] turns a refused password into the message', async () => {
    const { create } = stubbedClient({ data: {}, error: { code: 'invalid_credentials' } })
    const session = supabaseSession('https://p.supabase.co', 'k', create)
    await expect(session.signIn('dana@example.com', 'x')).rejects.toMatchObject({
      message: "That email and password don't match.",
    })
  })
})
