import { useQueryClient } from '@tanstack/react-query'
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
import { authKeys } from './keys'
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

type State = { status: 'checking' | 'signed-out' | 'signed-in'; note: SignedOutNote }

/**
 * AU1: signed out, the sign-in screen stands in for the whole app at the same address, so signing
 * in opens the page that was asked for. It also gives every request its token (AU7), and on an
 * ended session or a sign-out forgets every record the browser holds (AU3, AU4).
 */
export function AuthGate({ children }: { children: ReactNode }) {
  const config = useAuthConfig()
  if (config.isError) {
    return (
      <main className="grid min-h-screen place-items-center bg-page p-6">
        <ErrorState message="Couldn't reach Accountable." onRetry={() => void config.refetch()} />
      </main>
    )
  }
  if (!config.data) return null
  return <Gate config={config.data}>{children}</Gate>
}

function Gate({ config, children }: { config: AuthConfig; children: ReactNode }) {
  const queryClient = useQueryClient()
  const session = useMemo(() => sessionFor(config), [config])
  const [state, setState] = useState<State>({ status: 'checking', note: null })

  const signingOut = useRef(false)

  const endSession = useCallback(
    (note: SignedOutNote) => {
      // Every record this browser holds goes, and only how to sign in stays.
      const [root, name] = authKeys.config
      queryClient.removeQueries({
        predicate: ({ queryKey }) => queryKey[0] !== root || queryKey[1] !== name,
      })
      setState((now) => (now.status === 'signed-out' ? now : { status: 'signed-out', note }))
    },
    [queryClient],
  )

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
      if (current) setState({ status: token ? 'signed-in' : 'signed-out', note: null })
    })
    // A session that starts or ends in another tab, or can't be renewed (AU3).
    const unsubscribe = session.onChange((signedIn) => {
      if (signedIn) setState({ status: 'signed-in', note: null })
      else if (!signingOut.current) endSession('ended')
    })
    return () => {
      current = false
      unsubscribe()
      setTokenSource(null)
    }
  }, [session, endSession])

  const me = useMe(state.status === 'signed-in')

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
          setState({ status: 'signed-in', note: null })
        }}
      />
    )
  }
  if (!me.data) return null
  return <SignedInProvider value={{ me: me.data, signOut }}>{children}</SignedInProvider>
}
