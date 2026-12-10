import { useQuery } from '@tanstack/react-query'
import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { apiFetch } from '../../api/client'
import { jsonResponse, renderWithProviders, stubApi } from '../../test/render'
import { AuthGate, useSignedIn } from './index'
import { LOCAL_SESSION_KEY } from './session'

const ME = { id: 2, name: 'Sam Patel', email: 'sam@example.com', initials: 'SP' }
const LATER = '2999-01-01T00:00:00Z'

type Answers = {
  signIn?: () => unknown
  organizations?: () => unknown
}

function serve(answers: Answers = {}) {
  return stubApi(({ url }) => {
    if (url.pathname === '/api/auth/config') return { mode: 'local' }
    if (url.pathname === '/api/auth/local') {
      return answers.signIn?.() ?? { access_token: 'tok', expires_at: LATER }
    }
    if (url.pathname === '/api/me') return ME
    if (url.pathname === '/api/organizations') return answers.organizations?.() ?? { items: [] }
    return jsonResponse(404, {})
  })
}

/** Stands in for the app: who is signed in, a request of its own, and Sign out. */
function TheApp() {
  const { me, signOut } = useSignedIn()
  const organizations = useQuery({
    queryKey: ['organizations'],
    queryFn: () => apiFetch<{ items: unknown[] }>('/organizations'),
  })
  return (
    <div>
      <p>Signed in as {me.name}</p>
      <p>{organizations.isSuccess ? 'Organizations loaded' : 'Loading organizations'}</p>
      <button type="button" onClick={signOut}>
        Sign out
      </button>
    </div>
  )
}

function renderGate(path = '/deals/3') {
  return renderWithProviders(
    <AuthGate>
      <TheApp />
    </AuthGate>,
    path,
  )
}

async function fillIn(email: string, password: string) {
  const user = userEvent.setup()
  await screen.findByRole('heading', { name: 'Sign in' })
  if (email) await user.type(await screen.findByLabelText(/Email/), email)
  if (password) await user.type(screen.getByLabelText(/Password/), password)
  return user
}

describe('signing in', () => {
  beforeEach(() => window.localStorage.clear())
  afterEach(() => vi.unstubAllGlobals())

  it('[AU1] [AU2] signed out, shows the sign-in screen and nothing of the app', async () => {
    serve()
    renderGate()
    expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeInTheDocument()
    expect(screen.getByText('No account? Ask whoever runs Accountable to add you.')).toBeVisible()
    expect(screen.queryByText(/Signed in as/)).not.toBeInTheDocument()
    expect(screen.queryByText(/session has ended|signed out/)).not.toBeInTheDocument()
  })

  it('[AU1] signing in opens the page that was asked for', async () => {
    const calls = serve()
    renderGate('/deals/3')
    const user = await fillIn('sam@example.com', 'accountable')
    await user.click(screen.getByRole('button', { name: 'Sign in' }))
    expect(await screen.findByText('Signed in as Sam Patel')).toBeVisible()
    expect(screen.getByTestId('location')).toHaveTextContent('/deals/3')
    expect(await screen.findByText('Organizations loaded')).toBeVisible()
    const organizations = calls.find((call) => call.url.pathname === '/api/organizations')
    expect(organizations).toBeDefined()
  })

  it('[AU3] a session already in this browser goes straight to the app', async () => {
    window.localStorage.setItem(
      LOCAL_SESSION_KEY,
      JSON.stringify({ access_token: 'tok', expires_at: LATER }),
    )
    serve()
    renderGate()
    expect(await screen.findByText('Signed in as Sam Patel')).toBeVisible()
  })

  it('[AU2] empty fields show their messages beside them and the first takes the focus', async () => {
    const calls = serve()
    renderGate()
    const user = await fillIn('', '')
    await user.click(screen.getByRole('button', { name: 'Sign in' }))
    expect(screen.getByText('Enter your email.')).toBeVisible()
    expect(screen.getByText('Enter your password.')).toBeVisible()
    expect(screen.getByLabelText(/Email/)).toHaveFocus()
    expect(calls.some((call) => call.url.pathname === '/api/auth/local')).toBe(false)
  })

  it('[AU2] a wrong password shows the message, clears the password and focuses it', async () => {
    serve({ signIn: () => jsonResponse(401, { error: { message: 'no' } }) })
    renderGate()
    const user = await fillIn('sam@example.com', 'wrong')
    await user.keyboard('{Enter}')
    expect(await screen.findByText("That email and password don't match.")).toBeVisible()
    expect(screen.getByLabelText(/Password/)).toHaveValue('')
    expect(screen.getByLabelText(/Password/)).toHaveFocus()
    expect(screen.getByLabelText(/Email/)).toHaveValue('sam@example.com')
  })

  it.each([
    [429, 'Too many attempts. Wait a minute and try again.'],
    [503, "Couldn't reach the sign-in service. Check your connection and try again."],
  ])('[AU2] a %i shows "%s"', async (status, message) => {
    serve({ signIn: () => jsonResponse(status, {}) })
    renderGate()
    const user = await fillIn('sam@example.com', 'accountable')
    await user.keyboard('{Enter}')
    expect(await screen.findByText(message)).toBeVisible()
  })

  it('[AU2] [KB4] Enter submits once, and the button reads Signing in meanwhile', async () => {
    let answer: (value: unknown) => void = () => undefined
    const calls = serve({ signIn: () => new Promise((resolve) => (answer = resolve)) })
    renderGate()
    const user = await fillIn('sam@example.com', 'accountable')
    await user.keyboard('{Enter}')
    const button = await screen.findByRole('button', { name: 'Signing in' })
    expect(button).toBeDisabled()
    await user.keyboard('{Enter}')
    expect(calls.filter((call) => call.url.pathname === '/api/auth/local')).toHaveLength(1)
    answer({ access_token: 'tok', expires_at: LATER })
    expect(await screen.findByText('Signed in as Sam Patel')).toBeVisible()
  })
})

describe('when a session ends', () => {
  beforeEach(() =>
    window.localStorage.setItem(
      LOCAL_SESSION_KEY,
      JSON.stringify({ access_token: 'tok', expires_at: LATER }),
    ),
  )
  afterEach(() => {
    window.localStorage.clear()
    vi.unstubAllGlobals()
  })

  it('[AU3] a token the API refuses shows "Your session has ended" and forgets the token', async () => {
    serve({
      organizations: () =>
        jsonResponse(401, { error: { code: 'unauthorized', message: 'Sign in to continue.' } }),
    })
    renderGate()
    expect(await screen.findByText('Your session has ended. Sign in again.')).toBeVisible()
    expect(screen.queryByText(/Signed in as/)).not.toBeInTheDocument()
    await waitFor(() => expect(window.localStorage.getItem(LOCAL_SESSION_KEY)).toBeNull())
  })

  it('[AU4] Sign out shows "You\'ve signed out." and drops what the browser held', async () => {
    const calls = serve()
    renderGate()
    const user = userEvent.setup()
    await screen.findByText('Organizations loaded')
    await user.click(screen.getByRole('button', { name: 'Sign out' }))
    expect(await screen.findByText("You've signed out.")).toBeVisible()
    expect(window.localStorage.getItem(LOCAL_SESSION_KEY)).toBeNull()

    // Signing in again fetches the records afresh rather than showing the old ones.
    const before = calls.filter((call) => call.url.pathname === '/api/organizations').length
    await fillIn('sam@example.com', 'accountable')
    await user.keyboard('{Enter}')
    expect(await screen.findByText('Loading organizations')).toBeVisible()
    await screen.findByText('Organizations loaded')
    const after = calls.filter((call) => call.url.pathname === '/api/organizations').length
    expect(after).toBe(before + 1)
  })
})
