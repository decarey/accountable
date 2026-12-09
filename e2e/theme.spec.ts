import type { APIRequestContext, Page } from '@playwright/test'
import { expect, test } from './fixtures'

const LIGHT_PAGE = 'rgb(240, 244, 245)'
const DARK_PAGE = 'rgb(4, 35, 46)'
const DARK_PANEL = 'rgb(0, 0, 0)'

const html = (page: Page) => page.locator('html')
const toggle = (page: Page) =>
  page.getByRole('complementary', { name: 'Main' }).getByRole('button', { name: /dark mode/i })

/** Each test starts in a new browser context, so with nothing remembered. */
test.beforeEach(async ({ page }) => {
  // SH6: note the mode the page has before any of the app's own scripts can change it, at the
  // moment the parser reaches <body>. A light value here on a dark reload would be a flash.
  await page.addInitScript(() => {
    const record = () => {
      if (!document.body) return false
      ;(window as unknown as { themeAtFirstPaint: string }).themeAtFirstPaint =
        document.documentElement.dataset.theme ?? 'light'
      return true
    }
    if (!record()) {
      const watcher = new MutationObserver(() => {
        if (record()) watcher.disconnect()
      })
      watcher.observe(document, { childList: true, subtree: true })
    }
  })
})

const themeAtFirstPaint = (page: Page) =>
  page.evaluate(() => (window as unknown as { themeAtFirstPaint?: string }).themeAtFirstPaint)

async function firstDealId(request: APIRequestContext): Promise<number> {
  const body = (await (await request.get('/api/deals')).json()) as { items: { id: number }[] }
  return body.items[0]!.id
}

test('[SH5] [SH6] the toggle switches to dark, and a reload stays dark with no light flash', async ({
  page,
}) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Dashboard', level: 1 })).toBeVisible()

  // Light is the default in a browser that has never chosen.
  await expect(toggle(page)).toHaveAttribute('aria-pressed', 'false')
  await expect(html(page)).not.toHaveAttribute('data-theme')
  await expect(html(page)).toHaveCSS('background-color', LIGHT_PAGE)
  expect(await themeAtFirstPaint(page)).toBe('light')

  await toggle(page).click()
  await expect(toggle(page)).toHaveAttribute('aria-pressed', 'true')
  await expect(html(page)).toHaveAttribute('data-theme', 'dark')
  await expect(html(page)).toHaveCSS('background-color', DARK_PAGE)
  // The whole page follows, panels included, with no reload.
  await expect(page.getByRole('heading', { name: 'Dashboard', level: 1 })).toBeVisible()
  await expect(page.getByRole('complementary', { name: 'Main' })).toHaveCSS(
    'background-color',
    DARK_PANEL,
  )

  await page.reload()
  expect(await themeAtFirstPaint(page)).toBe('dark')
  await expect(html(page)).toHaveCSS('background-color', DARK_PAGE)
  await expect(toggle(page)).toHaveAttribute('aria-pressed', 'true')

  // And back: light is remembered just the same.
  await toggle(page).click()
  await expect(html(page)).toHaveCSS('background-color', LIGHT_PAGE)
  await page.reload()
  expect(await themeAtFirstPaint(page)).toBe('light')
  await expect(toggle(page)).toHaveAttribute('aria-pressed', 'false')
})

test('[KB7] [KB6] D switches the mode, except while typing or with a dialog open', async ({
  page,
}) => {
  await page.goto('/deals')
  await expect(page.getByRole('heading', { name: 'Deals', level: 1 })).toBeVisible()

  await page.keyboard.press('d')
  await expect(html(page)).toHaveAttribute('data-theme', 'dark')

  // Typed in the table's search box, D is a letter.
  const search = page.getByRole('searchbox').first()
  await search.click()
  await search.press('d')
  await expect(search).toHaveValue('d')
  await expect(html(page)).toHaveAttribute('data-theme', 'dark')
  await search.press('Escape')
  await search.blur()

  // With the search palette open, D does nothing to the mode.
  await page.keyboard.press('/')
  await expect(page.getByRole('dialog', { name: 'Search' })).toBeVisible()
  await page.keyboard.press('d')
  await expect(html(page)).toHaveAttribute('data-theme', 'dark')
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog', { name: 'Search' })).toBeHidden()

  await page.keyboard.press('d')
  await expect(html(page)).not.toHaveAttribute('data-theme')
})

test('[SH6] dark mode holds across every section, a record page and a dialog', async ({
  page,
  request,
}) => {
  await page.goto('/')
  await toggle(page).click()
  await expect(html(page)).toHaveAttribute('data-theme', 'dark')

  const sidebar = page.getByRole('complementary', { name: 'Main' })
  for (const section of ['Pipeline', 'Deals', 'Contacts', 'Organizations', 'Dashboard']) {
    await sidebar.getByRole('link', { name: section }).click()
    await expect(page.getByRole('heading', { name: section, level: 1 })).toBeVisible()
    await expect(html(page)).toHaveCSS('background-color', DARK_PAGE)
  }

  await page.goto(`/deals/${await firstDealId(request)}`)
  await expect(html(page)).toHaveCSS('background-color', DARK_PAGE)

  // A deal page starts with the focus in its log form, so open Quick add from the sidebar.
  await sidebar.getByRole('button', { name: /quick add/i }).click()
  const dialog = page.getByRole('dialog', { name: 'Quick add' })
  await expect(dialog).toBeVisible()
  await expect(dialog).toHaveCSS('background-color', DARK_PANEL)
})
