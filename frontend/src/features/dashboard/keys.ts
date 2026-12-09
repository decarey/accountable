import { queryRoots } from '../../api/queryRoots'

export const dashboardKeys = {
  summary: [...queryRoots.dashboard, 'summary'] as const,
  settings: [...queryRoots.settings] as const,
}
