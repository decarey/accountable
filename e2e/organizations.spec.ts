import type { APIRequestContext } from '@playwright/test'
import { fileURLToPath } from 'node:url'
import { expect, test } from './fixtures'

type Org = { id: number; name: string; contact_count: number }

/** Screenshots for looking at by hand; test-results is not committed. */
const screen = (name: string) =>
  fileURLToPath(new URL(`../test-results/screens/${name}`, import.meta.url))

let created: number[] = []

/** Records made by a test are archived afterwards, so the sample data other specs count stays as it was. */
test.afterEach(async ({ request }) => {
  for (const id of created) await request.delete(`/api/organizations/${id}`)
  created = []
})

async function makeOrg(
  request: APIRequestContext,
  name: string,
  extra: Record<string, string> = {},
): Promise<Org> {
  const response = await request.post('/api/organizations', { data: { name, ...extra } })
  expect(response.status()).toBe(201)
  const org = (await response.json()) as Org
  created.push(org.id)
  return org
}

function unique(label: string): string {
  return `${label} ${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`
}

test('[A3] [T5] [R8] [F-GEN1] [KB4] adding an organization: dialog, toast, highlighted row, survives a reload', async ({
  page,
  request,
}) => {
  const name = unique('Fernhill')
  await page.goto('/organizations')
  await page.getByRole('button', { name: 'Add organization' }).click()
  const dialog = page.getByRole('dialog', { name: 'Add organization' })
  await expect(dialog).toBeVisible()
  await expect(dialog.getByLabel(/^Name/)).toBeFocused()

  await dialog.getByLabel(/^Website/).fill('fernhill.example')
  await dialog.getByLabel(/^Industry/).fill('Agriculture')
  await dialog.getByLabel(/^Name/).fill(name)
  await dialog.getByLabel(/^Name/).press('Enter')

  await expect(page.getByText(`Added ${name}.`, { exact: true })).toBeVisible()
  await expect(dialog).toBeHidden()

  // Find it, and see the highlight while it fades.
  await page.getByRole('searchbox').fill(name)
  const row = page.getByRole('row', { name })
  await expect(row).toBeVisible()
  await expect(row).toContainText('Agriculture')
  await expect(row).toContainText('fernhill.example')

  await page.reload()
  await expect(page.getByRole('row', { name })).toBeVisible()
  const list = await (await request.get('/api/organizations', { params: { q: name } })).json()
  created.push(list.items[0].id)
  expect(list.items[0].website).toBe('https://fernhill.example')
  await page.screenshot({ path: screen('organizations-added.png') })
})

test('[T5] the new row is highlighted after saving', async ({ page, request }) => {
  const name = unique('Highlight')
  await page.goto(`/organizations?q=${encodeURIComponent(name)}`)
  await page.getByRole('button', { name: 'Add organization' }).click()
  await page.getByLabel(/^Name/).fill(name)
  await page.getByRole('button', { name: 'Add organization', exact: true }).last().click()
  const row = page.getByRole('row', { name })
  await expect(row).toBeVisible()
  await expect(row).toHaveClass(/animate-row-highlight/)
  const list = await (await request.get('/api/organizations', { params: { q: name } })).json()
  created.push(list.items[0].id)
})

test('[F-ORG1] [F-GEN1] [F-ORG2] validation messages sit beside the fields and the first bad one takes focus', async ({
  page,
}) => {
  await page.goto('/organizations')
  await page.getByRole('button', { name: 'Add organization' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel(/^Website/).fill('not a web address')
  await dialog.getByLabel(/^Industry/).click() // leaves Website: message on blur
  await expect(dialog.getByText('Enter a web address like example.com.')).toBeVisible()
  await dialog.getByRole('button', { name: 'Add organization' }).click()
  await expect(dialog.getByText('Add a name for this organization.')).toBeVisible()
  await expect(dialog.getByLabel(/^Name/)).toBeFocused()
  await expect(dialog.getByLabel(/^Name/)).toHaveAttribute('aria-invalid', 'true')
})

test.describe('a duplicate the browser logs', () => {
  test.use({ expectedConsole: [/Failed to load resource.*409/] })
  test('[F-GEN2] [F-ORG1] a duplicate name is refused and links to the existing organization', async ({
    page,
    request,
  }) => {
    const name = unique('Duplicate')
    const existing = await makeOrg(request, name)
    await page.goto('/organizations')
    await page.getByRole('button', { name: 'Add organization' }).click()
    const dialog = page.getByRole('dialog')
    await dialog.getByLabel(/^Name/).fill(`  ${name.toUpperCase()}  `)
    await dialog.getByLabel(/^Name/).press('Enter')
    await expect(dialog.getByText(/already exists/)).toBeVisible()
    await expect(dialog).toBeVisible()
    await dialog.getByRole('link', { name }).click()
    await expect(page).toHaveURL(`/organizations/${existing.id}`)
    await expect(page.getByRole('heading', { level: 1, name })).toBeVisible()
  })
})

test('[F-ORG3] industry suggestions come from the organizations that exist', async ({
  page,
  request,
}) => {
  const industry = unique('Suggest')
  await makeOrg(request, unique('Has industry'), { industry })
  await page.goto('/organizations')
  await page.getByRole('button', { name: 'Add organization' }).click()
  await expect(page.locator(`datalist option[value="${industry}"]`)).toHaveCount(1)
})

test('[T1] search filters as you type, shows in the URL, and survives a refresh', async ({
  page,
  request,
}) => {
  const needle = unique('Needle')
  await makeOrg(request, `${needle} Foods`)
  await makeOrg(request, `${needle} Freight`)
  await page.goto('/organizations')
  await page.getByRole('searchbox').fill(needle.toLowerCase())
  await expect(page).toHaveURL(/q=needle/)
  await expect(page.getByRole('row')).toHaveCount(3) // header and two matches
  await expect(page.getByText('1 to 2 of 2')).toBeVisible()
  await page.reload()
  await expect(page.getByRole('searchbox')).toHaveValue(needle.toLowerCase())
  await expect(page.getByRole('row')).toHaveCount(3)
})

test('[T7] a search with no matches says so and Clear search brings the list back', async ({
  page,
}) => {
  await page.goto('/organizations?q=zzzz-no-such-thing')
  await expect(page.getByText("Nothing matches 'zzzz-no-such-thing'.")).toBeVisible()
  await page.getByRole('button', { name: 'Clear search' }).click()
  await expect(page).toHaveURL('/organizations')
  await expect(page.getByRole('searchbox')).toHaveValue('')
  await expect(page.getByRole('row').nth(1)).toBeVisible()
})

test('[T2] clicking a heading sorts, again reverses, a third time returns to the default', async ({
  page,
}) => {
  await page.goto('/organizations')
  const names = async () => page.locator('tbody tr[data-row] td:first-child').allInnerTexts()
  await expect(page.getByRole('row').nth(1)).toBeVisible()
  const initial = await names()
  const heading = page.getByRole('columnheader', { name: /Contacts/ })

  await heading.getByRole('button').click()
  await expect(page).toHaveURL(/sort=contacts&order=asc/)
  await expect(heading).toHaveAttribute('aria-sort', 'ascending')
  await heading.getByRole('button').click()
  await expect(page).toHaveURL(/sort=contacts&order=desc/)
  await expect(heading).toHaveAttribute('aria-sort', 'descending')
  await expect
    .poll(async () => {
      const texts = await page.locator('tbody tr[data-row] td:nth-child(4)').allInnerTexts()
      const counts = texts.map(Number)
      return JSON.stringify(counts) === JSON.stringify([...counts].sort((a, b) => b - a))
    })
    .toBe(true)

  await heading.getByRole('button').click()
  await expect(page).toHaveURL(/\/organizations$/)
  await expect(heading).not.toHaveAttribute('aria-sort')
  await expect.poll(names).toEqual(initial)
})

test('[T3] pages hold 25 rows, with the range, and the page lives in the URL', async ({
  page,
  request,
}) => {
  const total = ((await (await request.get('/api/organizations')).json()) as { total: number })
    .total
  // Make sure there is a second page without disturbing the sample data (cleaned up afterwards).
  const extra = Math.max(0, 26 - total)
  for (let n = 0; n < extra; n++) await makeOrg(request, unique(`Paging ${n}`))
  const all = total + extra

  await page.goto('/organizations')
  await expect(page.getByText(`1 to 25 of ${all}`)).toBeVisible()
  await expect(page.locator('tbody tr[data-row]')).toHaveCount(25)
  await expect(page.getByRole('button', { name: 'Previous page' })).toBeDisabled()

  await page.getByRole('button', { name: 'Next page' }).click()
  await expect(page).toHaveURL(/page=2/)
  await expect(page.getByText(`26 to ${all} of ${all}`)).toBeVisible()
  await expect(page.locator('tbody tr[data-row]')).toHaveCount(all - 25)
  await page.reload()
  await expect(page.getByText(`26 to ${all} of ${all}`)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Next page' })).toBeDisabled()
  await page.getByRole('button', { name: 'First page' }).click()
  await expect(page).toHaveURL(/\/organizations$/)
})

test('[T4] clicking a row opens the page; Edit and Delete do not', async ({ page, request }) => {
  const name = unique('Rowclick')
  const org = await makeOrg(request, name)
  await page.goto(`/organizations?q=${encodeURIComponent(name)}`)
  const row = page.getByRole('row', { name })
  await row.getByRole('button', { name: `Edit organization ${name}` }).click()
  await expect(page.getByRole('dialog', { name: 'Edit organization' })).toBeVisible()
  await expect(page).toHaveURL(/\/organizations\?/)
  await page.keyboard.press('Escape') // [KB3]
  await expect(page.getByRole('dialog')).toBeHidden()

  await row.getByRole('button', { name: `Delete organization ${name}` }).click()
  await expect(page.getByRole('dialog', { name: `Archive ${name}?` })).toBeVisible()
  await expect(page).toHaveURL(/\/organizations\?/)
  await page.keyboard.press('Escape')

  await row.getByRole('cell').nth(2).click()
  await expect(page).toHaveURL(`/organizations/${org.id}`)
})

test('[T8] arrow keys move between rows and Enter opens the focused row', async ({ page }) => {
  await page.goto('/organizations')
  const rows = page.locator('tbody tr[data-row]')
  await expect(rows.first()).toBeVisible()
  await rows.first().focus()
  await page.keyboard.press('ArrowDown')
  await expect(rows.nth(1)).toBeFocused()
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('ArrowUp')
  await expect(rows.nth(1)).toBeFocused()
  const id = await rows.nth(1).getAttribute('data-row-id')
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(`/organizations/${id}`)
})

test('[T8] the table header stays visible while the rows scroll', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 520 })
  await page.goto('/organizations')
  const header = page.getByRole('columnheader', { name: 'Name' })
  await expect(page.locator('tbody tr[data-row]').first()).toBeVisible()
  const before = await header.boundingBox()
  await page.locator('tbody tr[data-row]').last().scrollIntoViewIfNeeded()
  const after = await header.boundingBox()
  expect(after?.y).toBeCloseTo(before?.y ?? 0, 0)
  await expect(header).toBeInViewport()
})

test('[A5] [R8] editing saves, shows a toast, and survives a reload', async ({ page, request }) => {
  const name = unique('Editable')
  const org = await makeOrg(request, name, { industry: 'Retail' })
  await page.goto(`/organizations?q=${encodeURIComponent(name)}`)
  await page.getByRole('button', { name: `Edit organization ${name}` }).click()
  const dialog = page.getByRole('dialog', { name: 'Edit organization' })
  await expect(dialog.getByLabel(/^Industry/)).toHaveValue('Retail')
  await dialog.getByLabel(/^Industry/).fill('Software')
  await dialog.getByRole('button', { name: 'Save changes' }).click()
  await expect(page.getByText(`Saved ${name}.`, { exact: true })).toBeVisible()
  await page.reload()
  await expect(page.getByRole('row', { name })).toContainText('Software')
  expect((await (await request.get(`/api/organizations/${org.id}`)).json()).industry).toBe(
    'Software',
  )
})

test('[T6] [A7] the archive dialog states the counts it will archive, and Cancel changes nothing', async ({
  page,
  request,
}) => {
  const list = (await (
    await request.get('/api/organizations', {
      params: { sort: 'contacts', order: 'desc', page_size: 1 },
    })
  ).json()) as { items: Org[] }
  const busiest = list.items[0]!
  const preview = await (
    await request.get(`/api/organizations/${busiest.id}/archive-preview`)
  ).json()
  expect(preview.contacts).toBeGreaterThan(0)

  await page.goto(`/organizations?q=${encodeURIComponent(busiest.name)}`)
  await page.getByRole('button', { name: `Delete organization ${busiest.name}` }).click()
  const dialog = page.getByRole('dialog', { name: `Archive ${busiest.name}?` })
  await expect(dialog).toContainText('hidden everywhere in Accountable, but kept')
  const text = await dialog.getByText(/This also archives/).innerText()
  expect(text).toContain(`${preview.contacts} contact`)
  if (preview.deals) expect(text).toContain(`${preview.deals} deal`)
  if (preview.activities) expect(text).toContain(`${preview.activities} activit`)
  await expect(dialog.getByRole('button', { name: 'Archive', exact: true })).toHaveCSS(
    'background-color',
    'rgb(196, 58, 91)',
  )
  await page.waitForTimeout(400) // let the dialog finish appearing
  await page.screenshot({ path: screen('organizations-archive-dialog.png') })
  await dialog.getByRole('button', { name: 'Cancel' }).click()
  await expect(dialog).toBeHidden()
  expect((await request.get(`/api/organizations/${busiest.id}`)).status()).toBe(200)
})

test('[A6] [T6] [R3] [R8] archiving removes the organization everywhere, with a toast', async ({
  page,
  request,
}) => {
  const name = unique('Archivable')
  const org = await makeOrg(request, name)
  await page.goto(`/organizations?q=${encodeURIComponent(name)}`)
  await page.getByRole('button', { name: `Delete organization ${name}` }).click()
  const dialog = page.getByRole('dialog', { name: `Archive ${name}?` })
  await expect(dialog.getByText('Nothing else is archived with it.')).toBeVisible()
  await dialog.getByRole('button', { name: 'Archive', exact: true }).click()
  await expect(page.getByText(`Archived ${name}.`, { exact: true })).toBeVisible()
  await expect(page.getByText(`Nothing matches '${name}'.`)).toBeVisible()
  await page.reload()
  await expect(page.getByText(`Nothing matches '${name}'.`)).toBeVisible()
  expect((await request.get(`/api/organizations/${org.id}`)).status()).toBe(404)
})

test('[O1] the organization page shows its details and panels, and Delete archives and returns to the list', async ({
  page,
  request,
}) => {
  const name = unique('Detail')
  const org = await makeOrg(request, name, {
    website: 'detail.example',
    industry: 'Retail',
    notes: 'Met at the trade fair.',
  })
  await page.goto(`/organizations/${org.id}`)
  await expect(page.getByRole('heading', { level: 1, name })).toBeVisible()
  await expect(page.getByRole('link', { name: /detail\.example/ })).toHaveAttribute(
    'href',
    'https://detail.example',
  )
  await expect(page.getByText('Retail')).toBeVisible()
  await expect(page.getByText('Met at the trade fair.')).toBeVisible()
  for (const heading of ['Notes', 'Contacts', 'Deals', 'Activity']) {
    await expect(page.getByRole('heading', { level: 2, name: heading })).toBeVisible()
  }
  await page.screenshot({ path: screen('organization-page.png') })

  await page.getByRole('button', { name: 'Edit' }).click()
  await page.getByLabel(/^Industry/).fill('Wholesale')
  await page.getByRole('button', { name: 'Save changes' }).click()
  await expect(page.getByText(`Saved ${name}.`, { exact: true })).toBeVisible()
  await expect(page.getByText('Wholesale')).toBeVisible()

  await page.getByRole('button', { name: 'Delete' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Archive', exact: true }).click()
  await expect(page).toHaveURL(/\/organizations$/)
  await expect(page.getByText(`Archived ${name}.`, { exact: true })).toBeVisible()
})

test.describe('a missing page the browser logs', () => {
  test.use({ expectedConsole: [/Failed to load resource.*404/] })
  test('[O1] [A17] an archived or missing organization shows a friendly page', async ({ page }) => {
    await page.goto('/organizations/999999')
    await expect(page.getByText("We can't find that organization.")).toBeVisible()
    await page.getByRole('link', { name: 'Back to organizations' }).click()
    await expect(page).toHaveURL('/organizations')
  })
})

test.describe('server failure', () => {
  test.use({ expectedConsole: [/Failed to load resource.*500/] })

  test('[R8] the list shows skeletons while it loads, and an error with a retry when the server fails', async ({
    page,
  }) => {
    let fail = true
    await page.route('**/api/organizations?**', async (route) => {
      if (fail)
        return route.fulfill({
          status: 500,
          contentType: 'application/json',
          body: '{"error":{"code":"server","message":"Down","fields":{}}}',
        })
      await new Promise((resolve) => setTimeout(resolve, 600))
      return route.continue()
    })
    await page.goto('/organizations')
    await expect(page.getByRole('alert')).toContainText("organizations didn't load")
    fail = false
    await page.getByRole('button', { name: 'Try again' }).click()
    await expect(page.locator('.animate-shimmer').first()).toBeVisible()
    await expect(page.getByRole('row').nth(1)).toBeVisible()
  })
})
