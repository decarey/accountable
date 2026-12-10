import { createClient, type SupabaseClient } from '@supabase/supabase-js'

/**
 * A session in this browser (AU3): signing in and out, and the token every request carries.
 * Against Supabase it is supabase-js, which renews the token before it expires and shares the
 * session across tabs. Locally the backend signs the made-up teammates in itself (AU6, A21).
 */
export type Session = {
  signIn: (email: string, password: string) => Promise<void>
  signOut: () => Promise<void>
  token: () => Promise<string | null>
  /** Called when the session starts or ends, in this tab or another. Returns an unsubscribe. */
  onChange: (listener: (signedIn: boolean) => void) => () => void
}

export type SignInProblem = 'wrong' | 'too-many' | 'unreachable'

/** AU2: the three things that can go wrong, in the words the screen shows. */
export const SIGN_IN_MESSAGES: Record<SignInProblem, string> = {
  wrong: "That email and password don't match.",
  'too-many': 'Too many attempts. Wait a minute and try again.',
  unreachable: "Couldn't reach the sign-in service. Check your connection and try again.",
}

export class SignInError extends Error {
  readonly problem: SignInProblem

  constructor(problem: SignInProblem) {
    super(SIGN_IN_MESSAGES[problem])
    this.name = 'SignInError'
    this.problem = problem
  }
}

// ---- Local sign-in (AU6)

export const LOCAL_SESSION_KEY = 'accountable.session'

type StoredSession = { access_token: string; expires_at: string }

function readStored(): StoredSession | null {
  try {
    const stored = JSON.parse(window.localStorage.getItem(LOCAL_SESSION_KEY) ?? 'null') as unknown
    if (
      stored &&
      typeof stored === 'object' &&
      'access_token' in stored &&
      'expires_at' in stored &&
      typeof stored.access_token === 'string' &&
      typeof stored.expires_at === 'string'
    ) {
      return { access_token: stored.access_token, expires_at: stored.expires_at }
    }
  } catch {
    // Unreadable or refused storage is the same as no session.
  }
  return null
}

function problemFor(status: number): SignInProblem {
  if (status === 401) return 'wrong'
  if (status === 429) return 'too-many'
  return 'unreachable'
}

export function localSession(): Session {
  const listeners = new Set<(signedIn: boolean) => void>()
  const tell = (signedIn: boolean) => listeners.forEach((listener) => listener(signedIn))
  return {
    async signIn(email, password) {
      let response: Response
      try {
        // Not apiFetch: a refused password is not a session that ended.
        response = await fetch('/api/auth/local', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, password }),
        })
      } catch {
        throw new SignInError('unreachable')
      }
      if (!response.ok) throw new SignInError(problemFor(response.status))
      const session = (await response.json()) as StoredSession
      window.localStorage.setItem(LOCAL_SESSION_KEY, JSON.stringify(session))
      tell(true)
    },
    async signOut() {
      window.localStorage.removeItem(LOCAL_SESSION_KEY)
      tell(false)
    },
    async token() {
      const stored = readStored()
      if (!stored || Date.parse(stored.expires_at) <= Date.now()) return null
      return stored.access_token
    },
    onChange(listener) {
      listeners.add(listener)
      const onStorage = (event: StorageEvent) => {
        if (event.key === LOCAL_SESSION_KEY) listener(event.newValue !== null)
      }
      window.addEventListener('storage', onStorage)
      return () => {
        listeners.delete(listener)
        window.removeEventListener('storage', onStorage)
      }
    },
  }
}

// ---- Supabase (AU7)

type AuthProblem = { code?: string; status?: number; name?: string }

/** Supabase's error codes, as the three messages the screen knows. */
export function problemForSupabase(error: AuthProblem): SignInProblem {
  if (error.code === 'invalid_credentials') return 'wrong'
  if (error.status === 429 || error.code === 'over_request_rate_limit') return 'too-many'
  if (error.status === 400) return 'wrong'
  return 'unreachable'
}

export function supabaseSession(
  url: string,
  publishableKey: string,
  create: (url: string, key: string) => SupabaseClient = createClient,
): Session {
  const client = create(url, publishableKey)
  return {
    async signIn(email, password) {
      let result: Awaited<ReturnType<typeof client.auth.signInWithPassword>>
      try {
        result = await client.auth.signInWithPassword({ email, password })
      } catch {
        throw new SignInError('unreachable')
      }
      if (result.error) throw new SignInError(problemForSupabase(result.error))
    },
    async signOut() {
      // AU4: this browser only. Other browsers stay signed in.
      await client.auth.signOut({ scope: 'local' })
    },
    async token() {
      const { data } = await client.auth.getSession()
      return data.session?.access_token ?? null
    },
    onChange(listener) {
      const { data } = client.auth.onAuthStateChange((_event, session) =>
        listener(Boolean(session)),
      )
      return () => data.subscription.unsubscribe()
    },
  }
}
