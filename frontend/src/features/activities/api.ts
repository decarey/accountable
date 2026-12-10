import { type QueryClient, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiFetch } from '../../api/client'
import { invalidateAfter } from '../../api/invalidation'
import { meKey } from '../../api/queryRoots'
import type { components } from '../../api/schema'
import { type TimelineScope, activityKeys } from './keys'

export type Activity = components['schemas']['ActivityRead']
export type ActivityInput = components['schemas']['ActivityCreate']
export type ActivityChanges = components['schemas']['ActivityUpdate']
export type FollowUps = components['schemas']['FollowUps']

const PATHS = { contact: 'contacts', deal: 'deals', organization: 'organizations' } as const

export function useTimeline(scope: TimelineScope) {
  return useQuery({
    queryKey: activityKeys.timeline(scope),
    queryFn: ({ signal }) =>
      apiFetch<Activity[]>(`/${PATHS[scope.kind]}/${scope.id}/activities`, { signal }),
  })
}

/** A11: open follow-ups, oldest first. `limit` leaves the total in place. */
export function useFollowUps(limit?: number) {
  return useQuery({
    queryKey: activityKeys.followUps(limit),
    queryFn: ({ signal }) => apiFetch<FollowUps>('/follow-ups', { query: { limit }, signal }),
  })
}

let temporaryId = 0

/** The signed-in person, named on an entry before the server has saved it (TL2). */
function whoIsAdding(client: QueryClient): Activity['created_by'] {
  const me = client.getQueryData<Activity['created_by']>(meKey)
  return me ? { id: me.id, name: me.name } : { id: 0, name: '' }
}

/**
 * TL1: the entry is on the timeline the moment Log is pressed, as a temporary row that the saved
 * one replaces. If the save fails the row is taken off again and the caller shows the error.
 */
export function useCreateActivity(scope?: TimelineScope) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (input: Partial<ActivityInput>) =>
      apiFetch<Activity>('/activities', { method: 'POST', body: input }),
    onMutate: async (input) => {
      if (!scope) return { previous: undefined }
      const key = activityKeys.timeline(scope)
      await client.cancelQueries({ queryKey: key })
      const previous = client.getQueryData<Activity[]>(key)
      const now = new Date().toISOString()
      const temporary: Activity = {
        id: --temporaryId, // negative, so it never matches a real one
        kind: 'user',
        type: input.type ?? 'note',
        description: input.description ?? '',
        occurred_at: input.occurred_at ?? now,
        follow_up_date: input.follow_up_date ?? null,
        done: false,
        overdue: false,
        days_overdue: 0,
        contact_id: input.contact_id ?? null,
        contact: null,
        deal_id: input.deal_id ?? null,
        deal: null,
        created_at: now,
        updated_at: now,
        created_by: whoIsAdding(client),
      }
      client.setQueryData<Activity[]>(key, [temporary, ...(previous ?? [])])
      return { previous }
    },
    onError: (_error, _input, context) => {
      if (scope && context?.previous) {
        client.setQueryData(activityKeys.timeline(scope), context.previous)
      }
    },
    onSettled: () => invalidateAfter(client, 'activity.saved'),
  })
}

export function useUpdateActivity(id: number) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (changes: ActivityChanges) =>
      apiFetch<Activity>(`/activities/${id}`, { method: 'PATCH', body: changes }),
    // QB2: ticking a follow-up off, or back on, shows at once on every timeline that holds it. If
    // the save fails the timelines go back to how they were.
    onMutate: async (changes) => {
      const done = changes.done
      if (done === undefined || done === null) return { snapshots: [] }
      await client.cancelQueries({ queryKey: activityKeys.all })
      const snapshots = client.getQueriesData<Activity[]>({ queryKey: activityKeys.all })
      for (const [key, list] of snapshots) {
        if (!Array.isArray(list)) continue
        client.setQueryData<Activity[]>(
          key,
          list.map((entry) => (entry.id === id ? { ...entry, done } : entry)),
        )
      }
      return { snapshots }
    },
    onError: (_error, _changes, context) => {
      for (const [key, list] of context?.snapshots ?? []) client.setQueryData(key, list)
    },
    onSettled: () => invalidateAfter(client, 'activity.saved'),
  })
}

export function useArchiveActivity() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (id: number) => apiFetch(`/activities/${id}`, { method: 'DELETE' }),
    onSuccess: () => invalidateAfter(client, 'activity.saved'),
  })
}

/** D6: tick a follow-up off, or put it back (Undo). The id comes with the call, so a list can share one. */
export function useSetFollowUpDone() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: ({ id, done }: { id: number; done: boolean }) =>
      apiFetch<Activity>(`/activities/${id}`, { method: 'PATCH', body: { done } }),
    onSuccess: () => invalidateAfter(client, 'activity.saved'),
  })
}
