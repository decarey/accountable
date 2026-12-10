import type { APIRequestContext, Page } from '@playwright/test'
import { expect, test } from './fixtures'

const LIGHT_PAGE = 'rgb(240, 244, 245)'
const DARK_PAGE = 'rgb(4, 35, 46)'
const DARK_PANEL = 'rgb(0, 0, 0)'

const html = (page: Page) => page.locator('html')
const menuButton = (page: Page) => page.getByRole('button', { name: /^Account menu/ })

/** SH8: choose a theme in the user menu, which stays open, then close it. */
async function chooseTheme(page: Page, label: 'Light' | 'Dark' | 'System') {
  await menuButton(page).click()
  await page.getByRole('menuitemradio', { name: label }).click()
  await expect(page.getByRole('menuitemradio', { name: label })).toHaveAttribute(
    'aria-checked',
    'true',
  )
  await page.keyboard.press('Escape')
  await expect(page.getByRole('menu')).toHaveCount(0)
}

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

test('[SH6] [SH8] choosing Dark in the menu switches at once, and a reload stays dark with no light flash', async ({
  page,
}) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Dashboard', level: 1 })).toBeVisible()

  // System is the default, and this browser's device is light.
  await expect(html(page)).not.toHaveAttribute('data-theme')
  await expect(html(page)).toHaveCSS('background-color', LIGHT_PAGE)
  expect(await themeAtFirstPaint(page)).toBe('light')

  await menuButton(page).click()
  await expect(page.getByRole('menuitemradio', { name: 'System' })).toHaveAttribute(
    'aria-checked',
    'true',
  )
  await page.getByRole('menuitemradio', { name: 'Dark' }).click()
  // It applies at once and leaves the menu open.
  await expect(html(page)).toHaveAttribute('data-theme', 'dark')
  await expect(html(page)).toHaveCSS('background-color', DARK_PAGE)
  await expect(page.getByRole('menu')).toBeVisible()
  await expect(page.getByRole('menu')).toHaveCSS('background-color', DARK_PANEL)
  await page.keyboard.press('Escape')
  // The whole page follows, panels included, with no reload.
  await expect(page.getByRole('heading', { name: 'Dashboard', level: 1 })).toBeVisible()
  await expect(page.getByRole('complementary', { name: 'Main' })).toHaveCSS(
    'background-color',
    DARK_PANEL,
  )

  await page.reload()
  expect(await themeAtFirstPaint(page)).toBe('dark')
  await expect(html(page)).toHaveCSS('background-color', DARK_PAGE)

  // And back: Light is remembered just the same.
  await chooseTheme(page, 'Light')
  await expect(html(page)).toHaveCSS('background-color', LIGHT_PAGE)
  await page.reload()
  expect(await themeAtFirstPaint(page)).toBe('light')
})

test('[KB7] [KB6] D switches the mode, except while typing or with a dialog or menu open', async ({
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

  // In the search box in the top bar, D is a letter too.
  await page.keyboard.press('/')
  const box = page.getByRole('combobox', { name: 'Search' })
  await expect(box).toBeFocused()
  await page.keyboard.press('d')
  await expect(box).toHaveValue('d')
  await expect(html(page)).toHaveAttribute('data-theme', 'dark')
  await box.fill('')
  await page.keyboard.press('Escape')
  await page.keyboard.press('Escape')
  await expect(box).not.toBeFocused()

  // With the user menu open, D does nothing.
  await menuButton(page).click()
  await expect(page.getByRole('menu')).toBeVisible()
  await page.keyboard.press('d')
  await expect(html(page)).toHaveAttribute('data-theme', 'dark')
  await page.keyboard.press('Escape')
  await expect(page.getByRole('menu')).toHaveCount(0)

  await page.keyboard.press('d')
  await expect(html(page)).not.toHaveAttribute('data-theme')
})

test('[SH6] dark mode holds across every section, the top bar, a record page and a dialog', async ({
  page,
  request,
}) => {
  await page.goto('/')
  await chooseTheme(page, 'Dark')
  await expect(html(page)).toHaveAttribute('data-theme', 'dark')

  // The top bar is on the page colour; the search box and its results are dark panels.
  await expect(page.getByTestId('top-bar')).toHaveCSS('background-color', DARK_PAGE)
  await page.keyboard.press('/')
  await expect(page.getByRole('combobox', { name: 'Search' })).toHaveCSS(
    'background-color',
    DARK_PANEL,
  )
  await expect(page.getByRole('listbox', { name: 'Search results' })).toBeVisible()
  await expect(page.locator('#global-search-results').locator('..')).toHaveCSS(
    'background-color',
    DARK_PANEL,
  )
  await page.keyboard.press('Escape')
  await page.keyboard.press('Escape')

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
