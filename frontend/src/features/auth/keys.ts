import { meKey, queryRoots } from '../../api/queryRoots'

export const authKeys = {
  config: [...queryRoots.auth, 'config'] as const,
  me: meKey,
}
