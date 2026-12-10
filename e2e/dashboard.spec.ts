import type { APIRequestContext, Page } from '@playwright/test'
import { fileURLToPath } from 'node:url'
import { expect, test } from './fixtures'
import {
  cleanUp,
  dayOffset,
  makeActivity,
  makeContact,
  makeDeal,
  makeOrg,
  money,
  unique,
} from './support/records'

const screen = (name: string) =>
  fileURLToPath(new URL(`../test-results/screens/${name}`, import.meta.url))

test.afterEach(async ({ page, request }) => {
  await page.goto('about:blank')
  // The welcome banner comes back for the next spec.
  await request.patch('/api/settings', { data: { welcome_dismissed: false } })
  await cleanUp(request)
})

type Dash = {
  figures: {
    open_value_cents: number
    expected_revenue_cents: number
    won_this_month: { count: number; value_cents: number }
    late_count: number
  }
  won_by_month: { month: string; count: number; value_cents: number }[]
  funnel: { stage: string; count: number; value_cents: number }[]
  by_stage: { stage: string; count: number; value_cents: number; expected_revenue_cents: number }[]
  follow_ups: { total: number; items: { id: number; description: string }[] }
  recent_activity: { id: number; description: string }[]
}
const dash = async (request: APIRequestContext): Promise<Dash> =>
  (await (await request.get('/api/dashboard')).json()) as Dash

const panel = (page: Page, name: string) => page.getByRole('region', { name, exact: true })

test('[D2] the four figures equal the open deals worked out from the deals list', async ({
  page,
  request,
}) => {
  type Deal = { stage: string; value_cents: number; probability: number; is_late: boolean }
  const all: Deal[] = []
  for (let n = 1; ; n++) {
    const body = (await (await request.get(`/api/deals?page=${n}&page_size=100`)).json()) as {
      items: Deal[]
      total: number
    }
    all.push(...body.items)
    if (all.length >= body.total) break
  }
  const open = all.filter((d) => !['Won', 'Lost'].includes(d.stage))
  const value = open.reduce((sum, d) => sum + d.value_cents, 0)
  const expected = open.reduce(
    (sum, d) => sum + Math.floor((d.value_cents * d.probability + 50) / 100),
    0,
  )
  const late = open.filter((d) => d.is_late).length

  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Dashboard', level: 1 })).toBeVisible()
  await expect(panel(page, 'Open pipeline value')).toContainText(money(value))
  await expect(panel(page, 'Expected revenue')).toContainText(money(expected))
  await expect(panel(page, 'Deals running late')).toContainText(String(late))
  const won = (await dash(request)).figures.won_this_month
  await expect(panel(page, 'Won this month')).toContainText(money(won.value_cents))
  await expect(panel(page, 'Won this month')).toContainText(`${won.count} deal`)
})

test('[D2] Deals running late opens the deals list filtered to late', async ({ page }) => {
  await page.goto('/')
  await panel(page, 'Deals running late').getByRole('link').first().click()
  await expect(page).toHaveURL(/\/deals\?late=true$/)
  await expect(page.getByRole('heading', { name: 'Deals', level: 1 })).toBeVisible()
})

test('[D1] the welcome banner shows on first run and stays dismissed after a reload (A16)', async ({
  page,
  request,
}) => {
  await page.goto('/')
  const banner = panel(page, 'Welcome')
  await expect(banner).toContainText('This is sample data so you can look around.')
  await expect(banner).toContainText("Archive what you don't need when you're ready to start.")
  await banner.getByRole('button', { name: 'Dismiss' }).click()
  await expect(banner).toBeHidden()
  expect(await (await request.get('/api/settings')).json()).toEqual({ welcome_dismissed: true })
  await page.reload()
  await expect(panel(page, 'Open pipeline value')).toBeVisible()
  await expect(banner).toHaveCount(0)
})

test('[D3] won by month: twelve months, with revenue and the count, both in the tooltip', async ({
  page,
  request,
}) => {
  const data = await dash(request)
  await page.goto('/')
  const chart = panel(page, 'Won by month')
  const table = chart.getByRole('table', { name: 'Revenue and deals won by month' })
  await expect(table.getByRole('row')).toHaveCount(13) // the header and twelve months
  expect(data.won_by_month).toHaveLength(12)
  const busiest = data.won_by_month.reduce((a, b) => (b.value_cents > a.value_cents ? b : a))
  await expect(table.getByRole('row').filter({ hasText: money(busiest.value_cents) })).toHaveCount(
    data.won_by_month.filter((m) => m.value_cents === busiest.value_cents).length,
  )
  await expect(chart.getByText('Revenue won (left)')).toBeVisible()
  await expect(chart.getByText('Deals won (right)')).toBeVisible()
  await expect(chart.locator('.recharts-bar-rectangle').first()).toBeVisible()
  await expect(chart.locator('.recharts-line-curve')).toBeVisible()

  const plot = chart.locator('.recharts-wrapper')
  const box = (await plot.boundingBox())!
  await page.mouse.move(box.x + box.width * 0.7, box.y + box.height * 0.5)
  const tooltip = chart.locator('.recharts-tooltip-wrapper')
  await expect(tooltip).toContainText('Revenue won')
  await expect(tooltip).toContainText('Deals won')
})

test('[D4] the funnel has a band for each stage and only narrows', async ({ page, request }) => {
  const data = await dash(request)
  await page.goto('/')
  const funnel = panel(page, 'Pipeline funnel')
  const bands = funnel.getByRole('listitem')
  await expect(bands).toHaveCount(5)
  const names = ['New', 'Qualified', 'Proposal', 'Negotiation', 'Won']
  for (const [index, name] of names.entries()) {
    await expect(bands.nth(index)).toContainText(name)
    await expect(bands.nth(index)).toContainText(money(data.funnel[index]!.value_cents))
  }
  const values = data.funnel.map((b) => b.value_cents)
  expect(values).toEqual([...values].sort((a, b) => b - a))
  await bands.nth(2).hover()
  await expect(bands.nth(2)).toContainText(`${data.funnel[2]!.count} deals`)
})

test('[D5] pipeline by stage shows each open stage and its expected revenue', async ({
  page,
  request,
}) => {
  const data = await dash(request)
  await page.goto('/')
  const chart = panel(page, 'Pipeline by stage')
  const table = chart.getByRole('table')
  for (const stage of data.by_stage) {
    const row = table.getByRole('row').filter({ hasText: stage.stage })
    await expect(row).toContainText(money(stage.value_cents))
    await expect(row).toContainText(money(stage.expected_revenue_cents))
  }
  await expect(chart.locator('.recharts-bar-rectangle').first()).toBeVisible()
  await expect(chart.getByText('Expected revenue').first()).toBeVisible()
  await expect(chart.getByText('Rest of the value')).toBeVisible()
})

test('[D6] a follow-up shows overdue in Raspberry, fades out when ticked, and Undo brings it back', async ({
  page,
  request,
}) => {
  const org = await makeOrg(request, unique('Chase Org'))
  const contact = await makeContact(request, unique('Chase Contact'), org.id)
  const what = unique('Chase the quote')
  const entry = await makeActivity(request, {
    contact_id: contact.id,
    description: what,
    follow_up_date: dayOffset(-40),
  })
  await page.goto('/')
  const list = panel(page, 'Follow-ups')
  const row = list.getByRole('listitem').filter({ hasText: what })
  // Oldest first, so a 40 day old one is on the first ten.
  await expect(row).toBeVisible()
  await expect(row).toContainText('40 days overdue')
  await expect(row.getByText('40 days overdue')).toHaveCSS('color', 'rgb(196, 58, 91)')
  await expect(row).toContainText(contact.name)

  await row.getByRole('checkbox').check()
  await expect(row).toHaveCount(0)
  const toast = page.getByRole('status').filter({ hasText: 'Follow-up marked done.' })
  await expect(toast).toBeVisible()
  const after = await (await request.get('/api/follow-ups')).json()
  expect((after as { items: { id: number }[] }).items.some((f) => f.id === entry.id)).toBe(false)

  await page.getByRole('button', { name: 'Undo', exact: true }).click()
  await expect(row).toBeVisible()
  await expect(row).toContainText('40 days overdue')
})

test('[D6] a follow-up opens its record, and See all shows the rest in place', async ({
  page,
  request,
}) => {
  const org = await makeOrg(request, unique('Many Org'))
  const contact = await makeContact(request, unique('Many Contact'), org.id)
  const deal = await makeDeal(request, unique('Many Deal'), org.id)
  const dealFollowUp = unique('Send contract')
  await makeActivity(request, {
    deal_id: deal.id,
    description: dealFollowUp,
    follow_up_date: dayOffset(-60),
  })
  // Enough to go past ten, whatever the sample data holds.
  for (let n = 0; n < 11; n++) {
    await makeActivity(request, {
      contact_id: contact.id,
      description: unique(`Extra ${n}`),
      follow_up_date: dayOffset(300 + n),
    })
  }
  const total = (await dash(request)).follow_ups.total
  expect(total).toBeGreaterThan(10)

  await page.goto('/')
  const list = panel(page, 'Follow-ups')
  const items = list.getByRole('list', { name: 'Open follow-ups' }).getByRole('listitem')
  await expect(items).toHaveCount(10)
  await list.getByRole('button', { name: `See all ${total}` }).click()
  await expect(items).toHaveCount(total)
  await list.getByRole('button', { name: 'Show fewer' }).click()
  await expect(items).toHaveCount(10)

  await items.filter({ hasText: dealFollowUp }).getByRole('link').click()
  await expect(page).toHaveURL(new RegExp(`/deals/${deal.id}$`))
})

test('[D7] recent activity lists ten entries, newest first, and a new one goes on top', async ({
  page,
  request,
}) => {
  const org = await makeOrg(request, unique('Recent Org'))
  const contact = await makeContact(request, unique('Recent Contact'), org.id)
  await page.goto('/')
  const list = panel(page, 'Recent activity').getByRole('list', { name: 'Recent activity' })
  await expect(list.getByRole('listitem')).toHaveCount(10)
  const fresh = unique('Called about renewal')
  await makeActivity(request, { contact_id: contact.id, type: 'call', description: fresh })
  await page.reload()
  await expect(list.getByRole('listitem').first()).toContainText(fresh)
  await expect(list.getByRole('listitem').first()).toContainText('Call')
  await expect(list.getByRole('listitem').first()).toContainText(contact.name)
  const data = await dash(request)
  expect(data.recent_activity[0]!.description).toBe(fresh)
})

test('[A14] marking a deal won, and logging a follow-up, change what the dashboard shows', async ({
  page,
  request,
}) => {
  const before = await dash(request)
  const org = await makeOrg(request, unique('Win Org'))
  const deal = await makeDeal(request, unique('Big win'), org.id, { value_cents: 7_777_700 })
  await makeActivity(request, {
    deal_id: deal.id,
    description: unique('Ring them'),
    follow_up_date: dayOffset(-3),
  })
  const moved = await request.post(`/api/deals/${deal.id}/move`, {
    data: { stage: 'Won', before_id: null },
  })
  expect(moved.ok()).toBe(true)

  await page.goto('/')
  const won = before.figures.won_this_month
  await expect(panel(page, 'Won this month')).toContainText(money(won.value_cents + 7_777_700))
  await expect(panel(page, 'Won this month')).toContainText(`${won.count + 1} deal`)
  await expect(panel(page, 'Follow-ups')).toContainText(
    `${before.follow_ups.total + 1} open follow-up`,
  )
  // The won deal is not in the open figures.
  await expect(panel(page, 'Open pipeline value')).toContainText(
    money(before.figures.open_value_cents),
  )
})

test('[D8] every panel has an empty state, and an error shows a retry', async ({ page }) => {
  const empty: Dash = {
    figures: {
      open_value_cents: 0,
      expected_revenue_cents: 0,
      won_this_month: { count: 0, value_cents: 0 },
      late_count: 0,
    },
    won_by_month: [],
    funnel: [],
    by_stage: [],
    follow_ups: { total: 0, items: [] },
    recent_activity: [],
  }
  await page.route('**/api/dashboard', (route) => route.fulfill({ json: empty }))
  await page.goto('/')
  await expect(page.getByText('No deals won in the last 12 months yet.')).toBeVisible()
  await expect(page.getByText('No deals yet, so there is no funnel.')).toBeVisible()
  await expect(page.getByText('Nothing is open in the pipeline.')).toBeVisible()
  await expect(page.getByText('Nothing to follow up.')).toBeVisible()
  await expect(page.getByText('Nothing has happened yet.')).toBeVisible()
  await page.screenshot({ path: screen('dashboard-empty.png'), fullPage: true })
})

test.describe('when the dashboard cannot load', () => {
  test.use({ expectedConsole: [/500/] })
  test('[R8] it says so and Try again loads it', async ({ page }) => {
    let fail = true
    await page.route('**/api/dashboard', (route) =>
      fail
        ? route.fulfill({
            status: 500,
            json: { error: { code: 'server', message: 'Oops', fields: {} } },
          })
        : route.continue(),
    )
    await page.goto('/')
    await expect(page.getByText("The dashboard didn't load.")).toBeVisible()
    fail = false
    await page.getByRole('button', { name: 'Try again' }).click()
    await expect(panel(page, 'Open pipeline value')).toBeVisible()
  })
})

test('[D8] the dashboard in full', async ({ page }) => {
  await page.goto('/')
  await expect(panel(page, 'Won by month').locator('.recharts-bar-rectangle').first()).toBeVisible()
  await page.waitForTimeout(1200) // the charts finish drawing
  await page.screenshot({ path: screen('dashboard.png'), fullPage: true })
  await page.getByRole('button', { name: 'Dismiss' }).click()
  await page.waitForTimeout(300)
  await page.screenshot({ path: screen('dashboard-dismissed.png'), fullPage: true })
})
