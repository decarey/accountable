import { type FormEvent, useRef, useState } from 'react'
import { Button } from '../../components/Button'
import { TextField } from '../../components/form/Field'
import { Wordmark } from '../../components/Wordmark'
import { useTheme } from '../../lib/theme'
import { SIGN_IN_MESSAGES, SignInError } from './session'

/** Why the screen is showing, when it isn't the first visit (AU3, AU4). */
export type SignedOutNote = 'ended' | 'signed-out' | null

const NOTES: Record<Exclude<SignedOutNote, null>, string> = {
  ended: 'Your session has ended. Sign in again.',
  'signed-out': "You've signed out.",
}

type Problems = { email?: string; password?: string; form?: string }

function required(email: string, password: string): Problems {
  return {
    email: email.trim() ? undefined : 'Enter your email.',
    password: password ? undefined : 'Enter your password.',
  }
}

/**
 * AU2: one panel in the middle of the page, with the email and password. Enter submits, a sign-in
 * under way isn't started again, and each problem shows where it belongs.
 */
export function SignInScreen({
  note,
  onSignIn,
}: {
  note: SignedOutNote
  onSignIn: (email: string, password: string) => Promise<void>
}) {
  useTheme() // SH6: the sign-in screen shows the remembered theme, and follows the device on System
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [problems, setProblems] = useState<Problems>({})
  const [busy, setBusy] = useState(false)
  const emailRef = useRef<HTMLInputElement>(null)
  const passwordRef = useRef<HTMLInputElement>(null)

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    const missing = required(email, password)
    if (missing.email || missing.password) {
      setProblems(missing)
      ;(missing.email ? emailRef : passwordRef).current?.focus()
      return
    }
    setBusy(true)
    setProblems({})
    try {
      await onSignIn(email.trim(), password)
    } catch (error) {
      const problem = error instanceof SignInError ? error.problem : 'unreachable'
      if (problem === 'wrong') {
        setPassword('')
        passwordRef.current?.focus()
      }
      setProblems({ form: SIGN_IN_MESSAGES[problem] })
      setBusy(false)
    }
  }

  return (
    <main className="grid min-h-screen place-items-center bg-page p-6">
      <div className="w-full max-w-sm rounded-panel bg-panel p-8 shadow-panel">
        <Wordmark />
        <h1 className="mt-8 mb-6 font-serif text-[2.4rem] leading-none">Sign in</h1>
        {note ? (
          <p role="status" className="mb-5 rounded-control bg-page px-3.5 py-2.5 text-[0.9rem]">
            {NOTES[note]}
          </p>
        ) : null}
        <form noValidate onSubmit={submit} className="flex flex-col gap-4">
          <TextField
            ref={emailRef}
            label="Email"
            type="email"
            autoComplete="username"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            onBlur={() => setProblems((now) => ({ ...now, email: required(email, '-').email }))}
            error={problems.email}
          />
          <TextField
            ref={passwordRef}
            label="Password"
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            onBlur={() =>
              setProblems((now) => ({ ...now, password: required('-', password).password }))
            }
            error={problems.password}
          />
          {problems.form ? (
            <p role="alert" className="text-[0.9rem] text-raspberry-ink">
              {problems.form}
            </p>
          ) : null}
          {/* Not `disabled` while signing in: that fades the label below the contrast it needs
              (QB4). `submit` already refuses a second sign-in while one is under way. */}
          <Button type="submit" variant="primary" aria-disabled={busy} className="mt-1 w-full">
            {busy ? 'Signing in' : 'Sign in'}
          </Button>
        </form>
        <p className="mt-5 text-[0.85rem] text-ink-soft">
          No account? Ask whoever runs Accountable to add you.
        </p>
      </div>
    </main>
  )
}
