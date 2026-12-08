/**
 * Which cached data each action refreshes, across features, in one place (PLAN 1.0).
 * When an action changes data that another screen shows, list that screen's root here.
 */
import type { QueryClient } from '@tanstack/react-query'
import { type QueryRoot, queryRoots } from './queryRoots'

export const refreshes = {
  // The organization's name appears on contacts, deals and cards, and in search.
  'organization.saved': ['organizations', 'contacts', 'deals', 'pipeline', 'search'],
  // Archiving an organization hides its contacts, deals and activities everywhere (R3).
  'organization.archived': [
    'organizations',
    'contacts',
    'deals',
    'activities',
    'followUps',
    'pipeline',
    'dashboard',
    'search',
  ],
  // A contact's name and organization appear on deals, cards, the organization's contact count and search.
  'contact.saved': ['contacts', 'organizations', 'deals', 'pipeline', 'dashboard', 'search'],
  // Archiving a contact hides its activities everywhere (R3); its deals stay, without the contact.
  'contact.archived': [
    'contacts',
    'organizations',
    'deals',
    'activities',
    'followUps',
    'pipeline',
    'dashboard',
    'search',
  ],
  // A logged, edited or deleted entry is on timelines, follow-up lists and the dashboard.
  'activity.saved': ['activities', 'followUps', 'dashboard'],
  // A deal shows in the organization's and contact's counts, on the board and the dashboard, and a
  // stage change adds a timeline line, so everything that lists any of those refreshes.
  'deal.saved': [
    'deals',
    'organizations',
    'contacts',
    'activities',
    'pipeline',
    'dashboard',
    'search',
  ],
  // Archiving a deal also hides its activities and their follow-ups (R3).
  'deal.archived': [
    'deals',
    'organizations',
    'contacts',
    'activities',
    'followUps',
    'pipeline',
    'dashboard',
    'search',
  ],
} as const satisfies Record<string, readonly QueryRoot[]>

export type Action = keyof typeof refreshes

function startsWith(key: readonly unknown[], prefix: readonly unknown[]): boolean {
  return prefix.every((part, index) => JSON.stringify(key[index]) === JSON.stringify(part))
}

/**
 * Refresh everything an action touches. `except` names queries that must not be fetched again,
 * such as the page of a record that was just archived (it would only answer "not found").
 * Those are marked stale instead, so the next visit fetches fresh.
 */
export async function invalidateAfter(
  client: QueryClient,
  action: Action,
  except: readonly (readonly unknown[])[] = [],
): Promise<void> {
  const skipped = (key: readonly unknown[]) => except.some((prefix) => startsWith(key, prefix))
  await Promise.all([
    ...refreshes[action].map((root) =>
      client.invalidateQueries({
        queryKey: queryRoots[root],
        predicate: (query) => !skipped(query.queryKey),
      }),
    ),
    ...except.map((key) => client.invalidateQueries({ queryKey: key, refetchType: 'none' })),
  ])
}
