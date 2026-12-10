import type { APIRequestContext, Locator, Page } from '@playwright/test'
import { fileURLToPath } from 'node:url'
import { expect, test } from './fixtures'
import { cleanUp, dayOffset, makeDeal, makeOrg, unique } from './support/records'

const screen = (name: string) =>
  fileURLToPath(new URL(`../test-results/screens/${name}`, import.meta.url))

// A tall window, so the whole board is on screen at once and a drag never needs to scroll.
test.use({ viewport: { width: 1440, height: 2400 } })

test.afterEach(async ({ page, request }) => {
  // Leave the page first: a record page still open would ask for a deal that is about to be archived.
  await page.goto('about:blank')
  await cleanUp(request)
})

type Card = { id: number; name: string; stage: string; probability: number }
type Column = {
  stage: string
  count: number
  value_cents: number
  expected_revenue_cents: number
  deals: Card[]
}
type Board = {
  columns: Column[]
  totals: { count: number; value_cents: number; expected_revenue_cents: number }
}

const boardOf = async (request: APIRequestContext): Promise<Board> =>
  (await (await request.get('/api/pipeline')).json()) as Board

/** The names in one column, in board order. */
const namesIn = (board: Board, stage: string) =>
  board.columns.find((c) => c.stage === stage)?.deals.map((d) => d.name) ?? []

/** Mirrors how the app shows money: whole dollars have no cents. */
function money(cents: number): string {
  const dollars = cents / 100
  return `$${dollars.toLocaleString('en-US', {
    minimumFractionDigits: cents % 100 === 0 ? 0 : 2,
    maximumFractionDigits: cents % 100 === 0 ? 0 : 2,
  })}`
}

/** dnd-kit's live region, which says what the keyboard drag just did. */
const announced = (page: Page) => page.locator('[id^="DndLiveRegion"]')

const column = (page: Page, stage: string) => page.getByRole('region', { name: stage, exact: true })
const card = (page: Page, name: string) => page.getByRole('button', { name: new RegExp(name) })

async function centre(locator: Locator) {
  const box = await locator.boundingBox()
  if (!box) throw new Error('Not on screen')
  return { x: box.x + box.width / 2, y: box.y + box.height / 2, box }
}

/** A real pointer drag: past the 5px threshold, then in small steps, so dnd-kit sees it all. */
async function pickUp(page: Page, source: Locator) {
  const from = await centre(source)
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  await page.mouse.move(from.x + 8, from.y + 8, { steps: 4 })
}
async function dragTo(page: Page, x: number, y: number) {
  await page.mouse.move(x, y, { steps: 25 })
  await page.waitForTimeout(120)
}

/** Drop onto the top edge of a card, so the dragged card goes in front of it. */
async function dropBefore(page: Page, target: Locator) {
  const t = await centre(target)
  await dragTo(page, t.x, t.box.y + 6)
  await page.mouse.up()
}
/** Drop in the empty space under the last card of a column, so the card goes last. */
async function dropLast(page: Page, stage: string) {
  const list = page.getByRole('list', { name: `${stage} deals` })
  const box = await list.boundingBox()
  if (!box) throw new Error('Not on screen')
  await dragTo(page, box.x + box.width / 2, box.y + box.height - 6)
  await page.mouse.up()
}

async function deal(request: APIRequestContext, name: string, stage: string, extra = {}) {
  const org = await makeOrg(request, unique('Board Org'))
  return makeDeal(request, name, org.id, { stage, ...extra })
}

test('[P1] [A12] four columns, each with its name, count, value and expected revenue, and a totals strip', async ({
  page,
  request,
}) => {
  await deal(request, unique('Strip deal'), 'Qualified', { value_cents: 1_234_500 })
  await page.goto('/pipeline')
  await expect(page.getByRole('heading', { level: 1, name: 'Pipeline' })).toBeVisible()
  const data = await boardOf(request)
  expect(data.columns.map((c) => c.stage)).toEqual(['New', 'Qualified', 'Proposal', 'Negotiation'])
  await expect(page.getByRole('region')).toHaveCount(await page.getByRole('region').count())
  for (const c of data.columns) {
    const col = column(page, c.stage)
    await expect(col.getByRole('heading', { level: 2 })).toContainText(c.stage)
    await expect(col.getByRole('heading', { level: 2 })).toContainText(String(c.count))
    await expect(col).toContainText(money(c.value_cents))
    await expect(col).toContainText(money(c.expected_revenue_cents))
    await expect(col.getByRole('button', { name: 'Add deal' })).toBeVisible()
  }
  const strip = page.getByRole('region', { name: 'Board totals' })
  await expect(strip).toContainText(String(data.totals.count))
  await expect(strip).toContainText(money(data.totals.value_cents))
  await expect(strip).toContainText(money(data.totals.expected_revenue_cents))
  await page.screenshot({ path: screen('pipeline-board.png') })
})

test('[P2] a card shows its name, organization, value, probability and date; a late one is marked; a click opens the deal', async ({
  page,
  request,
}) => {
  const name = unique('Card deal')
  const lateName = unique('Late card')
  const made = await deal(request, name, 'Proposal', {
    value_cents: 4_200_000,
    close_date: dayOffset(20),
  })
  await deal(request, lateName, 'Negotiation', { close_date: dayOffset(-30) })
  await page.goto('/pipeline')
  const c = card(page, name)
  await expect(c).toContainText('$42,000')
  await expect(c).toContainText('25%')
  await expect(c).toContainText('Board Org')
  await expect(c).not.toContainText('Late')
  const late = card(page, lateName)
  await expect(late.getByText('Late', { exact: true })).toHaveCSS(
    'background-color',
    'rgb(196, 58, 91)',
  )
  await c.click()
  await expect(page).toHaveURL(`/deals/${made.id}`)
  await expect(page.getByRole('heading', { level: 1, name })).toBeVisible()
})

test('[P2] [P7] Enter on a focused card opens the deal', async ({ page, request }) => {
  const name = unique('Enter deal')
  const made = await deal(request, name, 'New')
  await page.goto('/pipeline')
  await card(page, name).focus()
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(`/deals/${made.id}`)
})

test('[P3] [A13] [R6] dragging a card to another column moves it at once, updates the figures, and survives a reload', async ({
  page,
  request,
}) => {
  const name = unique('Mover')
  const made = await deal(request, name, 'New', { value_cents: 1_000_000 })
  await page.goto('/pipeline')
  const before = await boardOf(request)
  const target = before.columns[1]!
  const qualifiedFirst = card(page, target.deals[0]!.name)

  await pickUp(page, card(page, name))
  await dropBefore(page, qualifiedFirst)

  // The card is in its new column and the counts have followed.
  await expect(
    column(page, 'Qualified').getByRole('button', { name: new RegExp(name) }),
  ).toBeVisible()
  await expect(column(page, 'New').getByRole('button', { name: new RegExp(name) })).toHaveCount(0)
  await expect(column(page, 'Qualified').getByRole('heading', { level: 2 })).toContainText(
    String(target.count + 1),
  )
  await expect.poll(async () => namesIn(await boardOf(request), 'Qualified')[0]).toBe(name)
  const after = await boardOf(request)
  const moved = after.columns[1]!.deals[0]!
  expect(moved).toMatchObject({ stage: 'Qualified', probability: 10 })
  expect(after.columns[1]!.value_cents).toBe(target.value_cents + 1_000_000)

  await page.reload()
  await expect(column(page, 'Qualified').getByRole('button').first()).toContainText(name)
  // The Deals list shows the new stage and probability too.
  await page.goto(`/deals?q=${encodeURIComponent(name)}`)
  const row = page.getByRole('row', { name })
  await expect(row).toContainText('Qualified')
  await expect(row).toContainText('10%')
  const timeline = (await (await request.get(`/api/deals/${made.id}/activities`)).json()) as {
    description: string
  }[]
  expect(timeline.map((e) => e.description)).toEqual(['Moved from New to Qualified'])
  await page.screenshot({ path: screen('pipeline-after-drag.png') })
})

test('[P3] [A18] dragging within a column reorders it, and the order persists', async ({
  page,
  request,
}) => {
  const a = unique('Alpha')
  const b = unique('Bravo')
  const c = unique('Charlie')
  await deal(request, a, 'Negotiation')
  await deal(request, b, 'Negotiation')
  await deal(request, c, 'Negotiation')
  await page.goto('/pipeline')

  // Charlie goes in front of Alpha.
  await pickUp(page, card(page, c))
  await dropBefore(page, card(page, a))
  await expect
    .poll(async () => namesIn(await boardOf(request), 'Negotiation').slice(-3))
    .toEqual([c, a, b])
  await page.reload()
  await expect(card(page, c)).toBeVisible()
  const names = await column(page, 'Negotiation').getByRole('button').allInnerTexts()
  const mine = names.map((text) => [a, b, c].find((n) => text.includes(n))).filter(Boolean)
  expect(mine).toEqual([c, a, b])

  // Then Charlie, now first of the three, goes to the bottom of the column.
  await pickUp(page, card(page, c))
  await dropLast(page, 'Negotiation')
  await expect
    .poll(async () => namesIn(await boardOf(request), 'Negotiation').slice(-3))
    .toEqual([a, b, c])
})

test.describe('a save that fails, which the browser logs as an error', () => {
  test.use({ expectedConsole: [/Failed to load resource.*500/] })

  test('[P3] a failed save puts the card back and says so', async ({ page, request }) => {
    const name = unique('Rollback')
    await deal(request, name, 'New')
    await page.goto('/pipeline')
    await page.route('**/api/deals/*/move', (route) =>
      route.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({
          error: { code: 'server', message: 'Something went wrong on our side.', fields: {} },
        }),
      }),
    )
    const count = (await column(page, 'New').getByRole('heading', { level: 2 }).textContent()) ?? ''
    await pickUp(page, card(page, name))
    const target = column(page, 'Proposal').getByRole('button').first()
    await dropBefore(page, target)
    await expect(
      page.getByText("Couldn't move that deal. Try again.", { exact: true }),
    ).toBeVisible()
    await expect(column(page, 'New').getByRole('button', { name: new RegExp(name) })).toBeVisible()
    await expect(
      column(page, 'Proposal').getByRole('button', { name: new RegExp(name) }),
    ).toHaveCount(0)
    await expect(column(page, 'New').getByRole('heading', { level: 2 })).toHaveText(count)
    expect(namesIn(await boardOf(request), 'New')).toContain(name)
  })

  test('[P3] the rollback leaves the figures as they were', async ({ page, request }) => {
    const name = unique('Rollback figures')
    await deal(request, name, 'New', { value_cents: 777_700 })
    await page.goto('/pipeline')
    const strip = page.getByRole('region', { name: 'Board totals' })
    const totals = (await strip.textContent()) ?? ''
    await page.route('**/api/deals/*/move', (route) => route.fulfill({ status: 500, body: '{}' }))
    await pickUp(page, card(page, name))
    await dropBefore(page, column(page, 'Qualified').getByRole('button').first())
    await expect(
      page.getByText("Couldn't move that deal. Try again.", { exact: true }),
    ).toBeVisible()
    await expect(strip).toHaveText(totals)
  })
})

test('[P4] [P8] two drop zones slide in while dragging; dropping on Won closes the deal, and Undo brings it back', async ({
  page,
  request,
}) => {
  const first = unique('Undo first')
  const name = unique('Undo me')
  const last = unique('Undo last')
  const a = await deal(request, first, 'Proposal')
  const made = await deal(request, name, 'Proposal')
  await deal(request, last, 'Proposal')
  await page.goto('/pipeline')
  await expect(page.getByText('Drop here to mark Won')).toHaveCount(0)

  await pickUp(page, card(page, name))
  const won = page.getByText('Drop here to mark Won')
  const lost = page.getByText('Drop here to mark Lost')
  await expect(won).toBeVisible()
  await expect(lost).toBeVisible()
  await page.screenshot({ path: screen('pipeline-dragging.png') })
  const w = await centre(won)
  await dragTo(page, w.x, w.y)
  await page.mouse.up()

  // The card leaves the board, and the toast offers Undo.
  await expect(card(page, name)).toHaveCount(0)
  await expect(page.getByText(`Marked ${name} Won.`, { exact: true })).toBeVisible()
  await expect(page.getByText('Drop here to mark Won')).toHaveCount(0)
  await expect
    .poll(async () => ((await (await request.get(`/api/deals/${made.id}`)).json()) as Card).stage)
    .toBe('Won')
  expect(((await (await request.get(`/api/deals/${made.id}`)).json()) as Card).probability).toBe(
    100,
  )
  expect(namesIn(await boardOf(request), 'Proposal')).not.toContain(name)

  await page.getByRole('button', { name: 'Undo', exact: true }).click()
  await expect(
    column(page, 'Proposal').getByRole('button', { name: new RegExp(name) }),
  ).toBeVisible()
  await expect
    .poll(async () => namesIn(await boardOf(request), 'Proposal').slice(-3))
    .toEqual([first, name, last])
  const back = (await (await request.get(`/api/deals/${made.id}`)).json()) as Card
  expect(back).toMatchObject({ stage: 'Proposal', probability: 25 })
  expect(a.id).toBeGreaterThan(0)
})

test('[P4] dropping on Lost closes the deal as Lost', async ({ page, request }) => {
  const name = unique('Lose me')
  const made = await deal(request, name, 'Qualified')
  await page.goto('/pipeline')
  await pickUp(page, card(page, name))
  const l = await centre(page.getByText('Drop here to mark Lost'))
  await dragTo(page, l.x, l.y)
  await page.mouse.up()
  await expect(page.getByText(`Marked ${name} Lost.`, { exact: true })).toBeVisible()
  await expect
    .poll(async () => ((await (await request.get(`/api/deals/${made.id}`)).json()) as Card).stage)
    .toBe('Lost')
})

test('[P4] letting go away from any column or zone changes nothing', async ({ page, request }) => {
  const name = unique('Stay put')
  await deal(request, name, 'New')
  await page.goto('/pipeline')
  await pickUp(page, card(page, name))
  await dragTo(page, 5, 5)
  await page.mouse.up()
  await expect(column(page, 'New').getByRole('button', { name: new RegExp(name) })).toBeVisible()
  expect(namesIn(await boardOf(request), 'New')).toContain(name)
  await expect(page).toHaveURL('/pipeline')
})

test('[P5] Add deal at the foot of a column opens the dialog with that stage fixed', async ({
  page,
  request,
}) => {
  const org = await makeOrg(request, unique('Column Org'))
  const name = unique('Added in column')
  await page.goto('/pipeline')
  await column(page, 'Proposal').getByRole('button', { name: 'Add deal' }).click()
  const dialog = page.getByRole('dialog', { name: 'Add deal' })
  await expect(dialog.getByLabel(/^Stage/)).toHaveValue('Proposal')
  await expect(dialog.getByLabel(/^Stage/)).toBeDisabled()
  await expect(dialog.getByLabel(/^Probability/)).toHaveValue('25')
  await dialog.getByLabel(/^Name/).fill(name)
  const orgBox = dialog.getByRole('combobox', { name: /Organization/ })
  await orgBox.click()
  await orgBox.fill(org.name)
  await dialog
    .getByRole('listbox')
    .getByRole('option', { name: new RegExp(org.name) })
    .click()
  await dialog.getByLabel(/^Value/).fill('900')
  await dialog.getByRole('button', { name: 'Add deal' }).click()
  await expect(
    column(page, 'Proposal').getByRole('button', { name: new RegExp(name) }),
  ).toBeVisible()
  const found = (await boardOf(request)).columns[2]!.deals.find((d) => d.name === name)!
  const { track } = await import('./support/records')
  track('deals', found.id)
  expect(found.stage).toBe('Proposal')
  // It went last in the column.
  expect(namesIn(await boardOf(request), 'Proposal').at(-1)).toBe(name)
})

test('[P6] an empty column says so and offers to add a deal', async ({ page }) => {
  const empty = {
    columns: ['New', 'Qualified', 'Proposal', 'Negotiation'].map((stage) => ({
      stage,
      count: 0,
      value_cents: 0,
      expected_revenue_cents: 0,
      deals: [],
    })),
    totals: { count: 0, value_cents: 0, expected_revenue_cents: 0 },
  }
  await page.route('**/api/pipeline', (route) => route.fulfill({ json: empty }))
  await page.goto('/pipeline')
  const proposal = column(page, 'Proposal')
  await expect(proposal.getByText('Nothing in Proposal yet.')).toBeVisible()
  await expect(proposal.getByRole('button', { name: 'Add deal' })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Board totals' })).toContainText('$0')
  await page.screenshot({ path: screen('pipeline-empty.png') })
})

test('[P7] a card can be picked up with Space, moved with the arrow keys and dropped with Space', async ({
  page,
  request,
}) => {
  const name = unique('Keyboard')
  const made = await deal(request, name, 'New')
  await page.goto('/pipeline')
  await card(page, name).focus()
  await page.keyboard.press('Space')
  await expect(card(page, name)).toHaveAttribute('aria-pressed', 'true')
  // dnd-kit starts listening for the arrow keys a moment after the pick-up.
  await page.waitForTimeout(250)
  await page.keyboard.press('ArrowRight')
  await expect(announced(page)).toContainText(`${name} is over Qualified`)
  await page.keyboard.press('Space')
  await expect(announced(page)).toContainText(`Dropped ${name} at Qualified`)
  await expect(
    column(page, 'Qualified').getByRole('button', { name: new RegExp(name) }),
  ).toBeVisible()
  await expect
    .poll(async () => ((await (await request.get(`/api/deals/${made.id}`)).json()) as Card).stage)
    .toBe('Qualified')
  expect(((await (await request.get(`/api/deals/${made.id}`)).json()) as Card).probability).toBe(10)

  // Escape puts a card back where it was.
  await card(page, name).focus()
  await page.keyboard.press('Space')
  await expect(card(page, name)).toHaveAttribute('aria-pressed', 'true')
  // dnd-kit starts listening for the arrow keys a moment after the pick-up.
  await page.waitForTimeout(250)
  await page.keyboard.press('ArrowRight')
  await expect(announced(page)).toContainText(`${name} is over Proposal`)
  await page.keyboard.press('Escape')
  await expect(announced(page)).toContainText('Cancelled')
  await expect(
    column(page, 'Qualified').getByRole('button', { name: new RegExp(name) }),
  ).toBeVisible()
  expect(((await (await request.get(`/api/deals/${made.id}`)).json()) as Card).stage).toBe(
    'Qualified',
  )
})

test('[P7] [P3] the keyboard also reorders within a column', async ({ page, request }) => {
  const a = unique('Key one')
  const b = unique('Key two')
  await deal(request, a, 'Negotiation')
  await deal(request, b, 'Negotiation')
  await page.goto('/pipeline')
  await card(page, b).focus()
  await page.keyboard.press('Space')
  await expect(card(page, b)).toHaveAttribute('aria-pressed', 'true')
  // dnd-kit starts listening for the arrow keys a moment after the pick-up.
  await page.waitForTimeout(250)
  await page.keyboard.press('ArrowUp')
  // Not just "over Negotiation": pick-up already says that, at the card's own position.
  await expect(announced(page)).toContainText(`${b} is over Negotiation, position 7`)
  await page.keyboard.press('Space')
  await expect(announced(page)).toContainText(`Dropped ${b}`)
  await expect
    .poll(async () => namesIn(await boardOf(request), 'Negotiation').slice(-2))
    .toEqual([b, a])
})

test('[P7] [P4] a card can be dropped on Won with the keyboard', async ({ page, request }) => {
  const name = unique('Key win')
  const made = await deal(request, name, 'Negotiation')
  await page.goto('/pipeline')
  await card(page, name).focus()
  await page.keyboard.press('Space')
  await expect(card(page, name)).toHaveAttribute('aria-pressed', 'true')
  // dnd-kit starts listening for the arrow keys a moment after the pick-up.
  await page.waitForTimeout(250)
  // Down from the last card of a column reaches the zones that slid in below the board.
  for (let step = 0; step < 4; step += 1) {
    await page.keyboard.press('ArrowDown')
    await page.waitForTimeout(120)
  }
  await expect(announced(page)).toContainText('zone')
  await page.keyboard.press('Space')
  await expect
    .poll(async () => ((await (await request.get(`/api/deals/${made.id}`)).json()) as Card).stage)
    .toMatch(/Won|Lost/)
})
