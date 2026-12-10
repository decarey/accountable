import type { Page } from '@playwright/test'
import { expect, test } from './fixtures'

const DARK_PAGE = 'rgb(4, 35, 46)'

const html = (page: Page) => page.locator('html')
const menuButton = (page: Page) =>
  page.getByRole('button', { name: 'Account menu, signed in as Sam Patel, SP' })

test('[SH7] [SH8] the badge on the right of the top bar shows SP, and opens to the name and email', async ({
  page,
}) => {
  await page.goto('/')
  await expect(menuButton(page)).toHaveText('SP')
  await expect(menuButton(page)).toHaveCSS('background-color', 'rgb(6, 214, 160)')
  await expect(menuButton(page)).toHaveCSS('color', 'rgb(7, 59, 76)')
  // Right of the search box, in the bar above the page title.
  const badge = (await menuButton(page).boundingBox())!
  const search = (await page.getByRole('combobox', { name: 'Search' }).boundingBox())!
  const title = (await page.getByRole('heading', { level: 1 }).boundingBox())!
  expect(badge.x).toBeGreaterThan(search.x + search.width)
  expect(badge.y).toBeLessThan(title.y)

  await menuButton(page).click()
  const menu = page.getByRole('menu')
  await expect(menu).toContainText('Sam Patel')
  await expect(menu).toContainText('sam@example.com')
  await expect(menu.getByRole('menuitemradio')).toHaveText(['Light', 'Dark', 'System'])
  await expect(menu.getByRole('menuitem', { name: 'Sign out' })).toBeVisible()
  // Esc closes it and puts the focus back on the badge.
  await page.keyboard.press('Escape')
  await expect(menu).toBeHidden()
  await expect(menuButton(page)).toBeFocused()
})

test('[SH6] System follows the device, both ways, while the app is open', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await expect(html(page)).not.toHaveAttribute('data-theme')
  await page.emulateMedia({ colorScheme: 'dark' })
  await expect(html(page)).toHaveAttribute('data-theme', 'dark')
  await expect(html(page)).toHaveCSS('background-color', DARK_PAGE)
  await page.emulateMedia({ colorScheme: 'light' })
  await expect(html(page)).not.toHaveAttribute('data-theme')

  // A device already dark opens dark, before the app has run.
  await page.emulateMedia({ colorScheme: 'dark' })
  await page.reload()
  await expect(html(page)).toHaveAttribute('data-theme', 'dark')

  // Choosing Light stops following it.
  await menuButton(page).click()
  await page.getByRole('menuitemradio', { name: 'Light' }).click()
  await expect(html(page)).not.toHaveAttribute('data-theme')
})

test('[AU4] [SH8] Sign out shows the sign-in screen with a note, and Back shows no record', async ({
  page,
  request,
}) => {
  const deals = (await (await request.get('/api/deals')).json()) as {
    items: { id: number; name: string }[]
  }
  const deal = deals.items[0]!
  await page.goto('/')
  await page.goto(`/deals/${deal.id}`)
  await expect(page.getByRole('heading', { level: 1, name: deal.name })).toBeVisible()

  await menuButton(page).click()
  await page.getByRole('menuitem', { name: 'Sign out' }).click()
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible()
  await expect(page.getByText("You've signed out.")).toBeVisible()

  await page.goBack()
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible()
  await expect(page.getByText(deal.name)).toHaveCount(0)
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible()
})

test('[SH6] [AU4] the sign-in screen keeps the chosen theme after signing out', async ({
  page,
}) => {
  await page.goto('/')
  await menuButton(page).click()
  await page.getByRole('menuitemradio', { name: 'Dark' }).click()
  await page.getByRole('menuitem', { name: 'Sign out' }).click()
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible()
  await expect(html(page)).toHaveCSS('background-color', DARK_PAGE)
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible()
  await expect(html(page)).toHaveAttribute('data-theme', 'dark')
})
