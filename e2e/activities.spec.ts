import { fileURLToPath } from 'node:url'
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

const screen = (name: string) =>
  fileURLToPath(new URL(`../test-results/screens/${name}`, import.meta.url))

test.afterEach(async ({ request }) => cleanUp(request))

type Entry = {
  id: number
  kind: string
  type: string | null
  description: string
  follow_up_date: string | null
  done: boolean
  overdue: boolean
}
const timelineOf = async (
  request: import('@playwright/test').APIRequestContext,
  path: string,
): Promise<Entry[]> => (await (await request.get(`/api/${path}/activities`)).json()) as Entry[]

async function contactPage(
  page: import('@playwright/test').Page,
  request: import('@playwright/test').APIRequestContext,
) {
  const org = await makeOrg(request, unique('Log Org'))
  const contact = await makeContact(request, unique('Jo Logger'), org.id)
  await page.goto(`/contacts/${contact.id}`)
  const panel = page.getByRole('region', { name: 'Timeline' })
  return { org, contact, panel }
}

test('[TL4] [TL1] an empty timeline says so, and the text box already has focus', async ({
  page,
  request,
}) => {
  const { panel } = await contactPage(page, request)
  await expect(panel.getByText('Nothing logged yet. Log the first call.')).toBeVisible()
  await expect(panel.getByRole('textbox', { name: 'Description' })).toBeFocused()
  await page.screenshot({ path: screen('timeline-empty.png') })
})

test('[TL1] [A9] [F-ACT1] [F-ACT2] [F-ACT4] a call with a follow-up: one typed line and two clicks, and it shows at once', async ({
  page,
  request,
}) => {
  const { contact, panel } = await contactPage(page, request)
  const box = panel.getByRole('textbox', { name: 'Description' })
  // First call: choose Call once. After that it is remembered.
  await panel.getByRole('radio', { name: 'Call' }).click()
  await box.fill('Rang to confirm the order')
  await panel.getByRole('button', { name: 'Log', exact: true }).click()
  await expect(panel.locator('li[data-entry]')).toHaveCount(1)

  // The typed line, then two clicks: a preset and Log.
  await box.fill('Sam confirmed the budget')
  await panel.getByRole('button', { name: 'Tomorrow' }).click()
  await panel.getByRole('button', { name: 'Log', exact: true }).click()

  const newest = panel.locator('li[data-entry]').first()
  await expect(newest).toContainText('Sam confirmed the budget')
  await expect(newest).toContainText('Call')
  await expect(newest.getByRole('button', { name: /Follow up Tomorrow/ })).toBeVisible()
  // The form cleared itself, and the focus stayed in the box.
  await expect(box).toHaveValue('')
  await expect(box).toBeFocused()
  // The type used last is still chosen.
  await expect(panel.getByRole('radio', { name: 'Call' })).toHaveAttribute('aria-checked', 'true')

  await expect
    .poll(async () => (await timelineOf(request, `contacts/${contact.id}`)).length)
    .toBe(2)
  const saved = (await timelineOf(request, `contacts/${contact.id}`))[0]!
  expect(saved).toMatchObject({
    type: 'call',
    description: 'Sam confirmed the budget',
    follow_up_date: dayOffset(1),
    done: false,
  })
  await page.reload()
  await expect(panel.locator('li[data-entry]').first()).toContainText('Sam confirmed the budget')
  await page.screenshot({ path: screen('timeline-contact.png') })
})

test('[TL1] [F-ACT1] the keyboard alone works: type, Ctrl+Enter, and the type is remembered across pages', async ({
  page,
  request,
}) => {
  const { org, panel } = await contactPage(page, request)
  const box = panel.getByRole('textbox', { name: 'Description' })
  await expect(box).toBeFocused()
  await page.keyboard.type('Left a voicemail')
  await page.keyboard.press('ControlOrMeta+Enter')
  await expect(panel.locator('li[data-entry]').first()).toContainText('Left a voicemail')
  await expect(box).toBeFocused()

  await panel.getByRole('radio', { name: 'Email' }).click()
  await box.fill('Sent the price list')
  await box.press('ControlOrMeta+Enter')
  await expect(panel.locator('li[data-entry]').first()).toContainText('Email')

  // Another record's page starts on the type last used.
  const other = await makeContact(request, unique('Sam Other'), org.id)
  await page.goto(`/contacts/${other.id}`)
  await expect(
    page.getByRole('region', { name: 'Timeline' }).getByRole('radio', { name: 'Email' }),
  ).toHaveAttribute('aria-checked', 'true')
})

test('[F-ACT2] a description is needed and is limited to 2,000 characters', async ({
  page,
  request,
}) => {
  const { contact, panel } = await contactPage(page, request)
  await panel.getByRole('button', { name: 'Log', exact: true }).click()
  await expect(panel.getByText('Add a description.')).toBeVisible()
  await expect(panel.getByRole('textbox', { name: 'Description' })).toBeFocused()
  await panel.getByRole('textbox', { name: 'Description' }).fill('x'.repeat(2001))
  await panel.getByRole('button', { name: 'Log', exact: true }).click()
  await expect(panel.getByText('Use 2,000 characters or fewer.')).toBeVisible()
  expect(await timelineOf(request, `contacts/${contact.id}`)).toEqual([])
})

test('[F-ACT3] [F-ACT4] the time can be changed, and a follow-up date can be picked', async ({
  page,
  request,
}) => {
  const { contact, panel } = await contactPage(page, request)
  await panel.getByRole('textbox', { name: 'Description' }).fill('Met at the trade show')
  await panel.getByRole('button', { name: 'When: now (change)' }).click()
  await panel.getByLabel('When').fill('2026-11-20T09:15')
  await panel.getByLabel('Follow-up date').fill(dayOffset(10))
  await panel.getByRole('button', { name: 'Log', exact: true }).click()
  const entry = panel.locator('li[data-entry]').first()
  await expect(entry).toContainText('20 Nov 2026, 09:15')
  await expect(entry.getByRole('button', { name: /Follow up/ })).toBeVisible()
  await expect
    .poll(async () => (await timelineOf(request, `contacts/${contact.id}`))[0]?.follow_up_date)
    .toBe(dayOffset(10))
})

test('[F-ACT4] a preset can be cleared by clicking it again', async ({ page, request }) => {
  const { contact, panel } = await contactPage(page, request)
  await panel.getByRole('textbox', { name: 'Description' }).fill('No follow-up needed')
  const preset = panel.getByRole('button', { name: 'In 3 days' })
  await preset.click()
  await expect(preset).toHaveAttribute('aria-pressed', 'true')
  await expect(panel.getByLabel('Follow-up date')).toHaveValue(dayOffset(3))
  await preset.click()
  await expect(preset).toHaveAttribute('aria-pressed', 'false')
  await expect(panel.getByLabel('Follow-up date')).toHaveValue('')
  await panel.getByRole('button', { name: 'Log', exact: true }).click()
  await expect(panel.locator('li[data-entry]')).toHaveCount(1)
  await expect(panel.getByRole('button', { name: /Follow up/ })).toHaveCount(0)
  await expect
    .poll(async () => (await timelineOf(request, `contacts/${contact.id}`))[0]?.follow_up_date)
    .toBeNull()
})

test('[TL2] [A8] entries are newest first, with the type, and follow-up chips for open, overdue and done', async ({
  page,
  request,
}) => {
  const org = await makeOrg(request, unique('Chip Org'))
  const contact = await makeContact(request, unique('Jo Chips'), org.id)
  await makeActivity(request, {
    contact_id: contact.id,
    type: 'note',
    description: 'Oldest note',
    occurred_at: '2026-10-01T10:00:00Z',
  })
  await makeActivity(request, {
    contact_id: contact.id,
    type: 'email',
    description: 'Overdue email',
    occurred_at: '2026-11-01T10:00:00Z',
    follow_up_date: dayOffset(-4),
  })
  const done = await makeActivity(request, {
    contact_id: contact.id,
    type: 'call',
    description: 'Finished call',
    occurred_at: '2026-11-15T10:00:00Z',
    follow_up_date: dayOffset(-1),
  })
  await request.patch(`/api/activities/${done.id}`, { data: { done: true } })
  await makeActivity(request, {
    contact_id: contact.id,
    type: 'call',
    description: 'Open call',
    occurred_at: '2026-12-01T10:00:00Z',
    follow_up_date: dayOffset(2),
  })

  await page.goto(`/contacts/${contact.id}`)
  const panel = page.getByRole('region', { name: 'Timeline' })
  const entries = panel.locator('li[data-entry]')
  await expect(entries).toHaveCount(4)
  await expect(entries.locator('p')).toHaveText([
    'Open call',
    'Finished call',
    'Overdue email',
    'Oldest note',
  ])
  await expect(entries.nth(0)).toContainText('Call')
  await expect(entries.nth(2)).toContainText('Email')
  await expect(entries.nth(3)).toContainText('Note')

  const open = entries.nth(0).getByRole('button', { name: /Follow up/ })
  await expect(open).toContainText('Follow up In 2 days')
  await expect(open.locator('span').first()).toHaveCSS('background-color', 'rgb(15, 119, 153)')
  const overdue = entries.nth(2).getByRole('button', { name: /overdue/ })
  await expect(overdue).toContainText('4 days overdue')
  await expect(overdue.locator('span').first()).toHaveCSS('background-color', 'rgb(196, 58, 91)')
  const finished = entries.nth(1).getByRole('button', { name: /Follow-up done/ })
  await expect(finished.locator('svg')).toBeVisible()
  await expect(finished.locator('span').first()).toHaveCSS('background-color', 'rgb(6, 214, 160)')
  await page.screenshot({ path: screen('timeline-chips.png') })
})

test('[TL3] [A10] a follow-up is marked done from its chip, and open again with another click', async ({
  page,
  request,
}) => {
  const org = await makeOrg(request, unique('Tick Org'))
  const contact = await makeContact(request, unique('Jo Tick'), org.id)
  await makeActivity(request, {
    contact_id: contact.id,
    description: 'Send the contract',
    follow_up_date: dayOffset(1),
  })
  await page.goto(`/contacts/${contact.id}`)
  const entry = page.getByRole('region', { name: 'Timeline' }).locator('li[data-entry]').first()
  await entry.getByRole('button', { name: /Mark as done/ }).click()
  await expect(entry.getByRole('button', { name: /Follow-up done/ })).toBeVisible()
  await expect
    .poll(async () => (await timelineOf(request, `contacts/${contact.id}`))[0]?.done)
    .toBe(true)
  await page.reload()
  await expect(entry.getByRole('button', { name: /Follow-up done/ })).toBeVisible()
  await entry.getByRole('button', { name: /Mark as not done/ }).click()
  await expect(entry.getByRole('button', { name: /Follow up Tomorrow/ })).toBeVisible()
  await expect
    .poll(async () => (await timelineOf(request, `contacts/${contact.id}`))[0]?.done)
    .toBe(false)
})

test('[TL3] [A10] Edit changes an entry in place and it survives a reload; Escape cancels', async ({
  page,
  request,
}) => {
  const org = await makeOrg(request, unique('Edit Act Org'))
  const contact = await makeContact(request, unique('Jo Edit'), org.id)
  await makeActivity(request, { contact_id: contact.id, type: 'note', description: 'First draft' })
  await page.goto(`/contacts/${contact.id}`)
  const panel = page.getByRole('region', { name: 'Timeline' })
  const entry = panel.locator('li[data-entry]').first()

  await entry.getByRole('button', { name: 'Edit note' }).click()
  const form = panel.getByRole('form', { name: 'Edit entry' })
  await expect(form.getByRole('textbox', { name: 'Description' })).toHaveValue('First draft')
  await expect(form.getByRole('textbox', { name: 'Description' })).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(form).toBeHidden()
  await expect(entry).toContainText('First draft')

  await entry.getByRole('button', { name: 'Edit note' }).click()
  await form.getByRole('textbox', { name: 'Description' }).fill('Second draft')
  await form.getByRole('radio', { name: 'Call' }).click()
  await form.getByRole('button', { name: 'Tomorrow' }).click()
  await form.getByRole('button', { name: 'Save' }).click()
  await expect(entry).toContainText('Second draft')
  await expect(entry).toContainText('Call')
  await expect(entry.getByRole('button', { name: /Follow up Tomorrow/ })).toBeVisible()
  await page.reload()
  await expect(panel.locator('li[data-entry]').first()).toContainText('Second draft')
  expect((await timelineOf(request, `contacts/${contact.id}`))[0]).toMatchObject({
    type: 'call',
    description: 'Second draft',
    follow_up_date: dayOffset(1),
  })
})

test('[TL3] [A10] [R3] Delete asks first, then archives the entry', async ({ page, request }) => {
  const org = await makeOrg(request, unique('Del Act Org'))
  const contact = await makeContact(request, unique('Jo Delete'), org.id)
  await makeActivity(request, { contact_id: contact.id, description: 'Keep me' })
  await makeActivity(request, { contact_id: contact.id, description: 'Remove me' })
  await page.goto(`/contacts/${contact.id}`)
  const panel = page.getByRole('region', { name: 'Timeline' })
  const doomed = panel.locator('li[data-entry]', { hasText: 'Remove me' })
  await doomed.getByRole('button', { name: 'Delete note' }).click()
  await doomed.getByRole('button', { name: 'Cancel' }).click()
  await expect(doomed).toBeVisible()
  await doomed.getByRole('button', { name: 'Delete note' }).click()
  await expect(doomed.getByText('Delete this entry? It will be archived.')).toBeVisible()
  await doomed.getByRole('button', { name: 'Delete', exact: true }).click()
  await expect(page.getByText('Deleted the entry.', { exact: true })).toBeVisible()
  await expect(panel.locator('li[data-entry]')).toHaveCount(1)
  await page.reload()
  await expect(panel.locator('li[data-entry]')).toHaveCount(1)
  await expect(panel).toContainText('Keep me')
  expect((await timelineOf(request, `contacts/${contact.id}`)).map((e) => e.description)).toEqual([
    'Keep me',
  ])
})

test('[TL2] [A8] [DP1] a stage change adds a quiet system entry that cannot be edited or deleted', async ({
  page,
  request,
}) => {
  const org = await makeOrg(request, unique('Stage Log Org'))
  const deal = await makeDeal(request, unique('Stage log deal'), org.id)
  await makeActivity(request, { deal_id: deal.id, type: 'call', description: 'Intro call' })
  await page.goto(`/deals/${deal.id}`)
  const panel = page.getByRole('region', { name: 'Timeline' })
  await expect(panel.getByRole('textbox', { name: 'Description' })).toBeFocused()

  await page.getByRole('list', { name: 'Stage' }).getByRole('button', { name: 'Proposal' }).click()
  await expect(page.getByText('Moved to Proposal.', { exact: true })).toBeVisible()
  const system = panel.getByText('Moved from New to Proposal')
  await expect(system).toBeVisible()
  const systemRow = panel.locator('li', { hasText: 'Moved from New to Proposal' })
  await expect(systemRow.getByRole('button')).toHaveCount(0)
  await expect(systemRow).not.toHaveAttribute('data-entry', /.*/)
  // Newest first: the move sits above the call.
  await expect(panel.locator('ol > li').first()).toContainText('Moved from New to Proposal')

  await page.getByRole('button', { name: 'Won', exact: true }).click()
  await expect(panel.getByText('Moved from Proposal to Won')).toBeVisible()
  await page.screenshot({ path: screen('timeline-deal.png') })
  const entries = await timelineOf(request, `deals/${deal.id}`)
  expect(entries.map((e) => e.description)).toEqual([
    'Moved from Proposal to Won',
    'Moved from New to Proposal',
    'Intro call',
  ])
  expect(entries[0]).toMatchObject({ kind: 'stage_change', type: null })
})

test('[TL1] [A9] logging on a deal ties the entry to the deal', async ({ page, request }) => {
  const org = await makeOrg(request, unique('Deal Log Org'))
  const deal = await makeDeal(request, unique('Deal to log'), org.id)
  await page.goto(`/deals/${deal.id}`)
  const panel = page.getByRole('region', { name: 'Timeline' })
  await expect(panel.getByRole('textbox', { name: 'Description' })).toBeFocused()
  await page.keyboard.type('Sent the proposal')
  await page.keyboard.press('ControlOrMeta+Enter')
  await expect(panel.locator('li[data-entry]').first()).toContainText('Sent the proposal')
  await expect
    .poll(async () => (await timelineOf(request, `deals/${deal.id}`))[0]?.description)
    .toBe('Sent the proposal')
})

test('[O1] [A8] the organization page shows everything on its contacts and deals, with links, and no log form', async ({
  page,
  request,
}) => {
  const org = await makeOrg(request, unique('Wide Org'))
  const contact = await makeContact(request, unique('Jo Wide'), org.id)
  const deal = await makeDeal(request, unique('Wide deal'), org.id)
  const elsewhere = await makeContact(request, unique('Not Ours'), null)
  await makeActivity(request, {
    contact_id: contact.id,
    description: 'On the contact',
    occurred_at: '2026-11-01T10:00:00Z',
  })
  await makeActivity(request, {
    deal_id: deal.id,
    description: 'On the deal',
    occurred_at: '2026-11-02T10:00:00Z',
  })
  await makeActivity(request, { contact_id: elsewhere.id, description: 'Belongs elsewhere' })

  await page.goto(`/organizations/${org.id}`)
  const panel = page.getByRole('region', { name: 'Activity' })
  await expect(panel.locator('li[data-entry]')).toHaveCount(2)
  await expect(panel.locator('li[data-entry] p')).toHaveText(['On the deal', 'On the contact'])
  await expect(panel.getByRole('link', { name: contact.name })).toHaveAttribute(
    'href',
    `/contacts/${contact.id}`,
  )
  await expect(panel.getByRole('link', { name: deal.name })).toHaveAttribute(
    'href',
    `/deals/${deal.id}`,
  )
  await expect(panel.getByRole('form', { name: 'Log an activity' })).toHaveCount(0)
  await expect(page.getByText('Belongs elsewhere')).toHaveCount(0)
  await page.screenshot({ path: screen('timeline-organization.png') })
})

test('[R3] [TL2] archiving a contact removes its entries from the organization page', async ({
  page,
  request,
}) => {
  const org = await makeOrg(request, unique('Cascade Org'))
  const contact = await makeContact(request, unique('Jo Cascade'), org.id)
  await makeActivity(request, { contact_id: contact.id, description: 'Soon gone' })
  await page.goto(`/organizations/${org.id}`)
  await expect(page.getByText('Soon gone')).toBeVisible()
  expect((await request.delete(`/api/contacts/${contact.id}`)).status()).toBe(200)
  await page.reload()
  await expect(page.getByText('Soon gone')).toHaveCount(0)
  await expect(page.getByText('Nothing logged yet.')).toBeVisible()
})
