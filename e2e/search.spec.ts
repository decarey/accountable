import type { Page } from '@playwright/test'
import { fileURLToPath } from 'node:url'
import { expect, test } from './fixtures'
import { cleanUp, makeContact, makeDeal, makeOrg, money, unique } from './support/records'

const screen = (name: string) =>
  fileURLToPath(new URL(`../test-results/screens/${name}`, import.meta.url))

test.afterEach(async ({ page, request }) => {
  await page.goto('about:blank')
  await cleanUp(request)
})

const palette = (page: Page) => page.getByRole('dialog', { name: 'Search' })
const quickAdd = (page: Page) => page.getByRole('dialog', { name: 'Quick add' })

/** A unique word, so the results hold only what the test made. */
const word = () => `zq${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`

test('[KB1] / and Ctrl or Cmd+K open search from any screen, and Esc closes it', async ({
  page,
}) => {
  for (const path of ['/', '/deals', '/pipeline', '/contacts']) {
    await page.goto(path)
    await page.getByRole('heading', { level: 1 }).waitFor()
    await page.keyboard.press('/')
    await expect(palette(page)).toBeVisible()
    await expect(page.getByRole('combobox', { name: 'Search' })).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(palette(page)).toBeHidden()
    await page.keyboard.press('ControlOrMeta+k')
    await expect(palette(page)).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(palette(page)).toBeHidden()
  }
  await page.getByRole('button', { name: /^Search/ }).click()
  await expect(palette(page)).toBeVisible()
})

test('[GS1] typing finds records of all three kinds, grouped, with their key detail', async ({
  page,
  request,
}) => {
  const w = word()
  const org = await makeOrg(request, `${w} Holdings`)
  const contact = await makeContact(request, `${w} Person`, org.id)
  await request.patch(`/api/contacts/${contact.id}`, {
    data: { email: `${w}@example.com` },
  })
  const deal = await makeDeal(request, `${w} rollout`, org.id, {
    value_cents: 4_250_000,
    contact_id: contact.id,
  })
  await page.goto('/')
  await page.keyboard.press('/')
  await page.getByRole('combobox', { name: 'Search' }).fill(w)

  const box = palette(page)
  // The list is the answer to what was typed once it stops being busy.
  await expect(box.locator('[cmdk-list]')).toHaveAttribute('aria-busy', 'false')
  await expect(box.getByRole('group', { name: 'Organizations', exact: true })).toContainText(
    `${w} Holdings`,
  )
  const people = box.getByRole('group', { name: 'Contacts', exact: true })
  await expect(people).toContainText(`${w} Person`)
  await expect(people).toContainText(`${w}@example.com`)
  await expect(people).toContainText(`${w} Holdings`)
  const deals = box.getByRole('group', { name: 'Deals', exact: true })
  await expect(deals).toContainText(`${w} rollout`)
  await expect(deals).toContainText(`New · ${money(4_250_000)}`)
  await page.screenshot({ path: screen('search-palette.png') })

  // The arrow keys and Enter jump to a record: the organization is selected first, the deal is
  // two down. (Results that are still the previous answer cannot be opened, so Enter never goes
  // to a stale row.)
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(new RegExp(`/deals/${deal.id}$`))
  await expect(box).toBeHidden()
})

test('[GS1] Enter on the first result opens it, and a click works too', async ({
  page,
  request,
}) => {
  const w = word()
  const org = await makeOrg(request, `${w} First`)
  await page.goto('/pipeline')
  await page.keyboard.press('/')
  await page.getByRole('combobox', { name: 'Search' }).fill(w)
  await expect(palette(page).getByRole('option')).toHaveCount(1)
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(new RegExp(`/organizations/${org.id}$`))

  await page.keyboard.press('/')
  await page.getByRole('combobox', { name: 'Search' }).fill(w)
  await palette(page)
    .getByRole('option', { name: new RegExp(`${w} First`) })
    .click()
  await expect(page).toHaveURL(new RegExp(`/organizations/${org.id}$`))
})

test('[GS1] at most five of each kind, and the server is asked once the typing pauses', async ({
  page,
  request,
}) => {
  const w = word()
  const org = await makeOrg(request, `${w} Bulk`)
  for (let n = 0; n < 7; n++) await makeContact(request, `${w} Contact ${n}`, org.id)
  await page.goto('/')
  await page.keyboard.press('/')
  await expect(palette(page).getByRole('option').first()).toBeVisible() // the recent ones

  const asked: string[] = []
  page.on('request', (r) => {
    const url = new URL(r.url())
    if (url.pathname === '/api/search') asked.push(url.searchParams.get('q') ?? '')
  })
  await page.getByRole('combobox', { name: 'Search' }).pressSequentially(w, { delay: 10 })
  await expect.poll(() => asked.at(-1)).toBe(w)
  const contacts = palette(page).getByRole('group', { name: 'Contacts', exact: true })
  await expect(contacts.getByRole('option')).toHaveCount(5)
  // Typed in one burst, so the keystrokes in between were never sent.
  expect(asked.length).toBeLessThanOrEqual(2)
})

test('[GS1] with nothing typed it shows recent records, and with no match it says so', async ({
  page,
  request,
}) => {
  const org = await makeOrg(request, unique('Just Added'))
  await page.goto('/')
  await page.keyboard.press('/')
  const box = palette(page)
  await expect(box.getByRole('group', { name: 'Recent organizations' })).toContainText(org.name)
  await expect(box.getByRole('group', { name: 'Recent contacts' })).toBeVisible()
  await expect(box.getByRole('group', { name: 'Recent deals' })).toBeVisible()

  await page.getByRole('combobox', { name: 'Search' }).fill('xyzzyplugh')
  await expect(box.getByText("Nothing found for 'xyzzyplugh'.")).toBeVisible()
  await expect(box.getByRole('option')).toHaveCount(0)
})

test('[KB6] the letter shortcuts are ignored while typing in a field', async ({ page }) => {
  await page.goto('/contacts')
  const search = page
    .getByRole('searchbox')
    .or(page.getByPlaceholder(/search/i))
    .first()
  await search.click()
  await page.keyboard.type('q/q')
  await expect(search).toHaveValue('q/q')
  await expect(palette(page)).toBeHidden()
  await expect(quickAdd(page)).toBeHidden()
})

test('[KB6] shortcuts do nothing while a dialog is open, but Esc still closes it', async ({
  page,
}) => {
  await page.goto('/')
  await page.keyboard.press('q')
  await expect(quickAdd(page)).toBeVisible()
  await page.keyboard.press('ControlOrMeta+k')
  await expect(palette(page)).toBeHidden()
  await expect(quickAdd(page)).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(quickAdd(page)).toBeHidden()

  await page.keyboard.press('/')
  await expect(palette(page)).toBeVisible()
  await page.keyboard.press('Control+k')
  await expect(page.getByRole('dialog')).toHaveCount(1)
  await page.keyboard.press('Escape')
  await expect(palette(page)).toBeHidden()
})

test('[KB6] Esc lets go of the log box on a record page, so Q works again', async ({
  page,
  request,
}) => {
  const org = await makeOrg(request, unique('Focus Org'))
  const contact = await makeContact(request, unique('Focus Person'), org.id)
  await page.goto(`/contacts/${contact.id}`)
  const box = page.getByRole('textbox', { name: 'Description' })
  await expect(box).toBeFocused() // the log form starts with focus in it
  await page.keyboard.type('q')
  await expect(quickAdd(page)).toBeHidden()
  await page.keyboard.press('Escape')
  await expect(box).not.toBeFocused()
  await page.keyboard.press('q')
  await expect(quickAdd(page)).toBeVisible()
})

test('[Q1] Quick add: pick a contact, log with a follow-up, and the toast links to the record', async ({
  page,
  request,
}) => {
  const org = await makeOrg(request, unique('Quick Org'))
  const contact = await makeContact(request, unique('Quick Person'), org.id)
  const note = unique('Agreed the next step')
  await page.goto('/pipeline')
  await page.keyboard.press('q')
  const dialog = quickAdd(page)
  await expect(dialog).toBeVisible()
  // Recent ones first: the contact that was just made is on the list with nothing typed.
  await expect(dialog.getByRole('option', { name: new RegExp(contact.name) })).toBeVisible()
  await page.screenshot({ path: screen('quick-add-pick.png') })
  await dialog.getByRole('combobox', { name: 'Contact or deal' }).fill(contact.name)
  await dialog.getByRole('option', { name: new RegExp(contact.name) }).click()

  await expect(dialog).toContainText(`Contact: ${contact.name}`)
  await expect(dialog.getByRole('textbox', { name: 'Description' })).toBeFocused()
  await dialog.getByRole('radio', { name: 'Call' }).click()
  await dialog.getByRole('textbox', { name: 'Description' }).fill(note)
  await dialog.getByRole('button', { name: 'Tomorrow' }).click()
  await page.screenshot({ path: screen('quick-add-entry.png') })
  await dialog.getByRole('button', { name: 'Log', exact: true }).click()
  await expect(dialog).toBeHidden()

  await expect(page.getByText(`Logged on ${contact.name}.`)).toBeVisible()
  await page.getByRole('button', { name: 'Open contact' }).click()
  await expect(page).toHaveURL(new RegExp(`/contacts/${contact.id}$`))
  const entry = page.locator('[data-entry]').filter({ hasText: note })
  await expect(entry).toContainText('Call')
  await expect(entry).toContainText('Follow up Tomorrow')

  // It is a real follow-up: the dashboard lists it.
  await page.goto('/')
  await expect(page.getByRole('region', { name: 'Follow-ups' })).toContainText(note)
})

test('[Q1] Quick add also logs on a deal, from the dialog opened by the sidebar button', async ({
  page,
  request,
}) => {
  const org = await makeOrg(request, unique('Deal Org'))
  const deal = await makeDeal(request, unique('Quick Deal'), org.id)
  const note = unique('Sent the proposal')
  await page.goto('/deals')
  await page.getByRole('button', { name: /^Quick add/ }).click()
  const dialog = quickAdd(page)
  await dialog.getByRole('combobox', { name: 'Contact or deal' }).fill(deal.name)
  await dialog.getByRole('option', { name: new RegExp(deal.name) }).click()
  await expect(dialog).toContainText(`Deal: ${deal.name}`)
  await dialog.getByRole('textbox', { name: 'Description' }).fill(note)
  await page.keyboard.press('ControlOrMeta+Enter')
  await expect(dialog).toBeHidden()
  await page.getByRole('button', { name: 'Open deal' }).click()
  await expect(page).toHaveURL(new RegExp(`/deals/${deal.id}$`))
  await expect(page.locator('[data-entry]').filter({ hasText: note })).toBeVisible()
})

test('[Q1] it asks for a description, remembers nothing, and Esc closes it', async ({
  page,
  request,
}) => {
  const org = await makeOrg(request, unique('Forget Org'))
  const contact = await makeContact(request, unique('Forget Person'), org.id)
  await page.goto('/')
  await page.keyboard.press('q')
  const dialog = quickAdd(page)
  await dialog.getByRole('combobox', { name: 'Contact or deal' }).fill(contact.name)
  await dialog.getByRole('option', { name: new RegExp(contact.name) }).click()
  await dialog.getByRole('button', { name: 'Log', exact: true }).click()
  await expect(dialog.getByText('Add a description.')).toBeVisible()
  await dialog.getByRole('textbox', { name: 'Description' }).fill('Half written')
  await dialog.getByRole('button', { name: 'Change', exact: true }).click()
  await expect(dialog.getByRole('combobox', { name: 'Contact or deal' })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()

  await page.keyboard.press('q')
  await expect(dialog.getByRole('combobox', { name: 'Contact or deal' })).toBeVisible()
  await expect(dialog.getByRole('combobox', { name: 'Contact or deal' })).toHaveValue('')
  await expect(dialog.getByRole('textbox', { name: 'Description' })).toHaveCount(0)
})
