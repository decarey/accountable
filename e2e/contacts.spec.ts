import type { APIRequestContext } from '@playwright/test'
import { fileURLToPath } from 'node:url'
import { expect, test } from './fixtures'

type Contact = { id: number; name: string }
type Org = { id: number; name: string; contact_count: number }

/** Screenshots for looking at by hand; test-results is not committed. */
const screen = (name: string) =>
  fileURLToPath(new URL(`../test-results/screens/${name}`, import.meta.url))

let contacts: number[] = []
let orgs: number[] = []

/** Records made by a test are archived afterwards, so the sample data other specs count stays as it was. */
test.afterEach(async ({ request }) => {
  for (const id of contacts) await request.delete(`/api/contacts/${id}`)
  for (const id of orgs) await request.delete(`/api/organizations/${id}`)
  contacts = []
  orgs = []
})

function unique(label: string): string {
  return `${label} ${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`
}

async function makeContact(
  request: APIRequestContext,
  name: string,
  extra: Record<string, unknown> = {},
): Promise<Contact> {
  const response = await request.post('/api/contacts', { data: { name, ...extra } })
  expect(response.status()).toBe(201)
  const made = (await response.json()) as Contact
  contacts.push(made.id)
  return made
}

async function makeOrg(request: APIRequestContext, name: string): Promise<Org> {
  const response = await request.post('/api/organizations', { data: { name } })
  expect(response.status()).toBe(201)
  const made = (await response.json()) as Org
  orgs.push(made.id)
  return made
}

test('[A3] [T5] [F-CON5] [R8] adding a contact: dialog, organization search, toast, survives a reload', async ({
  page,
  request,
}) => {
  const name = unique('Casey')
  await page.goto('/contacts')
  await page.getByRole('button', { name: 'Add contact' }).first().click()
  const dialog = page.getByRole('dialog', { name: 'Add contact' })
  await expect(dialog.getByLabel(/^Name/)).toBeFocused()
  await expect(dialog.getByLabel(/^Status/)).toHaveValue('lead')

  await dialog.getByLabel(/^Name/).fill(name)
  await dialog.getByLabel(/^Email/).fill(`${name.replaceAll(' ', '.').toLowerCase()}@example.com`)
  await dialog.getByLabel(/^Job title/).fill('Buyer')
  const select = dialog.getByRole('combobox', { name: /Organization/ })
  await select.click()
  await select.fill('bright')
  await expect(dialog.getByRole('listbox').getByRole('option')).toHaveCount(1)
  await dialog.getByRole('option', { name: /Brightwave Software/ }).click()
  await expect(select).toHaveValue('Brightwave Software')
  await dialog.getByRole('button', { name: 'Add contact' }).click()

  await expect(page.getByText(`Added ${name}.`, { exact: true })).toBeVisible()
  await page.getByRole('searchbox').fill(name)
  const row = page.getByRole('row', { name })
  await expect(row).toBeVisible()
  await expect(row).toContainText('Brightwave Software')
  await expect(row).toContainText('Buyer')
  await expect(row.getByText('Lead')).toBeVisible()

  await page.reload()
  await expect(page.getByRole('row', { name })).toBeVisible()
  const found = await (await request.get('/api/contacts', { params: { q: name } })).json()
  contacts.push(found.items[0].id)
  await page.screenshot({ path: screen('contacts-list.png') })
})

test('[F-CON1] [F-CON2] [F-CON3] [F-GEN1] validation sits beside the fields and the first bad one takes focus', async ({
  page,
}) => {
  await page.goto('/contacts')
  await page.getByRole('button', { name: 'Add contact' }).first().click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel(/^Email/).fill('not-an-email')
  await dialog.getByLabel(/^Phone/).fill('call me')
  await dialog.getByLabel(/^Job title/).click()
  await expect(dialog.getByText('Enter an email like name@example.com.')).toBeVisible()
  await expect(dialog.getByText('Use digits, spaces and + - ( ) only.')).toBeVisible()
  await dialog.getByRole('button', { name: 'Add contact' }).click()
  await expect(dialog.getByText('Add a name for this contact.')).toBeVisible()
  await expect(dialog.getByLabel(/^Name/)).toBeFocused()
})

test.describe('a duplicate the browser logs', () => {
  test.use({ expectedConsole: [/Failed to load resource.*409/] })

  test('[F-CON2] [F-GEN2] a duplicate email is refused, linking to the existing contact', async ({
    page,
    request,
  }) => {
    const name = unique('Existing')
    const email = `${unique('dup').replaceAll(' ', '.')}@example.com`
    const existing = await makeContact(request, name, { email })
    await page.goto('/contacts')
    await page.getByRole('button', { name: 'Add contact' }).first().click()
    const dialog = page.getByRole('dialog')
    await dialog.getByLabel(/^Name/).fill('Someone Else')
    await dialog.getByLabel(/^Email/).fill(email.toUpperCase())
    await dialog.getByLabel(/^Email/).press('Enter')
    await expect(dialog.getByText(/A contact with this email already exists/)).toBeVisible()
    await expect(dialog).toBeVisible()
    await dialog.getByRole('link', { name }).click()
    await expect(page).toHaveURL(`/contacts/${existing.id}`)
    await expect(page.getByRole('heading', { level: 1, name })).toBeVisible()
  })
})

test('[F-CON2] contacts with no email can be added again and again', async ({ page, request }) => {
  const first = unique('NoMail A')
  const second = unique('NoMail B')
  await makeContact(request, first)
  await page.goto('/contacts')
  await page.getByRole('button', { name: 'Add contact' }).first().click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel(/^Name/).fill(second)
  await dialog.getByLabel(/^Name/).press('Enter')
  await expect(page.getByText(`Added ${second}.`, { exact: true })).toBeVisible()
  const found = await (await request.get('/api/contacts', { params: { q: second } })).json()
  contacts.push(found.items[0].id)
  expect(found.items[0].email).toBeNull()
})

test('[T10] [TC2] status chips use the brand colours and the status filter lives in the URL', async ({
  page,
}) => {
  await page.goto('/contacts')
  const group = page.getByRole('radiogroup', { name: 'Status' })
  await expect(group.getByRole('radio')).toHaveText(['All', 'Lead', 'Qualified', 'Customer'])

  const colours = {
    Lead: 'rgb(15, 119, 153)',
    Qualified: 'rgb(255, 193, 69)',
    Customer: 'rgb(6, 214, 160)',
  }
  for (const [status, colour] of Object.entries(colours)) {
    await group.getByRole('radio', { name: status }).click()
    await expect(page).toHaveURL(new RegExp(`status=${status.toLowerCase()}`))
    const chips = page.locator('tbody tr[data-row] td:nth-child(6) span')
    // The list updates a moment after the URL does; wait until every chip is the chosen status.
    await expect
      .poll(async () => {
        const texts = await chips.allInnerTexts()
        return texts.length > 0 && texts.every((text) => text === status)
      })
      .toBe(true)
    await expect(chips.first()).toHaveCSS('background-color', colour)
  }
  await page.reload()
  await expect(group.getByRole('radio', { name: 'Customer' })).toHaveAttribute(
    'aria-checked',
    'true',
  )
  await group.getByRole('radio', { name: 'All' }).click()
  await expect(page).toHaveURL(/\/contacts$/)
})

test('[T1] [AMB-24] search matches the organization name and the job title', async ({
  page,
  request,
}) => {
  const org = await makeOrg(request, unique('Searchable Org'))
  const name = unique('Findme')
  await makeContact(request, name, { organization_id: org.id, job_title: 'Zoologist' })
  await page.goto('/contacts')
  await page.getByRole('searchbox').fill(org.name.toLowerCase())
  await expect(page.getByRole('row', { name })).toBeVisible()
  await page.getByRole('searchbox').fill('zoologist')
  await expect(page.getByRole('row', { name })).toBeVisible()
})

test('[T2] [T3] contacts sort by organization and page through all of them', async ({
  page,
  request,
}) => {
  const all = ((await (await request.get('/api/contacts')).json()) as { total: number }).total
  await page.goto('/contacts')
  await expect(page.getByText(`1 to 25 of ${all}`)).toBeVisible()
  const heading = page.getByRole('columnheader', { name: /Organization/ })
  await heading.getByRole('button').click()
  await expect(page).toHaveURL(/sort=organization&order=asc/)
  await expect(heading).toHaveAttribute('aria-sort', 'ascending')
  await expect
    .poll(async () => {
      const texts = (
        await page.locator('tbody tr[data-row] td:nth-child(2)').allInnerTexts()
      ).filter((text) => text !== '–')
      return JSON.stringify(texts) === JSON.stringify([...texts].sort())
    })
    .toBe(true)
  await page.getByRole('button', { name: 'Next page' }).click()
  await expect(page).toHaveURL(/page=2/)
  await expect(page.getByText(`26 to 50 of ${all}`)).toBeVisible()
})

test('[A5] [R8] editing a contact saves, shows a toast, and survives a reload', async ({
  page,
  request,
}) => {
  const name = unique('Editable')
  const made = await makeContact(request, name, { status: 'lead' })
  await page.goto(`/contacts?q=${encodeURIComponent(name)}`)
  await page.getByRole('button', { name: `Edit contact ${name}` }).click()
  const dialog = page.getByRole('dialog', { name: 'Edit contact' })
  await expect(dialog.getByLabel(/^Name/)).toHaveValue(name)
  await dialog.getByLabel(/^Status/).selectOption('customer')
  await dialog.getByRole('button', { name: 'Save changes' }).click()
  await expect(page.getByText(`Saved ${name}.`, { exact: true })).toBeVisible()
  await page.reload()
  await expect(page.getByRole('row', { name }).getByText('Customer')).toBeVisible()
  expect((await (await request.get(`/api/contacts/${made.id}`)).json()).status).toBe('customer')
})

test.describe('a refusal the browser logs', () => {
  test.use({ expectedConsole: [/Failed to load resource.*422/] })

  test('[A19] [F-CON5] a contact cannot move to another organization while it is the main contact on a deal', async ({
    page,
    request,
  }) => {
    const home = await makeOrg(request, unique('Home Org'))
    const away = await makeOrg(request, unique('Away Org'))
    const name = unique('Anchored')
    const person = await makeContact(request, name, { organization_id: home.id })
    const deal = await request.post('/api/deals', {
      data: {
        name: unique('Anchor deal'),
        organization_id: home.id,
        contact_id: person.id,
        value_cents: 100_000,
      },
    })
    expect(deal.status()).toBe(201) // archived with its organization afterwards

    await page.goto(`/contacts?q=${encodeURIComponent(name)}`)
    await page.getByRole('button', { name: `Edit contact ${name}` }).click()
    const dialog = page.getByRole('dialog', { name: 'Edit contact' })
    const select = dialog.getByRole('combobox', { name: /Organization/ })
    await select.click()
    await select.fill(away.name)
    await dialog.getByRole('option', { name: away.name }).click()
    await dialog.getByRole('button', { name: 'Save changes' }).click()

    await expect(
      dialog.getByText(
        'This contact is the main contact on 1 deal with their current organization. Change the contact on that deal first.',
      ),
    ).toBeVisible()
    await expect(dialog).toBeVisible() // still open, nothing saved
    expect((await (await request.get(`/api/contacts/${person.id}`)).json()).organization_id).toBe(
      home.id,
    )
  })
})

test('[T4] [KB3] a row opens its page; Edit and Delete do not; Esc closes a dialog', async ({
  page,
  request,
}) => {
  const name = unique('Rowclick')
  const made = await makeContact(request, name)
  await page.goto(`/contacts?q=${encodeURIComponent(name)}`)
  const row = page.getByRole('row', { name })
  await row.getByRole('button', { name: `Edit contact ${name}` }).click()
  await expect(page.getByRole('dialog', { name: 'Edit contact' })).toBeVisible()
  await expect(page).toHaveURL(/\/contacts\?/)
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toBeHidden()
  await row.getByRole('cell').nth(2).click()
  await expect(page).toHaveURL(`/contacts/${made.id}`)
})

test('[T6] [A7] the archive dialog states the activities that go with a contact, and Cancel changes nothing', async ({
  page,
  request,
}) => {
  const list = (await (
    await request.get('/api/contacts', { params: { page_size: 100 } })
  ).json()) as {
    items: Contact[]
  }
  let busiest: { contact: Contact; activities: number } | null = null
  for (const item of list.items.slice(0, 30)) {
    const preview = await (await request.get(`/api/contacts/${item.id}/archive-preview`)).json()
    if (!busiest || preview.activities > busiest.activities) {
      busiest = { contact: item, activities: preview.activities }
    }
  }
  expect(busiest?.activities).toBeGreaterThan(0)
  const target = busiest!.contact
  await page.goto(`/contacts?q=${encodeURIComponent(target.name)}`)
  await page
    .getByRole('button', { name: `Delete contact ${target.name}` })
    .first()
    .click()
  const dialog = page.getByRole('dialog', { name: `Archive ${target.name}?` })
  await expect(dialog).toContainText(`This also archives ${busiest!.activities} activit`)
  await page.waitForTimeout(400)
  await dialog.getByRole('button', { name: 'Cancel' }).click()
  await expect(dialog).toBeHidden()
  expect((await request.get(`/api/contacts/${target.id}`)).status()).toBe(200)
})

test('[A6] [R3] [R8] archiving a contact removes it everywhere and updates the organization count', async ({
  page,
  request,
}) => {
  const org = await makeOrg(request, unique('Counting Org'))
  const name = unique('Archivable')
  const made = await makeContact(request, name, { organization_id: org.id })
  expect(
    ((await (await request.get(`/api/organizations/${org.id}`)).json()) as Org).contact_count,
  ).toBe(1)

  await page.goto(`/contacts?q=${encodeURIComponent(name)}`)
  await page.getByRole('button', { name: `Delete contact ${name}` }).click()
  const dialog = page.getByRole('dialog', { name: `Archive ${name}?` })
  await expect(dialog.getByText('Nothing else is archived with it.')).toBeVisible()
  await dialog.getByRole('button', { name: 'Archive', exact: true }).click()
  await expect(page.getByText(`Archived ${name}.`, { exact: true })).toBeVisible()
  await expect(page.getByText(`Nothing matches '${name}'.`)).toBeVisible()
  expect((await request.get(`/api/contacts/${made.id}`)).status()).toBe(404)
  expect(
    ((await (await request.get(`/api/organizations/${org.id}`)).json()) as Org).contact_count,
  ).toBe(0)
})

test('[C1] the contact page shows its details as links, and Delete archives and returns to the list', async ({
  page,
  request,
}) => {
  const org = await makeOrg(request, unique('Page Org'))
  const name = unique('Pagey')
  const made = await makeContact(request, name, {
    organization_id: org.id,
    email: `${unique('pagey').replaceAll(' ', '.')}@example.com`,
    phone: '+1 555 0100',
    job_title: 'Head of Buying',
    status: 'qualified',
  })
  await page.goto(`/contacts/${made.id}`)
  await expect(page.getByRole('heading', { level: 1, name })).toBeVisible()
  await expect(page.getByText('Qualified', { exact: true })).toHaveCSS(
    'background-color',
    'rgb(255, 193, 69)',
  )
  await expect(page.getByText('Head of Buying')).toBeVisible()
  await expect(page.getByRole('link', { name: '+1 555 0100' })).toHaveAttribute(
    'href',
    'tel:+15550100',
  )
  await expect(page.getByRole('link', { name: /@example\.com$/ })).toHaveAttribute(
    'href',
    /^mailto:/,
  )
  await expect(page.getByRole('link', { name: org.name })).toHaveAttribute(
    'href',
    `/organizations/${org.id}`,
  )
  for (const heading of ['Deals', 'Timeline']) {
    await expect(page.getByRole('heading', { level: 2, name: heading })).toBeVisible()
  }
  await page.screenshot({ path: screen('contact-page.png') })

  await page.getByRole('link', { name: org.name }).click()
  await expect(page).toHaveURL(`/organizations/${org.id}`)
  await page.goBack()
  await page.getByRole('button', { name: 'Delete' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Archive', exact: true }).click()
  await expect(page).toHaveURL(/\/contacts$/)
  await expect(page.getByText(`Archived ${name}.`, { exact: true })).toBeVisible()
})

test.describe('a missing page the browser logs', () => {
  test.use({ expectedConsole: [/Failed to load resource.*404/] })

  test('[C1] [A17] an archived or missing contact shows a friendly page', async ({ page }) => {
    await page.goto('/contacts/999999')
    await expect(page.getByText("We can't find that contact.")).toBeVisible()
    await page.getByRole('link', { name: 'Back to contacts' }).click()
    await expect(page).toHaveURL('/contacts')
  })
})

test('[O1] [F-CON5] an organization page lists its contacts and Add contact is pre-filled with it', async ({
  page,
  request,
}) => {
  const org = await makeOrg(request, unique('Panel Org'))
  const existing = unique('Already There')
  await makeContact(request, existing, { organization_id: org.id, job_title: 'Analyst' })
  await makeContact(request, unique('Elsewhere'))

  await page.goto(`/organizations/${org.id}`)
  const panel = page.getByRole('region', { name: 'Contacts' })
  await expect(panel.getByRole('row', { name: existing })).toBeVisible()
  await expect(panel.locator('tbody tr[data-row]')).toHaveCount(1)
  await expect(panel.getByRole('searchbox')).toHaveCount(0)

  const name = unique('Added Here')
  await panel.getByRole('button', { name: 'Add contact' }).click()
  const dialog = page.getByRole('dialog', { name: 'Add contact' })
  await expect(dialog.getByRole('combobox', { name: /Organization/ })).toHaveValue(org.name)
  await dialog.getByLabel(/^Name/).fill(name)
  await dialog.getByLabel(/^Name/).press('Enter')
  await expect(panel.getByRole('row', { name })).toBeVisible()
  await expect(panel.locator('tbody tr[data-row]')).toHaveCount(2)
  const found = await (await request.get('/api/contacts', { params: { q: name } })).json()
  contacts.push(found.items[0].id)
  await expect(page).toHaveURL(`/organizations/${org.id}`) // the panel never touches the URL
  await page.screenshot({ path: screen('organization-contacts-panel.png') })
})
