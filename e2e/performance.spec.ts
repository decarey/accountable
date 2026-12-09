import type { Locator, Page } from '@playwright/test'
import { expect, test } from './fixtures'
import {
  cleanUp,
  dayOffset,
  makeActivity,
  makeContact,
  makeDeal,
  makeOrg,
  unique,
} from './support/records'

// QB2: anything that does not have to wait for the server answers in under 100 ms. The server is
// made slow here (a second), so a screen that waited for it could not pass.
const BUDGET_MS = 100
const SLOW_MS = 1000

test.afterEach(async ({ page, request }) => {
  await page.goto('about:blank')
  await cleanUp(request)
})

/** Hold every write for a second, so only a screen that updates itself first can be quick. */
async function slowWrites(page: Page) {
  await page.route('**/api/**', async (route) => {
    if (route.request().method() === 'GET') return route.continue()
    await new Promise((resolve) => setTimeout(resolve, SLOW_MS))
    return route.continue()
  })
}

/**
 * Time, inside the page, from an event to the first change to the page that `changed` accepts.
 * The page's own clock avoids the delay of the test talking to the browser.
 */
async function arm(page: Page, event: 'click' | 'pointerup', changed: string) {
  await page.evaluate(
    ({ event, changed }) => {
      const w = window as unknown as { __timing: { start: number; end: number } }
      w.__timing = { start: 0, end: 0 }
      document.addEventListener(
        event,
        () => {
          w.__timing.start = performance.now()
        },
        { capture: true, once: true },
      )
      const test = new Function(`return (${changed})()`) as () => boolean
      const observer = new MutationObserver(() => {
        if (w.__timing.start && !w.__timing.end && test()) {
          w.__timing.end = performance.now()
          observer.disconnect()
        }
      })
      observer.observe(document.body, {
        subtree: true,
        childList: true,
        characterData: true,
        attributes: true,
      })
    },
    { event, changed },
  )
}

/** Keep the measured time in the report, not only the fact that it was under budget. */
function recordTiming(label: string, ms: number) {
  test.info().annotations.push({
    type: 'timing',
    description: `${label}: ${ms.toFixed(1)} ms (budget ${BUDGET_MS} ms)`,
  })
}

async function elapsed(page: Page): Promise<number> {
  await expect
    .poll(() =>
      page.evaluate(() => (window as unknown as { __timing: { end: number } }).__timing.end),
    )
    .toBeGreaterThan(0)
  return page.evaluate(() => {
    const t = (window as unknown as { __timing: { start: number; end: number } }).__timing
    return t.end - t.start
  })
}

test('[QB2] logging an activity shows on the timeline at once, while the save is still out', async ({
  page,
  request,
}) => {
  const org = await makeOrg(request, unique('Speed Org'))
  const contact = await makeContact(request, unique('Speed Person'), org.id)
  const note = unique('Spoke about pricing')
  await page.goto(`/contacts/${contact.id}`)
  await slowWrites(page)
  await page.getByRole('textbox', { name: 'Description' }).fill(note)
  await arm(
    page,
    'click',
    `() => [...document.querySelectorAll('[data-entry]')].some((e) => e.textContent.includes(${JSON.stringify(note)}))`,
  )
  await page.getByRole('button', { name: 'Log', exact: true }).click()
  const ms = await elapsed(page)
  recordTiming('Logging an activity shows on the timeline', ms)
  expect(ms).toBeLessThan(BUDGET_MS)
  // And it really was before the answer: the save is still on its way.
  const list = (await (
    await request.get(`/api/contacts/${contact.id}/activities`)
  ).json()) as unknown[]
  expect(list).toHaveLength(0)
  await expect
    .poll(
      async () =>
        ((await (await request.get(`/api/contacts/${contact.id}/activities`)).json()) as unknown[])
          .length,
    )
    .toBe(1)
})

test('[QB2] ticking a follow-up off shows at once, while the save is still out', async ({
  page,
  request,
}) => {
  const org = await makeOrg(request, unique('Tick Org'))
  const contact = await makeContact(request, unique('Tick Person'), org.id)
  const entry = await makeActivity(request, {
    contact_id: contact.id,
    description: unique('Send the quote'),
    follow_up_date: dayOffset(2),
  })
  await page.goto(`/contacts/${contact.id}`)
  await slowWrites(page)
  const chip = page.getByRole('button', { name: /Mark as done/ })
  await expect(chip).toBeVisible()
  await arm(page, 'click', `() => document.body.textContent.includes('Follow-up done')`)
  await chip.click()
  const ms = await elapsed(page)
  recordTiming('Ticking a follow-up shows done', ms)
  expect(ms).toBeLessThan(BUDGET_MS)
  const stored = (await (await request.get(`/api/contacts/${contact.id}/activities`)).json()) as {
    id: number
    done: boolean
  }[]
  expect(stored.find((e) => e.id === entry.id)?.done).toBe(false) // not saved yet
  await expect
    .poll(async () => {
      const rows = (await (await request.get(`/api/contacts/${contact.id}/activities`)).json()) as {
        id: number
        done: boolean
      }[]
      return rows.find((e) => e.id === entry.id)?.done
    })
    .toBe(true)
})

async function centre(locator: Locator) {
  const box = await locator.boundingBox()
  if (!box) throw new Error('Not on screen')
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
}

test.describe('the board', () => {
  test.use({ viewport: { width: 1440, height: 2400 } })

  test('[QB2] a card dropped on Won leaves the board and the totals change at once, while the save is still out', async ({
    page,
    request,
  }) => {
    const org = await makeOrg(request, unique('Drop Org'))
    const name = unique('Drop deal')
    const deal = await makeDeal(request, name, org.id, { value_cents: 1_000_000 })
    await page.goto('/pipeline')
    await slowWrites(page)
    const strip = page.getByRole('region', { name: 'Board totals' })
    const before = (await strip.textContent()) ?? ''
    const card = page.getByRole('button', { name: new RegExp(name) })
    const from = await centre(card)
    await page.mouse.move(from.x, from.y)
    await page.mouse.down()
    await page.mouse.move(from.x + 8, from.y + 8, { steps: 4 })
    const zone = page.getByText('Drop here to mark Won')
    await expect(zone).toBeVisible()
    const to = await centre(zone)
    await page.mouse.move(to.x, to.y, { steps: 25 })
    await page.waitForTimeout(150)
    await arm(
      page,
      'pointerup',
      `() => document.querySelector('[aria-label="Board totals"]').textContent !== ${JSON.stringify(before)}`,
    )
    await page.mouse.up()
    const ms = await elapsed(page)
    recordTiming('Dropping a card on Won changes the board', ms)
    expect(ms).toBeLessThan(BUDGET_MS)
    await expect(card).toHaveCount(0)
    // Still not saved: the move is held for a second.
    const stored = (await (await request.get(`/api/deals/${deal.id}`)).json()) as { stage: string }
    expect(stored.stage).toBe('New')
    await expect
      .poll(
        async () =>
          ((await (await request.get(`/api/deals/${deal.id}`)).json()) as { stage: string }).stage,
      )
      .toBe('Won')
  })
})
