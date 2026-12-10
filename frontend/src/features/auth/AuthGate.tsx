import { QueryClient, QueryClientProvider, useQueryClient } from '@tanstack/react-query'
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { setTokenSource } from '../../api/client'
import { ErrorState } from '../../components/ErrorState'
import { type AuthConfig, type Me, useAuthConfig, useMe } from './api'
import { localSession, type Session, supabaseSession } from './session'
import { type SignedOutNote, SignInScreen } from './SignInScreen'

type SignedIn = { me: Me; signOut: () => void }

const SignedInContext = createContext<SignedIn | null>(null)

/** Gives the screens inside it the signed-in person. The gate uses it, and so do screen tests. */
export function SignedInProvider({ value, children }: { value: SignedIn; children: ReactNode }) {
  return <SignedInContext.Provider value={value}>{children}</SignedInContext.Provider>
}

/** The signed-in person and how to sign out, for the user menu (SH8, AU4). */
export function useSignedIn(): SignedIn {
  const signedIn = useContext(SignedInContext)
  if (!signedIn) throw new Error('useSignedIn is only for screens inside AuthGate')
  return signedIn
}

function sessionFor(config: AuthConfig): Session {
  if (config.mode === 'supabase' && config.supabase_url && config.publishable_key) {
    return supabaseSession(config.supabase_url, config.publishable_key)
  }
  return localSession()
}

type State =
  | { status: 'checking' }
  | { status: 'signed-out'; note: SignedOutNote }
  | { status: 'signed-in'; records: QueryClient }

/**
 * AU1: signed out, the sign-in screen stands in for the whole app at the same address, so signing
 * in opens the page that was asked for. It also gives every request its token (AU7), and on an
 * ended session or a sign-out forgets every record the browser holds (AU3, AU4).
 */
export function AuthGate({ children }: { children: ReactNode }) {
  const config = useAuthConfig()
  if (config.isError) {
    return <Unreachable onRetry={() => void config.refetch()} />
  }
  if (!config.data) return null
  return <Gate config={config.data}>{children}</Gate>
}

function Unreachable({ onRetry }: { onRetry: () => void }) {
  return (
    <main className="grid min-h-screen place-items-center bg-page p-6">
      <ErrorState message="Couldn't reach Accountable." onRetry={onRetry} />
    </main>
  )
}

function Gate({ config, children }: { config: AuthConfig; children: ReactNode }) {
  const outer = useQueryClient()
  const session = useMemo(() => sessionFor(config), [config])
  const [state, setState] = useState<State>({ status: 'checking' })

  const signingOut = useRef(false)
  // Each session keeps its records in a cache of its own (AU4). The outer one holds only how to
  // sign in. Ending the session empties this one, queries and changes alike, and drops it, so a
  // change still under way at sign-out can only write into the dropped cache.
  const records = useRef<QueryClient | null>(null)

  const startSession = useCallback(() => {
    if (!records.current) {
      records.current = new QueryClient({ defaultOptions: outer.getDefaultOptions() })
    }
    setState({ status: 'signed-in', records: records.current })
  }, [outer])

  const endSession = useCallback((note: SignedOutNote) => {
    records.current?.clear()
    records.current = null
    setState((now) => (now.status === 'signed-out' ? now : { status: 'signed-out', note }))
  }, [])

  useEffect(() => {
    let current = true
    // The API refused the token: end the session here and forget the token, so a reload asks
    // for a sign-in rather than trying it again.
    const refused = () => {
      signingOut.current = true
      endSession('ended')
      void session.signOut().finally(() => {
        signingOut.current = false
      })
    }
    setTokenSource({ token: session.token, onRefused: refused })
    void session.token().then((token) => {
      if (!current) return
      if (token) startSession()
      else setState({ status: 'signed-out', note: null })
    })
    // A session that starts or ends in another tab, or can't be renewed (AU3).
    const unsubscribe = session.onChange((signedIn) => {
      if (signedIn) startSession()
      else if (!signingOut.current) endSession('ended')
    })
    return () => {
      current = false
      unsubscribe()
      setTokenSource(null)
    }
  }, [session, startSession, endSession])

  const signOut = useCallback(() => {
    signingOut.current = true
    void session.signOut().finally(() => {
      endSession('signed-out')
      signingOut.current = false
    })
  }, [session, endSession])

  if (state.status === 'checking') return null
  if (state.status === 'signed-out') {
    return (
      <SignInScreen
        note={state.note}
        onSignIn={async (email, password) => {
          await session.signIn(email, password)
          startSession()
        }}
      />
    )
  }
  return (
    <QueryClientProvider client={state.records}>
      <SignedInApp signOut={signOut}>{children}</SignedInApp>
    </QueryClientProvider>
  )
}

/** Loads who is signed in, then shows the app. If that fails, says so with a retry (R8). */
function SignedInApp({ signOut, children }: { signOut: () => void; children: ReactNode }) {
  const me = useMe()
  if (me.isError) return <Unreachable onRetry={() => void me.refetch()} />
  if (!me.data) return null
  return <SignedInProvider value={{ me: me.data, signOut }}>{children}</SignedInProvider>
}
