import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiFetch } from '../../api/client'
import { invalidateAfter } from '../../api/invalidation'
import { timelineKey } from '../../api/queryRoots'
import type { components } from '../../api/schema'
import { PAGE_SIZE } from '../../components/DataTable'
import { type ContactListParams, contactKeys } from './keys'

export type Contact = components['schemas']['ContactRead']
export type ContactInput = components['schemas']['ContactCreate']
export type ContactPage = components['schemas']['Page_ContactRead_']
export type ArchiveCounts = components['schemas']['ArchiveCounts']

export function useContacts(params: ContactListParams) {
  const { organizationId, ...rest } = params
  return useQuery({
    queryKey: contactKeys.list(params),
    queryFn: ({ signal }) =>
      apiFetch<ContactPage>('/contacts', {
        query: { ...rest, organization_id: organizationId, page_size: PAGE_SIZE },
        signal,
      }),
    placeholderData: keepPreviousData, // T3: no jump between pages
  })
}

export function useContact(id: number) {
  return useQuery({
    queryKey: contactKeys.detail(id),
    queryFn: ({ signal }) => apiFetch<Contact>(`/contacts/${id}`, { signal }),
    retry: false,
  })
}

export function useArchiveContactPreview(id: number | null) {
  return useQuery({
    queryKey: contactKeys.archivePreview(id ?? 0),
    queryFn: ({ signal }) => apiFetch<ArchiveCounts>(`/contacts/${id}/archive-preview`, { signal }),
    enabled: id !== null,
    gcTime: 0, // the counts must be fresh each time the dialog opens
  })
}

export function useSaveContact(id: number | null) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (input: Partial<ContactInput>) =>
      id === null
        ? apiFetch<Contact>('/contacts', { method: 'POST', body: input })
        : apiFetch<Contact>(`/contacts/${id}`, { method: 'PATCH', body: input }),
    onSuccess: () => invalidateAfter(client, 'contact.saved'),
  })
}

export function useArchiveContact() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (id: number) => apiFetch<ArchiveCounts>(`/contacts/${id}`, { method: 'DELETE' }),
    onSuccess: (_counts, id) =>
      invalidateAfter(client, 'contact.archived', [
        contactKeys.detail(id),
        contactKeys.archivePreview(id),
        timelineKey('contact', id),
      ]),
  })
}
