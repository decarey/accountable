/**
 * The first part of every query key. Features build their own keys on these, and `invalidation.ts`
 * uses them to refresh other features' data without importing those features.
 */
export const queryRoots = {
  organizations: ['organizations'],
  contacts: ['contacts'],
  deals: ['deals'],
  activities: ['activities'],
  followUps: ['follow-ups'],
  pipeline: ['pipeline'],
  dashboard: ['dashboard'],
  search: ['search'],
  settings: ['settings'],
} as const

/**
 * The key of one record's timeline. The record's own archive uses it too, to leave that timeline
 * alone, since it would only answer "not found".
 */
export const timelineKey = (kind: 'contact' | 'deal' | 'organization', id: number) =>
  [...queryRoots.activities, kind, id] as const

export type QueryRoot = keyof typeof queryRoots
