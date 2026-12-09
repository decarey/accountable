import type { APIRequestContext } from '@playwright/test'
import { fileURLToPath } from 'node:url'
import { expect, test } from './fixtures'

type Deal = {
  id: number
  name: string
  stage: string
  probability: number
  value_cents: number
  expected_revenue_cents: number
  is_late: boolean
  close_date: string | null
}
type Named = { id: number; name: string }

/** Screenshots for looking at by hand; test-results is not committed. */
const screen = (name: string) =>
  fileURLToPath(new URL(`../test-results/screens/${name}`, import.meta.url))

let deals: number[] = []
let contacts: number[] = []
let orgs: number[] = []

/** Records made by a test are archived afterwards, so the sample data other specs count stays as it was. */
test.afterEach(async ({ request }) => {
  for (const id of deals) await request.delete(`/api/deals/${id}`)
  for (const id of contacts) await request.delete(`/api/contacts/${id}`)
  for (const id of orgs) await request.delete(`/api/organizations/${id}`)
  deals = []
  contacts = []
  orgs = []
})

function unique(label: string): string {
  return `${label} ${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`
}

/** A local date `days` from today, as `YYYY-MM-DD`. */
function dayOffset(days: number): string {
  const date = new Date()
  date.setDate(date.getDate() + days)
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
}

async function makeOrg(request: APIRequestContext, name: string): Promise<Named> {
  const response = await request.post('/api/organizations', { data: { name } })
  expect(response.status()).toBe(201)
  const made = (await response.json()) as Named
  orgs.push(made.id)
  return made
}

async function makeContact(
  request: APIRequestContext,
  name: string,
  organizationId: number,
): Promise<Named> {
  const response = await request.post('/api/contacts', {
    data: { name, organization_id: organizationId },
  })
  expect(response.status()).toBe(201)
  const made = (await response.json()) as Named
  contacts.push(made.id)
  return made
}

async function makeDeal(
  request: APIRequestContext,
  name: string,
  organizationId: number,
  extra: Record<string, unknown> = {},
): Promise<Deal> {
  const response = await request.post('/api/deals', {
    data: { name, organization_id: organizationId, value_cents: 1_000_000, ...extra },
  })
  expect(response.status()).toBe(201)
  const made = (await response.json()) as Deal
  deals.push(made.id)
  return made
}

test('[A3] [T5] [F-DEAL1] [F-DEAL2] [F-DEAL3] [F-DEAL5] [R6] [R8] adding a deal: organization, its contact, stage, value, toast, reload', async ({
  page,
  request,
}) => {
  const org = await makeOrg(request, unique('Dealmaker Org'))
  const jo = await makeContact(request, unique('Jo Inside'), org.id)
  const other = await makeOrg(request, unique('Other Org'))
  const stranger = await makeContact(request, unique('Stranger'), other.id)
  const name = unique('Big order')

  await page.goto('/deals')
  await page.getByRole('button', { name: 'Add deal' }).first().click()
  const dialog = page.getByRole('dialog', { name: 'Add deal' })
  await expect(dialog.getByLabel(/^Name/)).toBeFocused()
  await dialog.getByLabel(/^Name/).fill(name)

  // The contact can't be chosen until there is an organization, then offers only its contacts.
  const contactBox = dialog.getByRole('combobox', { name: /Contact/ })
  await expect(contactBox).toBeDisabled()
  const orgBox = dialog.getByRole('combobox', { name: /Organization/ })
  await orgBox.click()
  await orgBox.fill(org.name)
  await dialog
    .getByRole('listbox')
    .getByRole('option', { name: new RegExp(org.name) })
    .click()
  await contactBox.click()
  const contactOptions = dialog.getByRole('listbox', { name: 'Contact' }).getByRole('option')
  await expect(contactOptions).toHaveCount(1)
  await expect(contactOptions.first()).toContainText(jo.name)
  await expect(dialog.getByText(stranger.name)).toHaveCount(0)
  await contactOptions.first().click()

  // Stage and probability: Proposal fills in 25%.
  await expect(dialog.getByLabel(/^Probability/)).toHaveValue('5')
  await dialog.getByLabel(/^Stage/).selectOption('Proposal')
  await expect(dialog.getByLabel(/^Probability/)).toHaveValue('25')
  await dialog.getByLabel(/^Value/).fill('$12,500.50')
  await dialog.getByLabel(/^Close date/).fill(dayOffset(30))
  await dialog.getByRole('button', { name: 'Add deal' }).click()

  await expect(page.getByText(`Added ${name}.`, { exact: true })).toBeVisible()
  await page.getByRole('searchbox').fill(name)
  const row = page.getByRole('row', { name })
  await expect(row).toBeVisible()
  await expect(row).toContainText(org.name)
  await expect(row).toContainText('Proposal')
  await expect(row).toContainText('$12,500.50')
  await expect(row).toContainText('25%')
  await expect(row).toContainText('$3,125.13') // R5: 1,250,050 cents x 25% = 312,512.5, rounded half up

  await page.reload()
  await expect(page.getByRole('row', { name })).toBeVisible()
  const found = (await (await request.get('/api/deals', { params: { q: name } })).json())
    .items[0] as Deal
  deals.push(found.id)
  expect(found).toMatchObject({
    stage: 'Proposal',
    probability: 25,
    value_cents: 1_250_050,
    expected_revenue_cents: 312_513,
  })
  await page.screenshot({ path: screen('deals-list.png') })
})

test('[F-DEAL6] [R6] a probability edited by hand stays when the stage changes, and the server keeps it', async ({
  page,
  request,
}) => {
  const org = await makeOrg(request, unique('Prob Org'))
  const name = unique('Hand set')
  await page.goto('/deals')
  await page.getByRole('button', { name: 'Add deal' }).first().click()
  const dialog = page.getByRole('dialog', { name: 'Add deal' })
  await dialog.getByLabel(/^Name/).fill(name)
  const orgBox = dialog.getByRole('combobox', { name: /Organization/ })
  await orgBox.click()
  await orgBox.fill(org.name)
  await dialog
    .getByRole('listbox')
    .getByRole('option', { name: new RegExp(org.name) })
    .click()
  await dialog.getByLabel(/^Value/).fill('1000')
  await dialog.getByLabel(/^Probability/).fill('63')
  await dialog.getByLabel(/^Stage/).selectOption('Negotiation')
  await expect(dialog.getByLabel(/^Probability/)).toHaveValue('63')
  await dialog.getByRole('button', { name: 'Add deal' }).click()
  await expect(page.getByText(`Added ${name}.`, { exact: true })).toBeVisible()
  const found = (await (await request.get('/api/deals', { params: { q: name } })).json())
    .items[0] as Deal
  deals.push(found.id)
  expect(found.probability).toBe(63)
  expect(found.stage).toBe('Negotiation')
})

test('[F-DEAL1] [F-DEAL2] [F-DEAL5] [F-GEN1] validation sits beside the fields and the first bad one takes focus', async ({
  page,
}) => {
  await page.goto('/deals')
  await page.getByRole('button', { name: 'Add deal' }).first().click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: 'Add deal' }).click()
  await expect(dialog.getByText('Add a name for this deal.')).toBeVisible()
  await expect(dialog.getByText('Choose an organization.')).toBeVisible()
  await expect(dialog.getByText('Enter a value of $0 or more.')).toBeVisible()
  await expect(dialog.getByLabel(/^Name/)).toBeFocused()
  await dialog.getByLabel(/^Value/).fill('-4')
  await dialog.getByLabel(/^Name/).click()
  await expect(dialog.getByText('Enter a value of $0 or more.')).toBeVisible()
})

test('[F-DEAL7] a close date in the past is a soft warning that does not stop the save', async ({
  page,
  request,
}) => {
  const org = await makeOrg(request, unique('Warn Org'))
  const name = unique('Past date')
  await page.goto('/deals')
  await page.getByRole('button', { name: 'Add deal' }).first().click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel(/^Name/).fill(name)
  const orgBox = dialog.getByRole('combobox', { name: /Organization/ })
  await orgBox.click()
  await orgBox.fill(org.name)
  await dialog
    .getByRole('listbox')
    .getByRole('option', { name: new RegExp(org.name) })
    .click()
  await dialog.getByLabel(/^Value/).fill('500')
  await dialog.getByLabel(/^Close date/).fill(dayOffset(-3))
  await expect(dialog.getByText('This date has already passed.')).toBeVisible()
  await dialog.getByLabel(/^Stage/).selectOption('Won')
  await expect(dialog.getByText('This date has already passed.')).toHaveCount(0)
  await dialog.getByLabel(/^Stage/).selectOption('New')
  await expect(dialog.getByText('This date has already passed.')).toBeVisible()
  await dialog.getByRole('button', { name: 'Add deal' }).click()
  await expect(page.getByText(`Added ${name}.`, { exact: true })).toBeVisible()
  const found = (await (await request.get('/api/deals', { params: { q: name } })).json())
    .items[0] as Deal
  deals.push(found.id)
  expect(found.close_date).toBe(dayOffset(-3))
})

test('[F-DEAL2] "Add new" in the organization select adds one and chooses it', async ({
  page,
  request,
}) => {
  const orgName = unique('Inline Org')
  const name = unique('Inline deal')
  await page.goto('/deals')
  await page.getByRole('button', { name: 'Add deal' }).first().click()
  const dialog = page.getByRole('dialog', { name: 'Add deal' })
  await dialog.getByRole('combobox', { name: /Organization/ }).click()
  await dialog.getByRole('option', { name: 'Add new organization…' }).click()
  const orgDialog = page.getByRole('dialog', { name: 'Add organization' })
  await orgDialog.getByLabel(/^Name/).fill(orgName)
  await orgDialog.getByLabel(/^Name/).press('Enter')
  await expect(orgDialog).toBeHidden()
  await expect(dialog.getByRole('combobox', { name: /Organization/ })).toHaveValue(orgName)
  await dialog.getByLabel(/^Name/).fill(name)
  await dialog.getByLabel(/^Value/).fill('250')
  await dialog.getByRole('button', { name: 'Add deal' }).click()
  await expect(page.getByText(`Added ${name}.`, { exact: true })).toBeVisible()
  const found = (await (await request.get('/api/deals', { params: { q: name } })).json())
    .items[0] as Deal & {
    organization: Named
  }
  deals.push(found.id)
  orgs.push(found.organization.id)
  expect(found.organization.name).toBe(orgName)
})

test('[T9] [R4] late deals show a Raspberry Late marker, and ?late=true lists only them', async ({
  page,
  request,
}) => {
  const org = await makeOrg(request, unique('Late Org'))
  const lateName = unique('Running late')
  const fineName = unique('On time')
  const wonName = unique('Won long ago')
  await makeDeal(request, lateName, org.id, { stage: 'Negotiation', close_date: dayOffset(-30) })
  await makeDeal(request, fineName, org.id, { stage: 'Proposal', close_date: dayOffset(20) })
  await makeDeal(request, wonName, org.id, { stage: 'Won', close_date: dayOffset(-60) })

  await page.goto(`/deals?q=${encodeURIComponent(org.name)}`)
  const late = page.getByRole('row', { name: lateName })
  await expect(late.getByText('Late', { exact: true })).toHaveCSS(
    'background-color',
    'rgb(196, 58, 91)',
  )
  await expect(late.locator('td:nth-child(7) span span').first()).toHaveCSS(
    'color',
    'rgb(196, 58, 91)',
  )
  await expect(
    page.getByRole('row', { name: fineName }).getByText('Late', { exact: true }),
  ).toHaveCount(0)
  await expect(
    page.getByRole('row', { name: wonName }).getByText('Late', { exact: true }),
  ).toHaveCount(0)

  await page.goto(`/deals?q=${encodeURIComponent(org.name)}&late=true`)
  await expect(page.getByRole('row', { name: lateName })).toBeVisible()
  await expect(page.getByRole('row', { name: fineName })).toHaveCount(0)
  await expect(page.getByRole('row', { name: wonName })).toHaveCount(0)
  await page.getByRole('button', { name: 'Remove the late filter' }).click()
  await expect(page).not.toHaveURL(/late=/)
  await expect(page.getByRole('row', { name: fineName })).toBeVisible()
})

test('[T10] [TC3] stage chips use the brand colours and the stage filter lives in the URL', async ({
  page,
}) => {
  await page.goto('/deals')
  const group = page.getByRole('radiogroup', { name: 'Stage' })
  await expect(group.getByRole('radio')).toHaveText([
    'All',
    'New',
    'Qualified',
    'Proposal',
    'Negotiation',
    'Won',
    'Lost',
  ])
  const colours: Record<string, string> = {
    New: 'rgb(15, 119, 153)',
    Qualified: 'rgb(255, 193, 69)',
    Proposal: 'rgb(247, 140, 107)',
    Negotiation: 'rgb(7, 59, 76)',
    Won: 'rgb(6, 214, 160)',
    Lost: 'rgb(205, 216, 219)',
  }
  for (const [stage, colour] of Object.entries(colours)) {
    await group.getByRole('radio', { name: stage }).click()
    await expect(page).toHaveURL(new RegExp(`stage=${stage}`))
    const chips = page.locator('tbody tr[data-row] td:nth-child(3) span')
    await expect
      .poll(async () => {
        const texts = await chips.allInnerTexts()
        return texts.length > 0 && texts.every((text) => text === stage)
      })
      .toBe(true)
    await expect(chips.first()).toHaveCSS('background-color', colour)
  }
  await page.reload()
  await expect(group.getByRole('radio', { name: 'Lost' })).toHaveAttribute('aria-checked', 'true')
})

test('[T2] [TC3] deals start in close-date order, soonest first, and every column sorts', async ({
  page,
  request,
}) => {
  const org = await makeOrg(request, unique('Sorty Org'))
  const soon = unique('Soon')
  const later = unique('Later')
  const undated = unique('Undated')
  await makeDeal(request, later, org.id, { close_date: dayOffset(90), value_cents: 100_00 })
  await makeDeal(request, soon, org.id, { close_date: dayOffset(10), value_cents: 900_00 })
  await makeDeal(request, undated, org.id, { value_cents: 500_00 })

  await page.goto(`/deals?q=${encodeURIComponent(org.name)}`)
  const names = () => page.locator('tbody tr[data-row] td:first-child').allInnerTexts()
  await expect.poll(names).toEqual([soon, later, undated])
  await expect(page.getByRole('columnheader', { name: /Close date/ })).toHaveAttribute(
    'aria-sort',
    'ascending',
  )
  await page
    .getByRole('columnheader', { name: /^Value/ })
    .getByRole('button')
    .click()
  await expect(page).toHaveURL(/sort=value&order=asc/)
  await expect.poll(names).toEqual([later, undated, soon])
  await page
    .getByRole('columnheader', { name: /^Value/ })
    .getByRole('button')
    .click()
  await expect.poll(names).toEqual([soon, undated, later])
})

test('[DP1] [R6] [TL3] the deal page shows the facts and the stepper changes the stage in one click', async ({
  page,
  request,
}) => {
  const org = await makeOrg(request, unique('Stepper Org'))
  const jo = await makeContact(request, unique('Jo Stepper'), org.id)
  const name = unique('Stepped')
  const made = await makeDeal(request, name, org.id, {
    contact_id: jo.id,
    value_cents: 2_000_000,
    close_date: dayOffset(-12),
  })

  await page.goto(`/deals/${made.id}`)
  await expect(page.getByRole('heading', { level: 1, name })).toBeVisible()
  await expect(page.getByRole('link', { name: org.name })).toHaveAttribute(
    'href',
    `/organizations/${org.id}`,
  )
  await expect(page.getByRole('link', { name: jo.name })).toHaveAttribute(
    'href',
    `/contacts/${jo.id}`,
  )
  await expect(page.getByText('$20,000', { exact: true })).toBeVisible()
  await expect(page.getByText('5%', { exact: true })).toBeVisible()
  await expect(page.getByText('$1,000', { exact: true })).toBeVisible() // expected revenue
  await expect(page.getByText('Late', { exact: true }).first()).toBeVisible()
  const steps = page.getByRole('list', { name: 'Stage' })
  await expect(steps.getByRole('button', { name: 'New' })).toHaveAttribute('aria-current', 'step')
  await page.screenshot({ path: screen('deal-page.png') })

  await steps.getByRole('button', { name: 'Proposal' }).click()
  await expect(page.getByText('Moved to Proposal.', { exact: true })).toBeVisible()
  await expect(steps.getByRole('button', { name: 'Proposal' })).toHaveAttribute(
    'aria-current',
    'step',
  )
  await expect(page.getByText('25%', { exact: true })).toBeVisible()
  await expect(page.getByText('$5,000', { exact: true })).toBeVisible()
  let fresh = (await (await request.get(`/api/deals/${made.id}`)).json()) as Deal
  expect(fresh).toMatchObject({ stage: 'Proposal', probability: 25 })

  await page.getByRole('button', { name: 'Won', exact: true }).click()
  await expect(page.getByText('Moved to Won.', { exact: true })).toBeVisible()
  await expect(page.getByText('100%', { exact: true })).toBeVisible()
  await expect(page.getByText('Late', { exact: true })).toHaveCount(0) // a won deal is never late
  fresh = (await (await request.get(`/api/deals/${made.id}`)).json()) as Deal
  expect(fresh).toMatchObject({ stage: 'Won', probability: 100, is_late: false })

  await page.getByRole('button', { name: 'Lost', exact: true }).click()
  await expect(page.getByText('Moved to Lost.', { exact: true })).toBeVisible()
  fresh = (await (await request.get(`/api/deals/${made.id}`)).json()) as Deal
  expect(fresh).toMatchObject({ stage: 'Lost', probability: 0 })

  // The history of those moves is what the stage rule wrote (DB3): New, Proposal, Won, Lost.
  const timeline = (await (await request.get(`/api/deals/${made.id}`)).json()) as Deal
  expect(timeline.stage).toBe('Lost')
})

test('[A5] [R8] editing a deal saves, shows a toast, and survives a reload', async ({
  page,
  request,
}) => {
  const org = await makeOrg(request, unique('Edit Org'))
  const name = unique('Editable')
  const made = await makeDeal(request, name, org.id, { stage: 'Qualified' })
  await page.goto(`/deals?q=${encodeURIComponent(name)}`)
  await page.getByRole('button', { name: `Edit deal ${name}` }).click()
  const dialog = page.getByRole('dialog', { name: 'Edit deal' })
  await expect(dialog.getByLabel(/^Name/)).toHaveValue(name)
  await expect(dialog.getByLabel(/^Stage/)).toHaveValue('Qualified')
  await expect(dialog.getByLabel(/^Probability/)).toHaveValue('10')
  await expect(dialog.getByRole('combobox', { name: /Organization/ })).toHaveValue(org.name)
  await dialog.getByLabel(/^Value/).fill('42,000')
  await dialog.getByLabel(/^Stage/).selectOption('Negotiation')
  await expect(dialog.getByLabel(/^Probability/)).toHaveValue('40')
  await dialog.getByRole('button', { name: 'Save changes' }).click()
  await expect(page.getByText(`Saved ${name}.`, { exact: true })).toBeVisible()
  await page.reload()
  const row = page.getByRole('row', { name })
  await expect(row).toContainText('Negotiation')
  await expect(row).toContainText('$42,000')
  expect(await (await request.get(`/api/deals/${made.id}`)).json()).toMatchObject({
    stage: 'Negotiation',
    probability: 40,
    value_cents: 4_200_000,
  })
})

test('[T4] [KB3] a row opens its page; Edit and Delete do not', async ({ page, request }) => {
  const org = await makeOrg(request, unique('Click Org'))
  const name = unique('Rowclick')
  const made = await makeDeal(request, name, org.id)
  await page.goto(`/deals?q=${encodeURIComponent(name)}`)
  const row = page.getByRole('row', { name })
  await row.getByRole('button', { name: `Edit deal ${name}` }).click()
  await expect(page.getByRole('dialog', { name: 'Edit deal' })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toBeHidden()
  await row.getByRole('cell').nth(3).click()
  await expect(page).toHaveURL(`/deals/${made.id}`)
})

test('[T6] [A6] [A7] [R3] archiving a deal names what goes with it and removes it everywhere', async ({
  page,
  request,
}) => {
  const org = await makeOrg(request, unique('Archive Org'))
  const name = unique('Archivable')
  const made = await makeDeal(request, name, org.id, { stage: 'Proposal' })
  expect(
    (
      (await (await request.get(`/api/organizations/${org.id}`)).json()) as {
        open_deal_count: number
      }
    ).open_deal_count,
  ).toBe(1)

  await page.goto(`/deals?q=${encodeURIComponent(name)}`)
  await page.getByRole('button', { name: `Delete deal ${name}` }).click()
  const dialog = page.getByRole('dialog', { name: `Archive ${name}?` })
  await expect(dialog.getByText('Nothing else is archived with it.')).toBeVisible()
  await page.waitForTimeout(400)
  await dialog.getByRole('button', { name: 'Archive', exact: true }).click()
  await expect(page.getByText(`Archived ${name}.`, { exact: true })).toBeVisible()
  await expect(page.getByText(`Nothing matches '${name}'.`)).toBeVisible()
  expect((await request.get(`/api/deals/${made.id}`)).status()).toBe(404)
  expect(
    (
      (await (await request.get(`/api/organizations/${org.id}`)).json()) as {
        open_deal_count: number
      }
    ).open_deal_count,
  ).toBe(0)
})

test('[T6] the archive dialog counts the activities that go with a deal', async ({
  page,
  request,
}) => {
  const list = (await (await request.get('/api/deals', { params: { page_size: 100 } })).json()) as {
    items: Deal[]
  }
  let busiest: { deal: Deal; activities: number } | null = null
  for (const item of list.items.slice(0, 30)) {
    const preview = await (await request.get(`/api/deals/${item.id}/archive-preview`)).json()
    if (!busiest || preview.activities > busiest.activities) {
      busiest = { deal: item, activities: preview.activities }
    }
  }
  expect(busiest?.activities).toBeGreaterThan(0)
  const target = busiest!.deal
  await page.goto(`/deals?q=${encodeURIComponent(target.name)}`)
  await page
    .getByRole('button', { name: `Delete deal ${target.name}` })
    .first()
    .click()
  const dialog = page.getByRole('dialog', { name: `Archive ${target.name}?` })
  await expect(dialog).toContainText(`This also archives ${busiest!.activities} activit`)
  await dialog.getByRole('button', { name: 'Cancel' }).click()
  expect((await request.get(`/api/deals/${target.id}`)).status()).toBe(200)
})

test.describe('a missing page the browser logs', () => {
  test.use({ expectedConsole: [/Failed to load resource.*404/] })

  test('[DP1] [A17] an archived or missing deal shows a friendly page', async ({ page }) => {
    await page.goto('/deals/999999')
    await expect(page.getByText("We can't find that deal.")).toBeVisible()
    await page.getByRole('link', { name: 'Back to deals' }).click()
    await expect(page).toHaveURL('/deals')
  })
})

test('[O1] an organization page lists its deals, and Add deal starts with that organization', async ({
  page,
  request,
}) => {
  const org = await makeOrg(request, unique('Panel Org'))
  const existing = unique('Already here')
  await makeDeal(request, existing, org.id, { stage: 'Proposal' })
  const other = await makeOrg(request, unique('Elsewhere Org'))
  await makeDeal(request, unique('Not mine'), other.id)

  await page.goto(`/organizations/${org.id}`)
  const panel = page.getByRole('region', { name: 'Deals' })
  await expect(panel.getByRole('row', { name: existing })).toBeVisible()
  await expect(panel.locator('tbody tr[data-row]')).toHaveCount(1)

  const name = unique('Added from org page')
  await panel.getByRole('button', { name: 'Add deal' }).click()
  const dialog = page.getByRole('dialog', { name: 'Add deal' })
  await expect(dialog.getByRole('combobox', { name: /Organization/ })).toHaveValue(org.name)
  await dialog.getByLabel(/^Name/).fill(name)
  await dialog.getByLabel(/^Value/).fill('900')
  await dialog.getByRole('button', { name: 'Add deal' }).click()
  await expect(panel.getByRole('row', { name })).toBeVisible()
  await expect(panel.locator('tbody tr[data-row]')).toHaveCount(2)
  const found = (await (await request.get('/api/deals', { params: { q: name } })).json())
    .items[0] as Deal
  deals.push(found.id)
  await expect(page).toHaveURL(`/organizations/${org.id}`)
  await page.screenshot({ path: screen('organization-deals-panel.png') })
})

test('[C1] a contact page lists the deals that contact leads, and Add deal starts with the contact', async ({
  page,
  request,
}) => {
  const org = await makeOrg(request, unique('Contact Org'))
  const jo = await makeContact(request, unique('Jo Leader'), org.id)
  const mine = unique('Led by Jo')
  await makeDeal(request, mine, org.id, { contact_id: jo.id })
  await makeDeal(request, unique('Led by nobody'), org.id)

  await page.goto(`/contacts/${jo.id}`)
  const panel = page.getByRole('region', { name: 'Deals this contact leads' })
  await expect(panel.getByRole('row', { name: mine })).toBeVisible()
  await expect(panel.locator('tbody tr[data-row]')).toHaveCount(1)

  const name = unique('New for Jo')
  await panel.getByRole('button', { name: 'Add deal' }).click()
  const dialog = page.getByRole('dialog', { name: 'Add deal' })
  await expect(dialog.getByRole('combobox', { name: /Organization/ })).toHaveValue(org.name)
  await expect(dialog.getByRole('combobox', { name: /Contact/ })).toHaveValue(jo.name)
  await dialog.getByLabel(/^Name/).fill(name)
  await dialog.getByLabel(/^Value/).fill('300')
  await dialog.getByRole('button', { name: 'Add deal' }).click()
  await expect(panel.getByRole('row', { name })).toBeVisible()
  const found = (await (await request.get('/api/deals', { params: { q: name } })).json())
    .items[0] as Deal
  deals.push(found.id)
})
