import {
  type ColumnDef,
  flexRender,
  getCoreRowModel,
  type Row,
  useReactTable,
} from '@tanstack/react-table'
import clsx from 'clsx'
import { type KeyboardEvent, type ReactNode, useEffect, useRef, useState } from 'react'
import { formatNumber } from '../lib/format'
import { IconButton } from './Button'
import { EmptyState } from './EmptyState'
import { ErrorState } from './ErrorState'
import {
  ArrowDownIcon,
  ArrowUpIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ChevronsLeftIcon,
  ChevronsRightIcon,
  EditIcon,
  SearchIcon,
  TrashIcon,
} from './icons'
import { Skeleton } from './Skeleton'
import type { TableParams } from './useTableParams'
import { MAX_SEARCH_LENGTH } from '../lib/limits'

export const PAGE_SIZE = 25

/** What a column adds to TanStack's definition. `sortKey` is the name the API sorts by. */
declare module '@tanstack/react-table' {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  interface ColumnMeta<TData, TValue> {
    sortKey?: string
    align?: 'right'
    className?: string
    /** The main text column: may wrap, so a very long name does not push the others off screen. */
    wrap?: boolean
  }
}

export type DataTableProps<T extends { id: number }> = {
  /** "organization", for "No organizations yet" and screen reader labels. */
  noun: string
  nounPlural: string
  columns: ColumnDef<T, unknown>[]
  rows: T[] | undefined
  total: number | undefined
  params: TableParams
  isLoading: boolean
  isError: boolean
  onRetry: () => void
  onOpen: (row: T) => void
  onEdit: (row: T) => void
  onDelete: (row: T) => void
  /** Names a row for its buttons, such as "Acme Ltd". */
  rowName: (row: T) => string
  /** Filters beside the search box (the contact status filter, for instance). */
  filters?: ReactNode
  /** The Add button's action, used in the empty state. */
  onAdd: () => void
  addLabel: string
  searchLabel: string
  /** A row to flash after it is created or changed (T5). */
  highlightId?: number | null
  /** True when filters other than the search are narrowing the list. */
  hasFilters?: boolean
  /** For a table inside a record page: no search box, tighter rows, and paging only if needed. */
  compact?: boolean
}

/**
 * The shared table (spec section 3): search in the URL, sortable headings, server paging,
 * clickable rows with Edit and Delete, empty and error states, sticky header, arrow keys.
 */
export function DataTable<T extends { id: number }>(props: DataTableProps<T>) {
  const {
    noun,
    nounPlural,
    columns,
    rows,
    total,
    params,
    isLoading,
    isError,
    onRetry,
    onOpen,
    onEdit,
    onDelete,
    rowName,
    filters,
    onAdd,
    addLabel,
    searchLabel,
    highlightId,
    hasFilters = false,
    compact = false,
  } = props

  // TanStack Table's hook can't be auto-memoised by the React Compiler; it is skipped for this
  // component, which is fine.
  // eslint-disable-next-line react-hooks/incompatible-library
  const table = useReactTable({
    data: rows ?? [],
    columns,
    getCoreRowModel: getCoreRowModel(),
    manualSorting: true,
    manualPagination: true,
    getRowId: (row) => String(row.id),
  })

  const { empty, noneAtAll } = emptinessOf(rows, isLoading || isError, params, hasFilters)

  const bodyRef = useRef<HTMLTableSectionElement>(null)

  function focusRow(index: number) {
    const target = bodyRef.current?.querySelectorAll<HTMLTableRowElement>('tr[data-row]')[index]
    target?.focus()
  }

  function onRowKeyDown(event: KeyboardEvent<HTMLTableRowElement>, row: Row<T>, index: number) {
    if (event.target !== event.currentTarget) return // a button inside the row has its own keys
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      focusRow(index + 1)
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      focusRow(index - 1)
    } else if (event.key === 'Enter') {
      event.preventDefault()
      onOpen(row.original)
    }
  }

  return (
    <div>
      {compact ? null : (
        <div className="mb-4 flex flex-wrap items-center gap-3">
          <SearchBox label={searchLabel} value={params.q} onCommit={params.setQuery} />
          {filters}
        </div>
      )}

      {empty ? (
        <EmptyTable
          compact={compact}
          noneAtAll={noneAtAll}
          query={params.q.trim()}
          nounPlural={nounPlural}
          addLabel={addLabel}
          onAdd={onAdd}
          onClearSearch={params.clearSearch}
        />
      ) : isError ? (
        <ErrorState message={`The ${nounPlural} didn't load.`} onRetry={onRetry} />
      ) : (
        <>
          <div
            className={clsx(
              'overflow-auto rounded-control',
              !compact && 'max-h-[calc(100vh-17rem)] min-h-40',
            )}
          >
            <table className="w-full border-separate border-spacing-0 text-left text-[0.93rem]">
              <thead>
                {table.getHeaderGroups().map((group) => (
                  <tr key={group.id}>
                    {group.headers.map((header) => {
                      const meta = header.column.columnDef.meta
                      const sortKey = meta?.sortKey
                      const active = sortKey !== undefined && sortKey === params.sort
                      return (
                        <th
                          key={header.id}
                          scope="col"
                          aria-sort={
                            active
                              ? params.order === 'asc'
                                ? 'ascending'
                                : 'descending'
                              : undefined
                          }
                          className={clsx(
                            'sticky top-0 z-10 bg-panel px-2.5 py-2.5 text-[0.78rem] whitespace-nowrap font-semibold tracking-wide text-midnight-soft uppercase shadow-[0_1px_0_var(--color-sea-mist)]',
                            meta?.align === 'right' && 'text-right',
                          )}
                        >
                          {header.isPlaceholder ? null : sortKey ? (
                            <button
                              type="button"
                              onClick={() => params.cycleSort(sortKey)}
                              className={clsx(
                                'inline-flex items-center gap-1 rounded-md uppercase transition-colors hover:text-midnight',
                                active && 'text-midnight',
                              )}
                            >
                              {flexRender(header.column.columnDef.header, header.getContext())}
                              {active ? (
                                params.order === 'asc' ? (
                                  <ArrowUpIcon className="h-3.5 w-3.5" />
                                ) : (
                                  <ArrowDownIcon className="h-3.5 w-3.5" />
                                )
                              ) : null}
                            </button>
                          ) : (
                            flexRender(header.column.columnDef.header, header.getContext())
                          )}
                        </th>
                      )
                    })}
                    <th
                      scope="col"
                      className="sticky top-0 z-10 w-24 bg-panel shadow-[0_1px_0_var(--color-sea-mist)]"
                    >
                      <span className="sr-only">Actions</span>
                    </th>
                  </tr>
                ))}
              </thead>
              <tbody ref={bodyRef}>
                {isLoading || rows === undefined ? (
                  <SkeletonRows columns={columns.length} />
                ) : (
                  table
                    .getRowModel()
                    .rows.map((row, index) => (
                      <TableRow
                        key={row.id}
                        row={row}
                        index={index}
                        highlighted={highlightId === row.original.id}
                        onOpen={() => onOpen(row.original)}
                        onKeyDown={onRowKeyDown}
                        name={rowName(row.original)}
                        noun={noun}
                        compact={compact}
                        onEdit={() => onEdit(row.original)}
                        onDelete={() => onDelete(row.original)}
                      />
                    ))
                )}
              </tbody>
            </table>
          </div>
          {needsPager(compact, total) ? (
            <Pager params={params} total={total} count={rows?.length ?? 0} loading={isLoading} />
          ) : null}
        </>
      )}
    </div>
  )
}

/**
 * T7: `empty` is a loaded page with no rows; `noneAtAll` is when that is because there are no
 * records yet, rather than because a search or filter matched nothing.
 */
function emptinessOf(
  rows: unknown[] | undefined,
  notLoaded: boolean,
  params: { q: string; page: number },
  hasFilters: boolean,
) {
  const empty = !notLoaded && rows !== undefined && rows.length === 0
  const narrowed = params.q.trim() !== '' || hasFilters || params.page !== 1
  return { empty, noneAtAll: empty && !narrowed }
}

/** A compact table that fits on one page has no pager. */
function needsPager(compact: boolean, total: number | undefined): boolean {
  return !compact || (total ?? 0) > PAGE_SIZE
}

/** Placeholder rows while the first page loads (R8: skeletons, not spinners). */
function SkeletonRows({ columns }: { columns: number }) {
  return Array.from({ length: 8 }, (_, index) => (
    <tr key={index} aria-hidden="true">
      {Array.from({ length: columns }, (_, cell) => (
        <td key={cell} className="px-3 py-3.5">
          <Skeleton className="h-4 w-full max-w-40" />
        </td>
      ))}
      <td className="px-3 py-3.5" />
    </tr>
  ))
}

/** T7: no records at all, with the button to add the first; or no matches, with Clear search. */
function EmptyTable({
  compact,
  noneAtAll,
  query,
  nounPlural,
  addLabel,
  onAdd,
  onClearSearch,
}: {
  compact: boolean
  noneAtAll: boolean
  query: string
  nounPlural: string
  addLabel: string
  onAdd: () => void
  onClearSearch: () => void
}) {
  if (noneAtAll) {
    return (
      <EmptyState
        compact={compact}
        title={`No ${nounPlural} yet.`}
        text={`Add the first one.`}
        action={
          <button
            type="button"
            onClick={onAdd}
            className="rounded-control bg-sea-green px-4 py-2.5 text-[0.92rem] font-medium text-midnight transition-colors hover:bg-sea-green/85"
          >
            {addLabel}
          </button>
        }
      />
    )
  }
  if (query === '') {
    return (
      <EmptyState
        compact={compact}
        title={`No ${nounPlural} match.`}
        text="Try changing the filters."
      />
    )
  }
  return (
    <EmptyState
      compact={compact}
      title={`Nothing matches '${query}'.`}
      action={
        <button
          type="button"
          onClick={onClearSearch}
          className="rounded-control bg-page px-4 py-2.5 text-[0.92rem] font-medium text-midnight transition-colors hover:bg-sea-mist/60"
        >
          Clear search
        </button>
      }
    />
  )
}

function TableRow<T extends { id: number }>({
  row,
  index,
  highlighted,
  onOpen,
  onKeyDown,
  name,
  noun,
  compact,
  onEdit,
  onDelete,
}: {
  row: Row<T>
  index: number
  highlighted: boolean
  onOpen: () => void
  onKeyDown: (event: KeyboardEvent<HTMLTableRowElement>, row: Row<T>, index: number) => void
  name: string
  noun: string
  compact: boolean
  onEdit: () => void
  onDelete: () => void
}) {
  const ref = useRef<HTMLTableRowElement>(null)
  useEffect(() => {
    if (highlighted) ref.current?.scrollIntoView({ block: 'nearest' })
  }, [highlighted])

  return (
    <tr
      ref={ref}
      data-row
      data-row-id={row.original.id}
      tabIndex={index === 0 ? 0 : -1}
      aria-label={name}
      onClick={(event) => {
        // T4: anywhere on the row opens it, except the buttons and links inside it.
        if ((event.target as HTMLElement).closest('button, a, input, select')) return
        onOpen()
      }}
      onKeyDown={(event) => onKeyDown(event, row, index)}
      className={clsx(
        'group cursor-pointer transition-colors hover:bg-page focus-visible:bg-page focus-visible:outline-none focus-visible:[box-shadow:inset_0_0_0_2px_var(--color-cerulean)]',
        highlighted && 'animate-row-highlight',
      )}
    >
      {row.getVisibleCells().map((cell) => (
        <td
          key={cell.id}
          className={clsx(
            compact ? 'px-2.5 py-2 align-middle' : 'px-2.5 py-3 align-middle',
            cell.column.columnDef.meta?.wrap ? 'min-w-36' : 'whitespace-nowrap',
            cell.column.columnDef.meta?.align === 'right' && 'text-right tabular-nums',
            cell.column.columnDef.meta?.className,
          )}
        >
          {flexRender(cell.column.columnDef.cell, cell.getContext())}
        </td>
      ))}
      <td className="px-2 py-1.5">
        <div className="flex justify-end">
          <IconButton icon={EditIcon} label={`Edit ${noun} ${name}`} onClick={onEdit} />
          <IconButton
            icon={TrashIcon}
            label={`Delete ${noun} ${name}`}
            tone="danger"
            onClick={onDelete}
          />
        </div>
      </td>
    </tr>
  )
}

function SearchBox({
  label,
  value,
  onCommit,
}: {
  label: string
  value: string
  onCommit: (value: string) => void
}) {
  const [text, setText] = useState(value)
  const committed = useRef(value)

  // The URL changed from outside (Clear search, back button): follow it.
  useEffect(() => {
    if (value !== committed.current) {
      committed.current = value
      setText(value)
    }
  }, [value])

  // T1: filter 250 ms after the last keystroke.
  useEffect(() => {
    if (text === committed.current) return
    const timer = window.setTimeout(() => {
      committed.current = text
      onCommit(text)
    }, 250)
    return () => window.clearTimeout(timer)
  }, [text, onCommit])

  return (
    <label className="relative block w-full max-w-sm">
      <span className="sr-only">{label}</span>
      <SearchIcon className="pointer-events-none absolute top-1/2 left-3.5 h-[18px] w-[18px] -translate-y-1/2 text-midnight-soft" />
      <input
        type="search"
        maxLength={MAX_SEARCH_LENGTH}
        value={text}
        placeholder={label}
        onChange={(event) => setText(event.target.value)}
        className="w-full rounded-control bg-page py-2.5 pr-3 pl-10 text-[0.95rem] transition-shadow placeholder:text-midnight-soft/70 focus:bg-white focus:shadow-[0_0_0_2px_var(--color-cerulean)] focus:outline-none"
      />
    </label>
  )
}

function Pager({
  params,
  total,
  count,
  loading,
}: {
  params: TableParams
  total: number | undefined
  count: number
  loading: boolean
}) {
  const known = total ?? 0
  const lastPage = Math.max(1, Math.ceil(known / PAGE_SIZE))
  const first = known === 0 ? 0 : (params.page - 1) * PAGE_SIZE + 1
  const last = known === 0 ? 0 : (params.page - 1) * PAGE_SIZE + count
  const go = (page: number) => params.setPage(Math.min(Math.max(page, 1), lastPage))

  return (
    <nav
      aria-label="Pages"
      className="mt-3 flex h-11 items-center justify-between gap-3 text-[0.9rem] text-midnight-soft"
    >
      <p aria-live="polite" className="min-w-0 tabular-nums">
        {loading || total === undefined
          ? ' '
          : known === 0
            ? '0 results'
            : `${formatNumber(first)} to ${formatNumber(last)} of ${formatNumber(known)}`}
      </p>
      <div className="flex items-center gap-1">
        <IconButton
          icon={ChevronsLeftIcon}
          label="First page"
          disabled={params.page <= 1}
          onClick={() => go(1)}
          className="disabled:opacity-40"
        />
        <IconButton
          icon={ChevronLeftIcon}
          label="Previous page"
          disabled={params.page <= 1}
          onClick={() => go(params.page - 1)}
          className="disabled:opacity-40"
        />
        <span className="px-2 tabular-nums">
          Page {formatNumber(params.page)} of {formatNumber(lastPage)}
        </span>
        <IconButton
          icon={ChevronRightIcon}
          label="Next page"
          disabled={params.page >= lastPage}
          onClick={() => go(params.page + 1)}
          className="disabled:opacity-40"
        />
        <IconButton
          icon={ChevronsRightIcon}
          label="Last page"
          disabled={params.page >= lastPage}
          onClick={() => go(lastPage)}
          className="disabled:opacity-40"
        />
      </div>
    </nav>
  )
}
