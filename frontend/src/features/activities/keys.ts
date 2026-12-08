import { queryRoots, timelineKey } from '../../api/queryRoots'

export type TimelineKind = 'contact' | 'deal' | 'organization'
export type TimelineScope = { kind: TimelineKind; id: number }

export const activityKeys = {
  all: queryRoots.activities,
  timeline: (scope: TimelineScope) => timelineKey(scope.kind, scope.id),
  followUps: (limit?: number) => [...queryRoots.followUps, limit ?? 'all'] as const,
}
