import { queryRoots } from '../../api/queryRoots'

export type OrganizationListParams = { q: string; sort: string; order: string; page: number }

export const organizationKeys = {
  all: queryRoots.organizations,
  list: (params: OrganizationListParams) => [...queryRoots.organizations, 'list', params] as const,
  detail: (id: number) => [...queryRoots.organizations, 'detail', id] as const,
  industries: () => [...queryRoots.organizations, 'industries'] as const,
  archivePreview: (id: number) => [...queryRoots.organizations, 'archive-preview', id] as const,
}
