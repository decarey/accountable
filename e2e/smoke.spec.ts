import { expect, test } from './fixtures'

const sections = [
  { name: 'Dashboard', path: '/', title: 'Dashboard' },
  { name: 'Pipeline', path: '/pipeline', title: 'Pipeline' },
  { name: 'Deals', path: '/deals', title: 'Deals' },
  { name: 'Contacts', path: '/contacts', title: 'Contacts' },
  { name: 'Organizations', path: '/organizations', title: 'Organizations' },
]

test('[A1] the backend answers through the frontend proxy', async ({ request }) => {
  const response = await request.get('/api/health')
  expect(response.ok()).toBe(true)
  expect(await response.json()).toEqual({ status: 'ok' })
})

test('[SH1] [SH7] the shell shows the wordmark, five sections, Quick add, and search in the top bar', async ({
  page,
}) => {
  await page.goto('/')
  const sidebar = page.getByRole('complementary', { name: 'Main' })
  await expect(sidebar.getByText('Accountable')).toBeVisible()
  await expect(sidebar.getByRole('link')).toHaveText(sections.map((s) => s.name))
  await expect(sidebar.getByRole('button', { name: /quick add/i })).toContainText('Q')
  await expect(sidebar.getByRole('button', { name: /search/i })).toHaveCount(0)
  // SH7: the search box is on the left of the top bar, above the page title, up to 480px wide.
  const box = page.getByRole('combobox', { name: 'Search' })
  await expect(box).toHaveAttribute('placeholder', 'Search organizations, contacts and deals')
  const field = (await box.locator('xpath=../..').boundingBox())!
  const title = (await page.getByRole('heading', { level: 1 }).boundingBox())!
  expect(field.y).toBeLessThan(title.y)
  expect(field.width).toBeLessThanOrEqual(480)
  // The current section is marked with Sea Green.
  await expect(sidebar.getByRole('link', { name: 'Dashboard' })).toHaveCSS(
    'background-color',
    'rgb(6, 214, 160)',
  )
})

test('[SH2] the page uses the brand surfaces and fonts', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('html')).toHaveCSS('background-color', 'rgb(240, 244, 245)')
  const title = page.getByRole('heading', { level: 1 })
  await expect(title).toHaveCSS('font-family', /Instrument Serif/)
  await expect(page.locator('body')).toHaveCSS('font-family', /Instrument Sans/)
  // The fonts are bundled and load from this computer: each family resolves to a real face.
  const faces = await page.evaluate(async () => {
    const families = ['Instrument Sans', 'Instrument Serif', 'JetBrains Mono']
    const loaded = await Promise.all(
      families.map((family) => document.fonts.load(`16px "${family}"`)),
    )
    return loaded.map((list) => list.length)
  })
  expect(faces.every((count) => count > 0)).toBe(true)
})

test('[SH4] each section opens from the sidebar', async ({ page }) => {
  await page.goto('/')
  for (const section of sections) {
    await page
      .getByRole('complementary', { name: 'Main' })
      .getByRole('link', { name: section.name })
      .click()
    await expect(page).toHaveURL(section.path)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(section.title)
    await expect(
      page.getByRole('complementary', { name: 'Main' }).getByRole('link', { name: section.name }),
    ).toHaveAttribute('aria-current', 'page')
  }
})

test('[SH4] an unknown route shows a friendly page and a way home', async ({ page }) => {
  await page.goto('/no/such/page')
  await expect(page.getByText("We can't find that page.")).toBeVisible()
  await page.getByRole('link', { name: 'Go to the dashboard' }).click()
  await expect(page).toHaveURL('/')
})

test('[QB3] no console errors, warnings or outside requests on any screen', async ({ page }) => {
  // The fixture fails the test on any problem; this visits every route, including record pages.
  for (const path of [
    '/',
    '/pipeline',
    '/deals',
    '/deals/1',
    '/contacts',
    '/contacts/1',
    '/organizations',
    '/organizations/1',
    '/no/such/page',
  ]) {
    await page.goto(path)
    await expect(
      page.getByRole('heading', { level: 1 }).or(page.getByText("We can't find that page.")),
    ).toBeVisible()
  }
})
