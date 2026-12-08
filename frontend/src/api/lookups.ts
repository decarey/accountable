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
