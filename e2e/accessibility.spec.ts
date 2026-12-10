import AxeBuilder from '@axe-core/playwright'
import type { APIRequestContext, Page } from '@playwright/test'
import { expect, test } from './fixtures'
import { cleanUp, makeContact, makeOrg, track, unique } from './support/records'

// SH3: the narrowest window the app supports. Everything here runs at that width.
test.use({ viewport: { width: 1100, height: 800 } })

test.afterEach(async ({ page, request }) => {
  await page.goto('about:blank')
  await cleanUp(request)
})

type Row = { id: number }
const firstId = async (request: APIRequestContext, path: string): Promise<number> => {
  const body = (await (await request.get(`/api/${path}`)).json()) as { items: Row[] }
  return body.items[0]!.id
}

/** Every screen, with a record page of each kind. */
async function screens(request: APIRequestContext): Promise<[string, string][]> {
  const [org, contact, deal] = await Promise.all([
    firstId(request, 'organizations'),
    firstId(request, 'contacts'),
    firstId(request, 'deals'),
  ])
  return [
    ['Dashboard', '/'],
    ['Pipeline', '/pipeline'],
    ['Deals', '/deals'],
    ['Contacts', '/contacts'],
    ['Organizations', '/organizations'],
    ['An organization', `/organizations/${org}`],
    ['A contact', `/contacts/${contact}`],
    ['A deal', `/deals/${deal}`],
  ]
}

/** Wait until the page has its data and the charts have stopped drawing. */
async function settle(page: Page) {
  await page.getByRole('heading', { level: 1 }).first().waitFor()
  await expect(page.locator('[aria-busy="true"], [aria-label^="Loading"]')).toHaveCount(0)
  await page.waitForTimeout(900)
}

test('[SH3] every screen fits in 1100px without sideways scrolling', async ({ page, request }) => {
  for (const [name, path] of await screens(request)) {
    await page.goto(path)
    await settle(page)
    const { scrollWidth, clientWidth } = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
    }))
    expect(scrollWidth, `${name} is wider than the window`).toBeLessThanOrEqual(clientWidth)
  }
})

async function violations(page: Page) {
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze()
  return results.violations
    .filter((v) => v.impact === 'serious' || v.impact === 'critical')
    .map((v) => `${v.id} (${v.impact}): ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`)
}

/** SH6: open the app in dark mode, the way choosing Dark in the user menu leaves it. */
async function useDarkMode(page: Page) {
  await page.addInitScript(() => {
    // about:blank, between tests, has no storage to write to.
    if (location.protocol.startsWith('http')) localStorage.setItem('accountable.theme', 'dark')
  })
}

/** Axe over every screen, with a record page of each kind. */
async function checkScreens(page: Page, request: APIRequestContext) {
  const found: Record<string, string[]> = {}
  for (const [name, path] of await screens(request)) {
    await page.goto(path)
    await settle(page)
    const problems = await violations(page)
    if (problems.length) found[name] = problems
  }
  expect(found).toEqual({})
}

/** Axe over the Add deal dialog, the search results, the user menu and both steps of Quick add. */
async function checkDialogs(page: Page) {
  const found: Record<string, string[]> = {}
  const check = async (name: string) => {
    await page.waitForTimeout(450) // the dialog finishes fading in; axe reads half-faded text as pale
    const problems = await violations(page)
    if (problems.length) found[name] = problems
  }
  await page.goto('/deals')
  await settle(page)
  await page.getByRole('button', { name: 'Add deal' }).first().click()
  await expect(page.getByRole('dialog', { name: 'Add deal' })).toBeVisible()
  await check('Add deal')
  await page.keyboard.press('Escape')

  await page.keyboard.press('/')
  await expect(page.getByRole('combobox', { name: 'Search' })).toBeFocused()
  await page.getByRole('combobox', { name: 'Search' }).fill('a')
  await expect(page.locator('#global-search-results')).toHaveAttribute('aria-busy', 'false')
  await check('Search')
  await page.keyboard.press('Escape')
  await page.keyboard.press('Escape')

  await page.getByRole('button', { name: /^Account menu/ }).click()
  await expect(page.getByRole('menu')).toBeVisible()
  await check('User menu')
  await page.keyboard.press('Escape')

  await page.keyboard.press('q')
  await expect(page.getByRole('dialog', { name: 'Quick add' })).toBeVisible()
  await expect(page.getByRole('option').first()).toBeVisible()
  await check('Quick add pick')
  await page.getByRole('option').first().click()
  await check('Quick add entry')
  expect(found).toEqual({})
}

test('[QB4] [QB5] axe finds no serious problems on any screen', async ({ page, request }) => {
  await checkScreens(page, request)
})

test('[QB4] [QB5] axe finds no serious problems in the dialogs, the search results or the menus', async ({
  page,
}) => {
  await checkDialogs(page)
})

test('[T11] [QB4] [QB5] [SH6] in dark mode, axe finds no serious problems on any screen', async ({
  page,
  request,
}) => {
  await useDarkMode(page)
  await checkScreens(page, request)
})

test('[T11] [QB4] [QB5] [SH6] in dark mode, axe finds no serious problems in the dialogs, the search results or the menus', async ({
  page,
}) => {
  await useDarkMode(page)
  await checkDialogs(page)
})

type Stop = { label: string; ring: boolean }

/** What can take focus on the page: visible, enabled, in the tab order. Radios count once per group. */
async function reachable(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const selector =
      'a[href], button, input:not([type=hidden]), select, textarea, summary, [tabindex]:not([tabindex="-1"])'
    const seen = new Set<string>()
    const labels: string[] = []
    for (const el of Array.from(document.querySelectorAll<HTMLElement>(selector))) {
      if ((el as HTMLButtonElement).disabled || el.getAttribute('tabindex') === '-1') continue
      const style = getComputedStyle(el)
      if (style.visibility === 'hidden' || style.display === 'none') continue
      if (!el.getClientRects().length || el.closest('[aria-hidden="true"], [inert]')) continue
      if (el.closest('.sr-only')) continue
      const label = (
        el.getAttribute('aria-label') ||
        el.textContent ||
        (el as HTMLInputElement).placeholder ||
        el.tagName
      )
        .trim()
        .replace(/\s+/g, ' ')
        .slice(0, 40)
      labels.push(label)
      seen.add(label)
    }
    return labels
  })
}

/** Press Tab through the whole page, noting what is focused and whether it shows a ring. */
async function tabThrough(page: Page, limit: number): Promise<Stop[]> {
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())
  const stops: Stop[] = []
  for (let n = 0; n < limit; n++) {
    await page.keyboard.press('Tab')
    const stop = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement
      if (!el || el === document.body) return null
      // A date field has several parts, so Tab can stay on the same element a few presses.
      const holder = window as unknown as { __lastTab?: Element }
      if (holder.__lastTab === el) return { again: false as const, same: true as const }
      holder.__lastTab = el
      // Each element is stamped the first time it is focused, so coming round again is noticed.
      if (el.dataset.tabstop) return { again: true as const }
      el.dataset.tabstop = '1'
      const style = getComputedStyle(el)
      const outline = style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) > 0
      const shadow = style.boxShadow !== 'none'
      const label = (
        el.getAttribute('aria-label') ||
        el.textContent ||
        (el as HTMLInputElement).placeholder ||
        el.tagName
      )
        .trim()
        .replace(/\s+/g, ' ')
        .slice(0, 40)
      return { again: false as const, label, ring: outline || shadow }
    })
    // Focus can leave the page for a moment (the browser's own controls); carry on round.
    if (!stop || ('same' in stop && stop.same)) continue
    if (stop.again) break
    stops.push({ label: stop.label, ring: stop.ring })
  }
  return stops
}

test('[KB5] Tab reaches everything on every screen, with a visible focus ring', async ({
  page,
  request,
}) => {
  test.setTimeout(120_000)
  const found: Record<string, string[]> = {}
  for (const [name, path] of await screens(request)) {
    await page.goto(path)
    await settle(page)
    const wanted = await reachable(page)
    const stops = await tabThrough(page, wanted.length + 80)
    const got = new Set(stops.map((s) => s.label))
    const problems = [
      ...wanted.filter((label) => !got.has(label)).map((label) => `not reached: ${label}`),
      ...stops.filter((s) => !s.ring).map((s) => `no focus ring: ${s.label}`),
    ]
    // Reading order is the page's own order: nothing jumps the queue with a positive tabindex.
    const jumpers = await page
      .locator('[tabindex]:not([tabindex="0"]):not([tabindex="-1"])')
      .count()
    if (jumpers) problems.push(`${jumpers} elements with a positive tabindex`)
    if (problems.length) found[name] = problems
  }
  expect(found).toEqual({})
})

test('[QB5] [KB4] a keyboard-only journey: add an organization, find it, log a call on a contact', async ({
  page,
  request,
}) => {
  const name = unique('Keys Org')
  const person = await makeContact(
    request,
    unique('Keys Person'),
    (await makeOrg(request, unique('Keys Home'))).id,
  )
  const note = unique('Rang them back')

  // Add an organization with Tab, Enter and typing.
  await page.goto('/organizations')
  await settle(page)
  const add = page.getByRole('button', { name: 'Add organization' }).first()
  for (let n = 0; n < 40 && !(await add.evaluate((el) => el === document.activeElement)); n++) {
    await page.keyboard.press('Tab')
  }
  await expect(add).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('dialog', { name: 'Add organization' })).toBeVisible()
  await page.keyboard.type(name)
  await page.keyboard.press('Enter') // KB4: Enter submits the form
  await expect(
    page.getByText('Organization added.').or(page.getByText(/added/i)).first(),
  ).toBeVisible()
  const created = (await (
    await request.get(`/api/organizations?q=${encodeURIComponent(name)}`)
  ).json()) as {
    items: Row[]
  }
  expect(created.items).toHaveLength(1)
  track('orgs', created.items[0]!.id)

  // Find a contact with search, open it, and log a call, all from the keyboard.
  await page.keyboard.press('/')
  await page.keyboard.type(person.name)
  await expect(page.locator('#global-search-results')).toHaveAttribute('aria-busy', 'false')
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(new RegExp(`/contacts/${person.id}$`))
  const box = page.getByRole('textbox', { name: 'Description' })
  await expect(box).toBeFocused()
  await page.keyboard.type(note)
  await page.keyboard.press('ControlOrMeta+Enter')
  await expect(page.locator('[data-entry]').filter({ hasText: note })).toBeVisible()
})
