import type { Browser, Page } from '@playwright/test'
import { expect, TEAMMATES, test } from './fixtures'
import { cleanUp, makeContact, makeOrg, unique } from './support/records'
import { signInThroughTheScreen } from './support/session'

test.afterEach(async ({ page, request }) => {
  await page.goto('about:blank')
  await cleanUp(request)
})

/** Another person, in a browser of their own, signed in through the screen. */
async function asSomeoneElse(browser: Browser, baseURL: string, email: string): Promise<Page> {
  const context = await browser.newContext({ baseURL, viewport: { width: 1440, height: 900 } })
  const page = await context.newPage()
  await page.goto('/')
  await signInThroughTheScreen(page, email)
  await expect(page.getByRole('heading', { level: 1, name: 'Dashboard' })).toBeVisible()
  return page
}

test('[AU8] [R7] [TL2] [D7] Sam adds, Jo changes, and every screen says who', async ({
  page,
  request,
  browser,
  baseURL,
}) => {
  // Sam adds an organization and a contact (the session from the fixture is Sam's).
  const org = await makeOrg(request, unique('Whoever Ltd'))
  const contact = await makeContact(request, unique('Ana Who'), org.id)

  const jo = await asSomeoneElse(browser, baseURL!, TEAMMATES.jo)
  await jo.goto(`/organizations/${org.id}`)
  await jo.getByRole('button', { name: 'Edit' }).click()
  const dialog = jo.getByRole('dialog', { name: 'Edit organization' })
  await dialog.getByLabel(/^Industry/).fill('Retail')
  await dialog.getByRole('button', { name: 'Save changes' }).click()
  await expect(dialog).toBeHidden()

  // Jo logs a call on Sam's contact.
  await jo.goto(`/contacts/${contact.id}`)
  const timeline = jo.getByRole('region', { name: 'Timeline' })
  await timeline.getByRole('radio', { name: 'Call' }).click()
  await timeline.getByRole('textbox', { name: 'Description' }).fill('Jo rang Ana')
  await timeline.getByRole('button', { name: 'Log', exact: true }).click()
  await expect(timeline.locator('li[data-entry]').first()).toContainText('by Jo Chen')

  // Sam sees both.
  await page.goto(`/organizations/${org.id}`)
  await expect(
    page.getByText(/^Added by Sam Patel on .* · Last changed by Jo Chen on /),
  ).toBeVisible()
  await page.goto(`/contacts/${contact.id}`)
  await expect(page.getByText(/^Added by Sam Patel on \d+ \w+ \d{4}$/)).toBeVisible()
  const entry = page.getByRole('region', { name: 'Timeline' }).locator('li[data-entry]').first()
  await expect(entry).toContainText('Jo rang Ana')
  await expect(entry).toContainText('by Jo Chen')
  await page.goto('/')
  const recent = page.getByRole('list', { name: 'Recent activity' }).getByRole('listitem').first()
  await expect(recent).toContainText('Jo rang Ana')
  await expect(recent).toContainText('by Jo Chen')
  await jo.context().close()
})

test('[D1] Jo dismissing the welcome banner leaves it for everyone else', async ({
  browser,
  baseURL,
}) => {
  const jo = await asSomeoneElse(browser, baseURL!, TEAMMATES.jo)
  const joBanner = jo.getByRole('region', { name: 'Welcome' })
  await joBanner.getByRole('button', { name: 'Dismiss' }).click()
  await expect(joBanner).toBeHidden()
  await jo.reload()
  await expect(jo.getByRole('heading', { level: 1, name: 'Dashboard' })).toBeVisible()
  await expect(joBanner).toHaveCount(0)

  const alex = await asSomeoneElse(browser, baseURL!, TEAMMATES.alex)
  await expect(alex.getByRole('region', { name: 'Welcome' })).toBeVisible()
  await jo.context().close()
  await alex.context().close()
})
