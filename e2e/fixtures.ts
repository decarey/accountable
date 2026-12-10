import { expect, test as base } from '@playwright/test'

/** The made-up teammates (AU6). Every one signs in with the password `accountable`. */
export const TEAMMATES = {
  sam: 'sam@example.com',
  jo: 'jo@example.com',
  alex: 'alex@example.com',
} as const
export const LOCAL_PASSWORD = 'accountable'
const SESSION_KEY = 'accountable.session'

type Session = { access_token: string; expires_at: string }

type Fixtures = {
  cleanBrowser: void
  expectedConsole: RegExp[]
  /** Who the test is signed in as before it starts; null starts signed out (auth.spec.ts). */
  signedInAs: string | null
  session: Session | null
}

/**
 * Every spec imports `test` from here. It fails the test on any console error or warning,
 * any uncaught page error, and any request that leaves this computer (QB3, and "no internet needed").
 * It also signs the test in as Sam, through local sign-in (A21), before the page opens, so every
 * spec starts in the app. `request`, for setting up records through the API, carries the same
 * session.
 */
export const test = base.extend<Fixtures>({
  signedInAs: [TEAMMATES.sam, { option: true }],
  session: [
    async ({ playwright, baseURL, signedInAs, page }, use) => {
      if (!signedInAs) {
        await use(null)
        return
      }
      const api = await playwright.request.newContext({ baseURL })
      const response = await api.post('/api/auth/local', {
        data: { email: signedInAs, password: LOCAL_PASSWORD },
      })
      expect(response.ok(), `signing in as ${signedInAs}`).toBe(true)
      const session = (await response.json()) as Session
      await api.dispose()
      await page.addInitScript(
        ([key, value]) => {
          if (window.location.origin === 'null') return // about:blank has no storage
          // Only on a fresh page: a test that signs out must stay signed out after a reload.
          if (window.sessionStorage.getItem('e2e.seeded')) return
          window.sessionStorage.setItem('e2e.seeded', '1')
          window.localStorage.setItem(key, value)
        },
        [SESSION_KEY, JSON.stringify(session)] as const,
      )
      await use(session)
    },
    { auto: true },
  ],
  request: async ({ playwright, baseURL, session }, use) => {
    const api = await playwright.request.newContext({
      baseURL,
      extraHTTPHeaders: session ? { Authorization: `Bearer ${session.access_token}` } : {},
    })
    await use(api)
    await api.dispose()
  },
  // Console messages a test causes on purpose, such as the browser's note about a 500 it was sent.
  expectedConsole: [[], { option: true }],
  cleanBrowser: [
    async ({ page, expectedConsole }, use) => {
      const problems: string[] = []
      page.on('console', (message) => {
        const expected = expectedConsole.some((pattern) => pattern.test(message.text()))
        if ((message.type() === 'error' || message.type() === 'warning') && !expected) {
          problems.push(`console ${message.type()}: ${message.text()}`)
        }
      })
      page.on('pageerror', (error) => problems.push(`page error: ${error.message}`))
      page.on('request', (request) => {
        const url = new URL(request.url())
        const web = url.protocol === 'http:' || url.protocol === 'https:'
        if (web && url.hostname !== '127.0.0.1' && url.hostname !== 'localhost') {
          problems.push(`request left this computer: ${request.url()}`)
        }
      })
      await use()
      expect(problems, 'the browser console and network should be clean').toEqual([])
    },
    { auto: true },
  ],
})

export { expect }
