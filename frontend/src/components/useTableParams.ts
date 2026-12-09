import { useCallback, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { MAX_PAGE, MAX_SEARCH_LENGTH } from '../lib/limits'

export type SortOrder = 'asc' | 'desc'

export type TableParams = {
  q: string
  sort: string
  order: SortOrder
  page: number
  /** The status or stage chosen above the table. Empty means all. */
  filter: string
  /** A yes/no filter in the URL, such as `?late=true` on the deals list. */
  flag: boolean
  setQuery: (q: string) => void
  setPage: (page: number) => void
  setFilter: (value: string) => void
  setFlag: (value: boolean) => void
  /** T2: ascending, then descending, then back to the default. */
  cycleSort: (column: string) => void
  clearSearch: () => void
}

export type TableDefaults = { sort: string; order: SortOrder }

/** The raw state of a table: what is in the URL, or in memory for tables inside a page. */
type TableState = {
  q: string
  sort: string | null
  order: string | null
  page: number
  filter: string
  flag: boolean
}

type Changes = Partial<Record<keyof TableState, string | number | null>>

/** The next state when a heading is clicked (T2, AMB-45). */
function sortChange(state: TableState, defaults: TableDefaults, column: string): Changes {
  const explicit = state.sort !== null
  const sort = state.sort ?? defaults.sort
  const order = explicit ? (state.order === 'desc' ? 'desc' : 'asc') : defaults.order
  if (!explicit && column === defaults.sort) {
    // The default column already shows its default direction, so the first click flips it.
    return { sort: column, order: defaults.order === 'asc' ? 'desc' : 'asc', page: null }
  }
  if (sort !== column) return { sort: column, order: 'asc', page: null }
  if (order === 'asc') return { sort: column, order: 'desc', page: null }
  return { sort: null, order: null, page: null }
}

function build(
  state: TableState,
  defaults: TableDefaults,
  apply: (changes: Changes, replace?: boolean) => void,
): TableParams {
  const order: SortOrder = state.sort ? (state.order === 'desc' ? 'desc' : 'asc') : defaults.order
  return {
    q: state.q,
    sort: state.sort ?? defaults.sort,
    order,
    page: state.page,
    filter: state.filter,
    flag: state.flag,
    setQuery: (value) => apply({ q: value.trim() === '' ? null : value, page: null }, true),
    setPage: (value) => apply({ page: value <= 1 ? null : value }),
    setFilter: (value) => apply({ filter: value === '' ? null : value, page: null }),
    setFlag: (value) => apply({ flag: value ? 'true' : null, page: null }),
    clearSearch: () => apply({ q: null, page: null }),
    cycleSort: (column) => apply(sortChange(state, defaults, column)),
  }
}

/** T1 to T3: search, sort, page and filter live in the URL, so a refresh or a shared link keeps them. */
export function useTableParams(
  defaults: TableDefaults,
  filterName = 'status',
  flagName = 'late',
): TableParams {
  const [search, setSearch] = useSearchParams()
  const rawPage = Number(search.get('page') ?? '1')
  const q = (search.get('q') ?? '').slice(0, MAX_SEARCH_LENGTH)
  const sort = search.get('sort')
  const order = search.get('order')
  const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= MAX_PAGE ? rawPage : 1
  const filter = search.get(filterName) ?? ''
  const flag = search.get(flagName) === 'true'

  const apply = useCallback(
    (changes: Changes, replace = false) => {
      setSearch(
        (current) => {
          const next = new URLSearchParams(current)
          for (const [key, value] of Object.entries(changes)) {
            const name = key === 'filter' ? filterName : key === 'flag' ? flagName : key
            if (value === null || value === undefined || value === '') next.delete(name)
            else next.set(name, String(value))
          }
          return next
        },
        { replace },
      )
    },
    [setSearch, filterName, flagName],
  )

  const { sort: defaultSort, order: defaultOrder } = defaults
  return useMemo(
    () =>
      build(
        { q, sort, order, page, filter, flag },
        { sort: defaultSort, order: defaultOrder },
        apply,
      ),
    [q, sort, order, page, filter, flag, defaultSort, defaultOrder, apply],
  )
}

/**
 * The same, kept in memory. For tables inside a record page (AMB-29), so two of them on one page
 * do not fight over the URL.
 */
export function useLocalTableParams(defaults: TableDefaults): TableParams {
  const [state, setState] = useState<TableState>({
    q: '',
    sort: null,
    order: null,
    page: 1,
    filter: '',
    flag: false,
  })
  const apply = useCallback((changes: Changes) => {
    setState((current) => {
      const next = { ...current }
      for (const [key, value] of Object.entries(changes)) {
        const empty = value === null || value === undefined || value === ''
        if (key === 'page') next.page = empty ? 1 : Number(value)
        else if (key === 'sort' || key === 'order') next[key] = empty ? null : String(value)
        else if (key === 'flag') next.flag = value === 'true'
        else next[key as 'q' | 'filter'] = empty ? '' : String(value)
      }
      return next
    })
  }, [])
  const { sort: defaultSort, order: defaultOrder } = defaults
  return useMemo(
    () => build(state, { sort: defaultSort, order: defaultOrder }, apply),
    [state, defaultSort, defaultOrder, apply],
  )
}
