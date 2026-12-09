import { expect, test } from './fixtures'
import { cleanUp, makeOrg, unique } from './support/records'

test.afterEach(async ({ request }) => {
  await cleanUp(request)
})

test('the API and the app both refuse to be framed, and the API says so on every kind of answer', async ({
  page,
  request,
}) => {
  for (const path of [
    '/api/organizations',
    '/api/organizations/999999',
    '/api/organizations?page=0',
  ]) {
    const response = await request.get(path)
    expect(response.headers()['x-content-type-options'], path).toBe('nosniff')
    expect(response.headers()['x-frame-options'], path).toBe('DENY')
    expect(response.headers()['content-security-policy'], path).toContain("frame-ancestors 'none'")
    expect(response.headers()['cache-control'], path).toBe('no-store')
  }
  const app = await page.goto('/')
  expect(app?.headers()['x-frame-options']).toBe('DENY')
  expect(app?.headers()['content-security-policy']).toBe("frame-ancestors 'none'")
  expect(app?.headers()['x-content-type-options']).toBe('nosniff')
})

test('the interactive API page, which loads scripts from a public site, is off', async ({
  request,
}) => {
  expect((await request.get('/api/docs')).status()).toBe(404)
  expect((await request.get('/api/redoc')).status()).toBe(404)
})

test('a request that arrives under another host name is refused', async ({ request }) => {
  const response = await request.get('/api/organizations', { headers: { host: 'evil.example' } })
  // The dev server turns it away first (403); the API's own refusal (400) is tested in pytest.
  expect([400, 403]).toContain(response.status())
  expect(await response.text()).not.toContain('items')
})

test('[T1] search finds an accented name whatever the case of the letters typed', async ({
  page,
  request,
}) => {
  const name = unique('École Nouvelle')
  await makeOrg(request, name)
  await page.goto('/organizations')
  const row = page.getByRole('row', { name })
  for (const typed of [name.toUpperCase(), name.toLowerCase()]) {
    await page.getByRole('searchbox').fill(typed)
    await expect(row).toBeVisible()
  }
  const refused = await request.post('/api/organizations', { data: { name: name.toLowerCase() } })
  expect(refused.status()).toBe(409)
})

test('[T1] a search longer than the limit cannot be typed, and a long one in the address is cut', async ({
  page,
}) => {
  await page.goto('/organizations')
  await page.getByRole('searchbox').fill('a'.repeat(500))
  await expect(page.getByRole('searchbox')).toHaveValue('a'.repeat(200))
  await page.goto(`/organizations?q=${'b'.repeat(5000)}`)
  await expect(page.getByRole('searchbox')).toHaveValue('b'.repeat(200))
  await expect(page.getByRole('heading', { name: 'Organizations', level: 1 })).toBeVisible()
  await expect(page.getByText("didn't load")).toHaveCount(0)
})
