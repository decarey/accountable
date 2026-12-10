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

const searchBox = (page: Page) => page.getByRole('combobox', { name: 'Search' })
const results = (page: Page) => page.getByRole('listbox', { name: 'Search results' })
const quickAdd = (page: Page) => page.getByRole('dialog', { name: 'Quick add' })

/** A unique word, so the results hold only what the test made. */
const word = () => `zq${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`

/** The results answer what was typed once they stop being busy. */
const settled = (page: Page) => expect(results(page)).toHaveAttribute('aria-busy', 'false')

test('[KB1] [KB3] [GS2] / and Ctrl or Cmd+K go to the search box on any screen; Esc closes, then leaves', async ({
  page,
}) => {
  for (const path of ['/', '/deals', '/pipeline', '/contacts']) {
    await page.goto(path)
    await page.getByRole('heading', { level: 1 }).waitFor()
    await page.keyboard.press('/')
    await expect(searchBox(page)).toBeFocused()
    await expect(results(page)).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(results(page)).toBeHidden()
    await expect(searchBox(page)).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(searchBox(page)).not.toBeFocused()
    await page.keyboard.press('ControlOrMeta+k')
    await expect(searchBox(page)).toBeFocused()
    await page.keyboard.press('Escape')
    await page.keyboard.press('Escape')
  }
  // A click outside closes the results too.
  await searchBox(page).click()
  await expect(results(page)).toBeVisible()
  await page.getByRole('complementary', { name: 'Main' }).click({ position: { x: 40, y: 500 } })
  await expect(results(page)).toBeHidden()
})

test('[GS1] [GS2] typing finds records of all three kinds, grouped, with their key detail', async ({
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
  await page.getByRole('heading', { level: 1 }).waitFor()
  await page.keyboard.press('/')
  await searchBox(page).fill(w)

  const list = results(page)
  await settled(page)
  await expect(list.getByRole('group', { name: 'Organizations', exact: true })).toContainText(
    `${w} Holdings`,
  )
  const people = list.getByRole('group', { name: 'Contacts', exact: true })
  await expect(people).toContainText(`${w} Person`)
  await expect(people).toContainText(`${w}@example.com`)
  await expect(people).toContainText(`${w} Holdings`)
  const deals = list.getByRole('group', { name: 'Deals', exact: true })
  await expect(deals).toContainText(`${w} rollout`)
  await expect(deals).toContainText(`New · ${money(4_250_000)}`)
  await expect(page.getByRole('status').filter({ hasText: '3 results' })).toBeAttached()
  await page.screenshot({ path: screen('search-box.png') })

  // The arrow keys and Enter open a record from the box: the organization is selected first, the
  // deal is two down. Then the box clears and closes.
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(new RegExp(`/deals/${deal.id}$`))
  await expect(list).toBeHidden()
  await expect(searchBox(page)).toHaveValue('')
})

test('[GS1] [R10] the search ignores case: capitals find a name typed in small letters', async ({
  page,
  request,
}) => {
  const w = word()
  const org = await makeOrg(request, `${w} acme`)
  await page.goto('/pipeline')
  await page.getByRole('heading', { level: 1 }).waitFor()
  await page.keyboard.press('/')
  await searchBox(page).fill(`${w} ACME`.toUpperCase())
  await settled(page)
  await expect(results(page).getByRole('option')).toHaveCount(1)
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(new RegExp(`/organizations/${org.id}$`))
})

test('[GS2] Enter on the first result opens it, and a click works too', async ({
  page,
  request,
}) => {
  const w = word()
  const org = await makeOrg(request, `${w} First`)
  await page.goto('/pipeline')
  await page.getByRole('heading', { level: 1 }).waitFor()
  await page.keyboard.press('/')
  await searchBox(page).fill(w)
  await expect(results(page).getByRole('option')).toHaveCount(1)
  await settled(page)
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(new RegExp(`/organizations/${org.id}$`))

  await page.keyboard.press('/')
  await searchBox(page).fill(w)
  await settled(page)
  await results(page)
    .getByRole('option', { name: new RegExp(`${w} First`) })
    .click()
  await expect(page).toHaveURL(new RegExp(`/organizations/${org.id}$`))
})

test('[GS1] [GS2] at most five of each kind, and the server is asked once the typing pauses', async ({
  page,
  request,
}) => {
  const w = word()
  const org = await makeOrg(request, `${w} Bulk`)
  for (let n = 0; n < 7; n++) await makeContact(request, `${w} Contact ${n}`, org.id)
  await page.goto('/')
  await page.getByRole('heading', { level: 1 }).waitFor()
  await page.keyboard.press('/')
  await expect(results(page).getByRole('option').first()).toBeVisible() // the recent ones

  const asked: string[] = []
  page.on('request', (r) => {
    const url = new URL(r.url())
    if (url.pathname === '/api/search') asked.push(url.searchParams.get('q') ?? '')
  })
  await searchBox(page).pressSequentially(w, { delay: 10 })
  await expect.poll(() => asked.at(-1)).toBe(w)
  const contacts = results(page).getByRole('group', { name: 'Contacts', exact: true })
  await expect(contacts.getByRole('option')).toHaveCount(5)
  // Typed in one burst, so the keystrokes in between were never sent.
  expect(asked.length).toBeLessThanOrEqual(2)
})

test('[GS3] with nothing typed it shows recent records, and with no match it says so', async ({
  page,
  request,
}) => {
  const org = await makeOrg(request, unique('Just Added'))
  await page.goto('/')
  await page.getByRole('heading', { level: 1 }).waitFor()
  await page.keyboard.press('/')
  const list = results(page)
  await expect(list.getByRole('group', { name: 'Recent organizations' })).toContainText(org.name)
  await expect(list.getByRole('group', { name: 'Recent contacts' })).toBeVisible()
  await expect(list.getByRole('group', { name: 'Recent deals' })).toBeVisible()

  await searchBox(page).fill('xyzzyplugh')
  await expect(list.getByText("Nothing found for 'xyzzyplugh'.")).toBeVisible()
  await expect(list.getByRole('option')).toHaveCount(0)
})

test('[KB6] the letter shortcuts are ignored while typing in a field', async ({ page }) => {
  await page.goto('/contacts')
  // The table's own search box, and then the one in the top bar.
  const search = page.getByRole('searchbox').first()
  await search.click()
  await page.keyboard.type('q/q')
  await expect(search).toHaveValue('q/q')
  await expect(searchBox(page)).not.toBeFocused()
  await expect(quickAdd(page)).toBeHidden()
  await searchBox(page).click()
  await page.keyboard.type('q/q')
  await expect(searchBox(page)).toHaveValue('q/q')
  await expect(quickAdd(page)).toBeHidden()
})

test('[KB6] shortcuts do nothing while a dialog is open, but Esc still closes it', async ({
  page,
}) => {
  await page.goto('/')
  await page.keyboard.press('q')
  await expect(quickAdd(page)).toBeVisible()
  await page.keyboard.press('ControlOrMeta+k')
  // The dialog hides the rest of the page from the accessibility tree, so find the box by its id.
  await expect(page.locator('#global-search')).not.toBeFocused()
  await expect(quickAdd(page)).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(quickAdd(page)).toBeHidden()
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
