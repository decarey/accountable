import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiFetch } from '../../api/client'
import { invalidateAfter } from '../../api/invalidation'
import { timelineKey } from '../../api/queryRoots'
import type { components } from '../../api/schema'
import { PAGE_SIZE } from '../../components/DataTable'
import { type OrganizationListParams, organizationKeys } from './keys'

export type Organization = components['schemas']['OrganizationRead']
export type OrganizationInput = components['schemas']['OrganizationCreate']
export type OrganizationPage = components['schemas']['Page_OrganizationRead_']
export type ArchiveCounts = components['schemas']['ArchiveCounts']

export function useOrganizations(params: OrganizationListParams) {
  return useQuery({
    queryKey: organizationKeys.list(params),
    queryFn: ({ signal }) =>
      apiFetch<OrganizationPage>('/organizations', {
        query: { ...params, page_size: PAGE_SIZE },
        signal,
      }),
    placeholderData: keepPreviousData, // T3: no jump between pages
  })
}

export function useOrganization(id: number) {
  return useQuery({
    queryKey: organizationKeys.detail(id),
    queryFn: ({ signal }) => apiFetch<Organization>(`/organizations/${id}`, { signal }),
    retry: false,
  })
}

export function useIndustries(enabled: boolean) {
  return useQuery({
    queryKey: organizationKeys.industries(),
    queryFn: ({ signal }) => apiFetch<string[]>('/organizations/industries', { signal }),
    enabled,
  })
}

export function useArchivePreview(id: number | null) {
  return useQuery({
    queryKey: organizationKeys.archivePreview(id ?? 0),
    queryFn: ({ signal }) =>
      apiFetch<ArchiveCounts>(`/organizations/${id}/archive-preview`, { signal }),
    enabled: id !== null,
    gcTime: 0, // the counts must be fresh each time the dialog opens
  })
}

export function useSaveOrganization(id: number | null) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (input: Partial<OrganizationInput>) =>
      id === null
        ? apiFetch<Organization>('/organizations', { method: 'POST', body: input })
        : apiFetch<Organization>(`/organizations/${id}`, { method: 'PATCH', body: input }),
    onSuccess: () => invalidateAfter(client, 'organization.saved'),
  })
}

export function useArchiveOrganization() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (id: number) =>
      apiFetch<ArchiveCounts>(`/organizations/${id}`, { method: 'DELETE' }),
    onSuccess: (_counts, id) =>
      invalidateAfter(client, 'organization.archived', [
        organizationKeys.detail(id),
        organizationKeys.archivePreview(id),
        timelineKey('organization', id),
      ]),
  })
}
