/**
 * Short lists for searchable selects (F-CON5, F-DEAL3). They live here, not in a feature, so the
 * contacts form can offer organizations without one feature depending on another.
 */
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { apiFetch } from './client'
import { queryRoots } from './queryRoots'
import type { components } from './schema'

type Page<T> = { items: T[]; total: number }

export type OrganizationOption = components['schemas']['OrganizationRead']

/** The organizations matching what was typed, 20 at most. */
export function useOrganizationLookup(text: string) {
  return useQuery({
    queryKey: [...queryRoots.organizations, 'lookup', text],
    queryFn: ({ signal }) =>
      apiFetch<Page<OrganizationOption>>('/organizations', {
        query: { q: text, page_size: 20 },
        signal,
      }),
    placeholderData: keepPreviousData,
  })
}

export type ContactOption = components['schemas']['ContactRead']

/**
 * The contacts of one organization matching what was typed (F-DEAL3). Without an organization
 * there is nothing to offer, so nothing is fetched.
 */
export function useContactLookup(text: string, organizationId: number | null) {
  return useQuery({
    queryKey: [...queryRoots.contacts, 'lookup', organizationId, text],
    queryFn: ({ signal }) =>
      apiFetch<Page<ContactOption>>('/contacts', {
        query: { q: text, organization_id: organizationId, page_size: 20 },
        signal,
      }),
    enabled: organizationId !== null,
    placeholderData: keepPreviousData,
  })
}

export type SearchResults = components['schemas']['SearchResults']

/**
 * A15: organizations, contacts and deals matching the text, five of each at most. With no text it
 * is the most recent of each. The last answer stays on screen while the next one loads.
 */
export function useSearchLookup(text: string, enabled = true) {
  const q = text.trim()
  return useQuery({
    queryKey: [...queryRoots.search, q],
    queryFn: ({ signal }) => apiFetch<SearchResults>('/search', { query: { q }, signal }),
    enabled,
    placeholderData: keepPreviousData,
  })
}
