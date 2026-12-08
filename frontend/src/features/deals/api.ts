import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiFetch } from '../../api/client'
import { invalidateAfter } from '../../api/invalidation'
import { timelineKey } from '../../api/queryRoots'
import type { components } from '../../api/schema'
import { PAGE_SIZE } from '../../components/DataTable'
import { type DealListParams, dealKeys } from './keys'

export type Deal = components['schemas']['DealRead']
export type DealInput = components['schemas']['DealCreate']
export type DealPage = components['schemas']['Page_DealRead_']
export type ArchiveCounts = components['schemas']['ArchiveCounts']

export function useDeals(params: DealListParams) {
  const { organizationId, contactId, late, ...rest } = params
  return useQuery({
    queryKey: dealKeys.list(params),
    queryFn: ({ signal }) =>
      apiFetch<DealPage>('/deals', {
        query: {
          ...rest,
          late: late ? true : undefined,
          organization_id: organizationId,
          contact_id: contactId,
          page_size: PAGE_SIZE,
        },
        signal,
      }),
    placeholderData: keepPreviousData, // T3: no jump between pages
  })
}

export function useDeal(id: number) {
  return useQuery({
    queryKey: dealKeys.detail(id),
    queryFn: ({ signal }) => apiFetch<Deal>(`/deals/${id}`, { signal }),
    retry: false,
  })
}

export function useArchiveDealPreview(id: number | null) {
  return useQuery({
    queryKey: dealKeys.archivePreview(id ?? 0),
    queryFn: ({ signal }) => apiFetch<ArchiveCounts>(`/deals/${id}/archive-preview`, { signal }),
    enabled: id !== null,
    gcTime: 0, // the counts must be fresh each time the dialog opens
  })
}

export function useSaveDeal(id: number | null) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (input: Partial<DealInput>) =>
      id === null
        ? apiFetch<Deal>('/deals', { method: 'POST', body: input })
        : apiFetch<Deal>(`/deals/${id}`, { method: 'PATCH', body: input }),
    onSuccess: () => invalidateAfter(client, 'deal.saved'),
  })
}

/** DP1: the stage stepper. Sends only the stage, so the server applies its own probability (AMB-10). */
export function useChangeStage(id: number) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (stage: string) =>
      apiFetch<Deal>(`/deals/${id}`, { method: 'PATCH', body: { stage } }),
    onSuccess: () => invalidateAfter(client, 'deal.saved'),
  })
}

export function useArchiveDeal() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (id: number) => apiFetch<ArchiveCounts>(`/deals/${id}`, { method: 'DELETE' }),
    onSuccess: (_counts, id) =>
      invalidateAfter(client, 'deal.archived', [
        dealKeys.detail(id),
        dealKeys.archivePreview(id),
        timelineKey('deal', id),
      ]),
  })
}
