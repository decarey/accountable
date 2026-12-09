/** Every link in the app is built here, never typed by hand (SH4). */

export type RecordId = number | string

/** Path patterns for the router. */
export const routePatterns = {
  dashboard: '/',
  pipeline: '/pipeline',
  deals: '/deals',
  deal: '/deals/:id',
  contacts: '/contacts',
  contact: '/contacts/:id',
  organizations: '/organizations',
  organization: '/organizations/:id',
} as const

export const routes = {
  dashboard: () => '/',
  pipeline: () => '/pipeline',
  deals: (query?: Record<string, string>) => withQuery('/deals', query),
  deal: (id: RecordId) => `/deals/${id}`,
  contacts: (query?: Record<string, string>) => withQuery('/contacts', query),
  contact: (id: RecordId) => `/contacts/${id}`,
  organizations: (query?: Record<string, string>) => withQuery('/organizations', query),
  organization: (id: RecordId) => `/organizations/${id}`,
}

function withQuery(path: string, query?: Record<string, string>): string {
  const search = new URLSearchParams(query).toString()
  return search ? `${path}?${search}` : path
}
