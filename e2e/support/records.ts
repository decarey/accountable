import { expect, type APIRequestContext } from '@playwright/test'

/**
 * Helpers for specs that need records of their own. They are made through the API, and archived
 * again by `cleanUp`, so the sample data other specs count stays as it was.
 */
export type Named = { id: number; name: string }

const made = { deals: [] as number[], contacts: [] as number[], orgs: [] as number[] }

export function unique(label: string): string {
  return `${label} ${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`
}

/** Mirrors how the app shows money: whole dollars have no cents. */
export function money(cents: number): string {
  const dollars = cents / 100
  return `$${dollars.toLocaleString('en-US', {
    minimumFractionDigits: cents % 100 === 0 ? 0 : 2,
    maximumFractionDigits: cents % 100 === 0 ? 0 : 2,
  })}`
}

/** A local date `days` from today, as `YYYY-MM-DD`. */
export function dayOffset(days: number): string {
  const date = new Date()
  date.setDate(date.getDate() + days)
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
}

export async function makeOrg(request: APIRequestContext, name: string): Promise<Named> {
  const response = await request.post('/api/organizations', { data: { name } })
  expect(response.status()).toBe(201)
  const org = (await response.json()) as Named
  made.orgs.push(org.id)
  return org
}

export async function makeContact(
  request: APIRequestContext,
  name: string,
  organizationId: number | null,
): Promise<Named> {
  const response = await request.post('/api/contacts', {
    data: { name, organization_id: organizationId },
  })
  expect(response.status()).toBe(201)
  const contact = (await response.json()) as Named
  made.contacts.push(contact.id)
  return contact
}

export async function makeDeal(
  request: APIRequestContext,
  name: string,
  organizationId: number,
  extra: Record<string, unknown> = {},
): Promise<Named & { stage: string }> {
  const response = await request.post('/api/deals', {
    data: { name, organization_id: organizationId, value_cents: 1_000_000, ...extra },
  })
  expect(response.status()).toBe(201)
  const deal = (await response.json()) as Named & { stage: string }
  made.deals.push(deal.id)
  return deal
}

export async function makeActivity(
  request: APIRequestContext,
  data: Record<string, unknown>,
): Promise<{ id: number }> {
  const response = await request.post('/api/activities', {
    data: { type: 'note', description: 'Spoke today', ...data },
  })
  expect(response.status()).toBe(201)
  return (await response.json()) as { id: number }
}

/** Remember a record a test made by hand in the browser, so `cleanUp` archives it too. */
export function track(kind: 'deals' | 'contacts' | 'orgs', id: number): void {
  made[kind].push(id)
}

export async function cleanUp(request: APIRequestContext): Promise<void> {
  for (const id of made.deals.splice(0)) await request.delete(`/api/deals/${id}`)
  for (const id of made.contacts.splice(0)) await request.delete(`/api/contacts/${id}`)
  for (const id of made.orgs.splice(0)) await request.delete(`/api/organizations/${id}`)
}
