import { type KeyboardEvent, type ReactNode, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { type SearchResults, useSearchLookup } from '../../api/lookups'
import { ContactsIcon, DealsIcon, OrganizationsIcon, SearchIcon } from '../../components/icons'
import { Skeleton } from '../../components/Skeleton'
import { plural } from '../../lib/format'
import { MAX_SEARCH_LENGTH } from '../../lib/limits'
import { formatMoney } from '../../lib/money'
import { routes } from '../../lib/routes'
import { SEARCH_INPUT_ID } from '../../lib/shortcuts'
import { useDebounced } from '../../lib/useDebounced'
import { useSelection } from '../../lib/useSelection'

const SEARCH_DELAY_MS = 150
const RESULTS_ID = 'global-search-results'

type Row = { value: string; path: string; icon: ReactNode; title: string; detail: string }
type Group = { name: string; rows: Row[] }

const join = (...parts: (string | false | null | undefined)[]) => parts.filter(Boolean).join(' · ')
const rowId = (value: string) => `global-search-${value}`

/** GS2: the three groups, in order, each row with its record's key detail. */
function groupsOf(results: SearchResults): Group[] {
  const groups: Group[] = [
    {
      name: 'Organizations',
      rows: results.organizations.map((org) => ({
        value: `organization-${org.id}`,
        path: routes.organization(org.id),
        icon: <OrganizationsIcon className="h-4 w-4" />,
        title: org.name,
        detail: join(org.industry, org.contact_count > 0 && plural(org.contact_count, 'contact')),
      })),
    },
    {
      name: 'Contacts',
      rows: results.contacts.map((contact) => ({
        value: `contact-${contact.id}`,
        path: routes.contact(contact.id),
        icon: <ContactsIcon className="h-4 w-4" />,
        title: contact.name,
        detail: join(contact.email, contact.organization?.name),
      })),
    },
    {
      name: 'Deals',
      rows: results.deals.map((deal) => ({
        value: `deal-${deal.id}`,
        path: routes.deal(deal.id),
        icon: <DealsIcon className="h-4 w-4" />,
        title: deal.name,
        detail: join(deal.stage, formatMoney(deal.value_cents), deal.organization?.name),
      })),
    },
  ]
  return groups.filter((group) => group.rows.length > 0)
}

const rowsOf = (results: SearchResults | undefined) =>
  results ? groupsOf(results).flatMap((group) => group.rows) : []

const firstValue = (results: SearchResults) => rowsOf(results)[0]?.value ?? ''

function Option({
  row,
  selected,
  disabled,
  onPoint,
  onOpen,
}: {
  row: Row
  selected: boolean
  disabled: boolean
  onPoint: () => void
  onOpen: () => void
}) {
  return (
    // The box keeps the focus: the options are chosen from it with the arrow keys (GS2), so they
    // are not Tab stops of their own.
    <div
      id={rowId(row.value)}
      role="option"
      tabIndex={-1}
      onKeyDown={(event) => {
        if (event.key === 'Enter' && !disabled) onOpen()
      }}
      aria-selected={selected}
      aria-disabled={disabled}
      data-selected={selected}
      onPointerMove={disabled ? undefined : onPoint}
      onMouseDown={(event) => event.preventDefault()}
      onClick={disabled ? undefined : onOpen}
      className="flex cursor-pointer items-center gap-3 rounded-control px-3 py-2 data-[selected=true]:bg-page"
    >
      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-tint/50 text-ink">
        {row.icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium">{row.title}</span>
        {row.detail ? (
          <span className="block truncate text-[0.85rem] text-ink-soft">{row.detail}</span>
        ) : null}
      </span>
    </div>
  )
}

function Status({
  current,
  typed,
  total,
  failed,
  retry,
}: {
  current: boolean
  typed: string
  total: number
  failed: boolean
  retry: () => void
}) {
  if (failed) {
    return (
      <div role="alert" className="flex items-center justify-center gap-3 px-3 py-6 text-ink-soft">
        Search isn&apos;t working right now.
        <button
          type="button"
          onClick={retry}
          className="rounded-control bg-page px-3 py-1.5 font-medium text-ink hover:bg-tint/60"
        >
          Try again
        </button>
      </div>
    )
  }
  if (!current || total > 0) return null
  return (
    <p className="px-3 py-6 text-center text-ink-soft">
      {typed === ''
        ? 'Nothing here yet. Add an organization to get started.'
        : `Nothing found for '${typed}'.`}
    </p>
  )
}

function ResultsList({
  results,
  failed,
  current,
  typed,
  active,
  select,
  jump,
  retry,
}: {
  results: SearchResults | undefined
  failed: boolean
  current: boolean
  typed: string
  active: string
  select: (value: string) => void
  jump: (path: string) => void
  retry: () => void
}) {
  return (
    <div
      id={RESULTS_ID}
      role="listbox"
      aria-label="Search results"
      aria-busy={!current}
      data-stale={!current}
      className="max-h-[60vh] overflow-y-auto px-2 py-2 data-[stale=true]:opacity-60"
    >
      {results
        ? groupsOf(results).map((group) => {
            const headingId = `${RESULTS_ID}-${group.name.toLowerCase()}`
            return (
              <div key={group.name} role="group" aria-labelledby={headingId}>
                <div
                  id={headingId}
                  className="px-3 pt-2 pb-1 text-[0.74rem] font-semibold tracking-wide text-ink-soft uppercase"
                >
                  {typed === '' ? `Recent ${group.name.toLowerCase()}` : group.name}
                </div>
                {group.rows.map((row) => (
                  <Option
                    key={row.value}
                    row={row}
                    selected={row.value === active}
                    disabled={!current}
                    onPoint={() => select(row.value)}
                    onOpen={() => jump(row.path)}
                  />
                ))}
              </div>
            )
          })
        : null}
      {!results && !failed ? (
        <div aria-label="Searching" className="flex flex-col gap-2 px-3 py-3">
          <Skeleton className="h-10" />
          <Skeleton className="h-10" />
        </div>
      ) : null}
      <Status
        current={current}
        typed={typed}
        total={rowsOf(results).length}
        failed={failed}
        retry={retry}
      />
    </div>
  )
}

/** The arrow keys move the selection through every row, wrapping at either end. */
function step(rows: Row[], selected: string, by: 1 | -1): string {
  if (rows.length === 0) return selected
  const at = rows.findIndex((row) => row.value === selected)
  return rows[(at + by + rows.length) % rows.length]!.value
}

/** KB3 and GS2: what the keys do in the box. */
function onBoxKey(
  event: KeyboardEvent<HTMLInputElement>,
  box: {
    open: boolean
    setOpen: (open: boolean) => void
    move: (by: 1 | -1) => void
    enter: () => void
  },
) {
  const arrow = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0
  if (event.key === 'Escape') {
    event.preventDefault()
    if (box.open) box.setOpen(false)
    else event.currentTarget.blur()
  } else if (arrow !== 0) {
    event.preventDefault()
    if (box.open) box.move(arrow)
    else box.setOpen(true)
  } else if (event.key === 'Enter') {
    event.preventDefault()
    box.enter()
  }
}

/**
 * GS1 to GS3: the search box in the top bar. Typing searches on the server once the typing
 * pauses, and the results drop down under the box in three groups. The arrow keys and Enter open a
 * record from the box; with nothing typed it lists the most recently changed ones. Esc closes the
 * results, and a second Esc leaves the box (KB3).
 */
export function SearchBox() {
  const navigate = useNavigate()
  const wrapper = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')
  const settled = useDebounced(text, SEARCH_DELAY_MS)
  const search = useSearchLookup(settled, open)
  const results = search.data
  const typed = text.trim()
  // What is on screen answers what was typed, not an earlier pause.
  const current = search.isSuccess && !search.isPlaceholderData && settled.trim() === typed
  const rows = rowsOf(results)
  const [selected, select] = useSelection(current ? results : undefined, firstValue)
  const active = open && current && rows.some((row) => row.value === selected) ? selected : ''

  // A click anywhere outside closes the results.
  useEffect(() => {
    if (!open) return
    function outside(event: PointerEvent) {
      if (!wrapper.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', outside)
    return () => document.removeEventListener('pointerdown', outside)
  }, [open])

  useEffect(() => {
    if (active) document.getElementById(rowId(active))?.scrollIntoView({ block: 'nearest' })
  }, [active])

  function jump(path: string) {
    setText('')
    setOpen(false)
    input.current?.blur()
    void navigate(path)
  }

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) =>
    onBoxKey(event, {
      open,
      setOpen,
      move: (by) => {
        if (current) select(step(rows, selected, by))
      },
      // An older answer still on screen can't be opened: `active` is empty until it is current.
      enter: () => {
        const row = rows.find((r) => r.value === active)
        if (row) jump(row.path)
      },
    })

  return (
    <div ref={wrapper} className="relative w-full max-w-[480px]">
      <div className="relative">
        <SearchIcon className="pointer-events-none absolute top-1/2 left-3.5 h-4.5 w-4.5 -translate-y-1/2 text-ink-soft" />
        <input
          ref={input}
          id={SEARCH_INPUT_ID}
          type="text"
          role="combobox"
          aria-label="Search"
          aria-autocomplete="list"
          aria-expanded={open}
          aria-controls={RESULTS_ID}
          aria-activedescendant={active ? rowId(active) : undefined}
          autoComplete="off"
          spellCheck={false}
          value={text}
          maxLength={MAX_SEARCH_LENGTH}
          placeholder="Search organizations, contacts and deals"
          onChange={(event) => {
            setText(event.target.value)
            setOpen(true)
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={onKeyDown}
          className="w-full rounded-control bg-panel py-2.5 pr-10 pl-10 text-[0.95rem] text-ink shadow-panel transition-shadow placeholder:text-ink-soft focus:shadow-[0_0_0_2px_var(--color-cerulean)] focus:outline-none"
        />
        {text === '' ? (
          <kbd className="pointer-events-none absolute top-1/2 right-3.5 -translate-y-1/2 rounded-md bg-page px-1.5 py-0.5 font-mono text-[0.7rem] leading-none text-ink-soft">
            /
          </kbd>
        ) : null}
      </div>
      {open ? (
        <div className="absolute top-full right-0 left-0 z-30 mt-2 overflow-hidden rounded-panel bg-panel shadow-lift">
          <ResultsList
            results={search.isError ? undefined : results}
            failed={search.isError}
            current={current}
            typed={typed}
            active={active}
            select={select}
            jump={jump}
            retry={() => void search.refetch()}
          />
        </div>
      ) : null}
      <p role="status" className="sr-only">
        {open && current && rows.length > 0 ? plural(rows.length, 'result') : ''}
      </p>
    </div>
  )
}
