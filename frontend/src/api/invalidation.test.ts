import { QueryClient } from '@tanstack/react-query'
import { describe, expect, it, vi } from 'vitest'
import { type Action, invalidateAfter, refreshes } from './invalidation'
import { queryRoots } from './queryRoots'

async function refreshed(action: Action): Promise<unknown[]> {
  const client = new QueryClient()
  const spy = vi.spyOn(client, 'invalidateQueries').mockResolvedValue()
  await invalidateAfter(client, action)
  return spy.mock.calls.map(([filters]) => filters?.queryKey)
}

describe('cache invalidation map', () => {
  it('[A5] saving an organization refreshes the screens that show its name', async () => {
    expect(await refreshed('organization.saved')).toEqual([
      queryRoots.organizations,
      queryRoots.contacts,
      queryRoots.deals,
      queryRoots.pipeline,
      queryRoots.search,
    ])
  })

  it('[A6] archiving an organization refreshes everything it hides', async () => {
    expect(await refreshed('organization.archived')).toEqual([
      queryRoots.organizations,
      queryRoots.contacts,
      queryRoots.deals,
      queryRoots.activities,
      queryRoots.followUps,
      queryRoots.pipeline,
      queryRoots.dashboard,
      queryRoots.search,
    ])
  })

  it('[A6] every root an action names exists', () => {
    for (const roots of Object.values(refreshes)) {
      for (const root of roots) expect(queryRoots).toHaveProperty(root)
    }
  })

  it('[A6] leaves named queries unfetched, and marks them stale instead', async () => {
    const client = new QueryClient()
    const calls: { queryKey?: unknown; refetchType?: string; hides?: boolean }[] = []
    vi.spyOn(client, 'invalidateQueries').mockImplementation((filters) => {
      const hidden = ['organizations', 'detail', 7]
      calls.push({
        queryKey: filters?.queryKey,
        refetchType: filters?.refetchType,
        hides: filters?.predicate
          ? !filters.predicate({ queryKey: hidden } as unknown as Parameters<
              NonNullable<typeof filters.predicate>
            >[0])
          : undefined,
      })
      return Promise.resolve()
    })
    await invalidateAfter(client, 'organization.archived', [['organizations', 'detail', 7]])
    // The organizations root skips the detail page that was just archived...
    expect(calls[0]).toMatchObject({ queryKey: queryRoots.organizations, hides: true })
    // ...and that page is marked stale without being fetched.
    expect(calls.at(-1)).toMatchObject({
      queryKey: ['organizations', 'detail', 7],
      refetchType: 'none',
    })
  })
})
