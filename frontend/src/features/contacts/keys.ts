import { queryRoots } from '../../api/queryRoots'

export type ContactListParams = {
  q: string
  sort: string
  order: string
  page: number
  status: string
  organizationId?: number
}

export const contactKeys = {
  all: queryRoots.contacts,
  list: (params: ContactListParams) => [...queryRoots.contacts, 'list', params] as const,
  detail: (id: number) => [...queryRoots.contacts, 'detail', id] as const,
  archivePreview: (id: number) => [...queryRoots.contacts, 'archive-preview', id] as const,
}
