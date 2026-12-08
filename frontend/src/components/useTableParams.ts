import { useCallback, useMemo } from 'react'
import { useSearchParams } from 'react-router-dom'

export type SortOrder = 'asc' | 'desc'

export type TableParams = {
  q: string
  sort: string
  order: SortOrder
  page: number
  /** True when the sort is the one in the URL rather than the default. */
  sortIsExplicit: boolean
  setQuery: (q: string) => void
  setPage: (page: number) => void
  /** T2: ascending, then descending, then back to the default. */
  cycleSort: (column: string) => void
  clearSearch: () => void
}

export type TableDefaults = { sort: string; order: SortOrder }

/** T1, T2 and T3: search, sort and page live in the URL, so a refresh or a shared link keeps them. */
export function useTableParams(defaults: TableDefaults): TableParams {
  const [search, setSearch] = useSearchParams()

  const q = search.get('q') ?? ''
  const rawSort = search.get('sort')
  const rawOrder = search.get('order')
  const sortIsExplicit = rawSort !== null
  const sort = rawSort ?? defaults.sort
  const order: SortOrder = rawSort ? (rawOrder === 'desc' ? 'desc' : 'asc') : defaults.order
  const rawPage = Number(search.get('page') ?? '1')
  const page = Number.isInteger(rawPage) && rawPage >= 1 ? rawPage : 1

  const update = useCallback(
    (changes: Record<string, string | null>, replace = false) => {
      setSearch(
        (current) => {
          const next = new URLSearchParams(current)
          for (const [key, value] of Object.entries(changes)) {
            if (value === null || value === '') next.delete(key)
            else next.set(key, value)
          }
          return next
        },
        { replace },
      )
    },
    [setSearch],
  )

  return useMemo(
    () => ({
      q,
      sort,
      order,
      page,
      sortIsExplicit,
      setQuery: (value: string) =>
        update({ q: value.trim() === '' ? null : value, page: null }, true),
      setPage: (value: number) => update({ page: value <= 1 ? null : String(value) }),
      clearSearch: () => update({ q: null, page: null }),
      cycleSort: (column: string) => {
        if (!sortIsExplicit && column === defaults.sort) {
          // The default column already shows its default direction, so the first click flips it.
          const flipped = defaults.order === 'asc' ? 'desc' : 'asc'
          update({ sort: column, order: flipped, page: null })
        } else if (sort !== column) {
          update({ sort: column, order: 'asc', page: null })
        } else if (order === 'asc') {
          update({ sort: column, order: 'desc', page: null })
        } else {
          update({ sort: null, order: null, page: null })
        }
      },
    }),
    [q, sort, order, page, sortIsExplicit, update, defaults.sort, defaults.order],
  )
}
