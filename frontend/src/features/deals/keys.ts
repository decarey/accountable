import { queryRoots } from '../../api/queryRoots'

export type DealListParams = {
  q: string
  sort: string
  order: string
  page: number
  stage: string
  late: boolean
  organizationId?: number
  contactId?: number
}

export const dealKeys = {
  all: queryRoots.deals,
  list: (params: DealListParams) => [...queryRoots.deals, 'list', params] as const,
  detail: (id: number) => [...queryRoots.deals, 'detail', id] as const,
  archivePreview: (id: number) => [...queryRoots.deals, 'archive-preview', id] as const,
}
