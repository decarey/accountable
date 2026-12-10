import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { expect, TEAMMATES, test } from './fixtures'
import { signInThroughTheScreen } from './support/session'

// These tests start signed out and sign in through the screen itself (AU2, AU6).
test.use({ signedInAs: null })

const signInHeading = (page: Page) => page.getByRole('heading', { name: 'Sign in' })

async function firstDeal(page: Page): Promise<{ id: number; name: string }> {
  const session = await page.request.post('/api/auth/local', {
    data: { email: TEAMMATES.sam, password: 'accountable' },
  })
  const { access_token: token } = (await session.json()) as { access_token: string }
  const deals = await page.request.get('/api/deals', {
    headers: { Authorization: `Bearer ${token}` },
  })
  return ((await deals.json()) as { items: { id: number; name: string }[] }).items[0]!
}

test('[AU1] [SH4] signed out, a record page shows the sign-in screen and nothing else', async ({
  page,
}) => {
  const deal = await firstDeal(page)
  await page.goto(`/deals/${deal.id}`)
  await expect(signInHeading(page)).toBeVisible()
  await expect(page).toHaveURL(`/deals/${deal.id}`)
  await expect(page.getByRole('complementary', { name: 'Main' })).toHaveCount(0)
  await expect(page.getByText(deal.name)).toHaveCount(0)
  // No shortcuts while signed out (KB6): Q would open Quick add.
  await page.locator('body').press('q')
  await expect(page.getByRole('dialog')).toHaveCount(0)
})

test('[AU1] [AU2] [AU6] signing in as Sam opens the page that was asked for', async ({ page }) => {
  const deal = await firstDeal(page)
  await page.goto(`/deals/${deal.id}`)
  await signInThroughTheScreen(page, TEAMMATES.sam)
  await expect(page.getByRole('heading', { level: 1, name: deal.name })).toBeVisible()
  await expect(page).toHaveURL(`/deals/${deal.id}`)
})

test.describe('refused on purpose', () => {
  // Chrome notes each 401 these tests cause in the console.
  test.use({ expectedConsole: [/status of 401/] })

  test('[AU2] a wrong password shows the message and clears the password', async ({ page }) => {
    await page.goto('/')
    await signInThroughTheScreen(page, TEAMMATES.sam, 'not-it')
    await expect(page.getByText("That email and password don't match.")).toBeVisible()
    await expect(page.getByLabel('Password')).toHaveValue('')
    await expect(page.getByLabel('Password')).toBeFocused()
  })

  test('[AU3] a session lasts across a reload and in a new tab', async ({ page, context }) => {
    await page.goto('/pipeline')
    await signInThroughTheScreen(page, TEAMMATES.jo)
    await expect(page.getByRole('heading', { level: 1, name: 'Pipeline' })).toBeVisible()
    await page.reload()
    await expect(page.getByRole('heading', { level: 1, name: 'Pipeline' })).toBeVisible()
    const second = await context.newPage()
    await second.goto('/contacts')
    await expect(second.getByRole('heading', { level: 1, name: 'Contacts' })).toBeVisible()
  })

  test('[AU3] a token the API refuses ends the session with a note', async ({ page }) => {
    await page.goto('/')
    await signInThroughTheScreen(page, TEAMMATES.sam)
    await expect(page.getByRole('heading', { level: 1, name: 'Dashboard' })).toBeVisible()
    // Every panel has loaded, so no request is still to come from this screen.
    await expect(page.locator('[aria-busy="true"], [aria-label^="Loading"]')).toHaveCount(0)
    // As if the server had been restarted: the stored token is no longer one it signed.
    await page.evaluate(() => {
      const key = 'accountable.session'
      const session = JSON.parse(window.localStorage.getItem(key)!) as { access_token: string }
      window.localStorage.setItem(key, JSON.stringify({ ...session, access_token: 'x.y.z' }))
    })
    // Move within the app, so the first request the broken token makes is on this same page.
    await page.getByRole('link', { name: 'Organizations' }).click()
    await expect(page.getByText('Your session has ended. Sign in again.')).toBeVisible()
    await expect(signInHeading(page)).toBeVisible()
  })
})

for (const mode of ['light', 'dark'] as const) {
  test(`[QB4] [QB5] [SH6] the sign-in screen has no serious accessibility problems in ${mode} mode`, async ({
    page,
  }) => {
    await page.addInitScript(
      (theme) => window.localStorage.setItem('accountable.theme', theme),
      mode,
    )
    await page.goto('/')
    await expect(signInHeading(page)).toBeVisible()
    if (mode === 'dark') await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze()
    const serious = results.violations.filter(
      (v) => v.impact === 'serious' || v.impact === 'critical',
    )
    expect(serious.map((v) => v.id)).toEqual([])
    // QB5: the keyboard reaches the fields and the button in order.
    await page.keyboard.press('Tab')
    await expect(page.getByLabel('Email')).toBeFocused()
    await page.keyboard.press('Tab')
    await expect(page.getByLabel('Password')).toBeFocused()
    await page.keyboard.press('Tab')
    await expect(page.getByRole('button', { name: 'Sign in' })).toBeFocused()
  })

  test(`[AU2] [QB4] the Signing in button keeps the colours of Sign in in ${mode} mode`, async ({
    page,
  }) => {
    await page.addInitScript(
      (theme) => window.localStorage.setItem('accountable.theme', theme),
      mode,
    )
    await page.route('/api/auth/local', () => undefined) // the sign-in stays under way
    await page.goto('/')
    const button = page.getByRole('button', { name: 'Sign in' })
    await expect(button).toBeVisible()
    const colours = () =>
      page.locator('button[type="submit"]').evaluate((element) => {
        const style = getComputedStyle(element)
        return [style.color, style.backgroundColor, style.opacity]
      })
    const before = await colours()
    await page.getByLabel('Email').fill(TEAMMATES.sam)
    await page.getByLabel('Password').fill('accountable')
    await button.click()
    await expect(page.getByRole('button', { name: 'Signing in' })).toBeVisible()
    await page.mouse.move(0, 0) // away from the button, so its hover colour doesn't count
    await expect.poll(colours).toEqual(before)
  })
}
