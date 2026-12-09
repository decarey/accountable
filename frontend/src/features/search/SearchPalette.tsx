import * as RadixDialog from '@radix-ui/react-dialog'
import { Command } from 'cmdk'
import { type ReactNode, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { type SearchResults, useSearchLookup } from '../../api/lookups'
import { ContactsIcon, DealsIcon, OrganizationsIcon, SearchIcon } from '../../components/icons'
import { Skeleton } from '../../components/Skeleton'
import { plural } from '../../lib/format'
import { formatMoney } from '../../lib/money'
import { routes } from '../../lib/routes'
import { useDebounced } from '../../lib/useDebounced'
import { useSelection } from '../../lib/useSelection'
import { MAX_SEARCH_LENGTH } from '../../lib/limits'

const SEARCH_DELAY_MS = 150

function Row({
  value,
  onSelect,
  disabled,
  icon,
  title,
  detail,
}: {
  value: string
  onSelect: () => void
  disabled: boolean
  icon: ReactNode
  title: string
  detail: string
}) {
  return (
    <Command.Item
      value={value}
      onSelect={onSelect}
      disabled={disabled}
      className="flex cursor-pointer items-center gap-3 rounded-control px-3 py-2.5 data-[selected=true]:bg-page"
    >
      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-sea-mist/50 text-midnight">
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium">{title}</span>
        {detail ? (
          <span className="block truncate text-[0.85rem] text-midnight-soft">{detail}</span>
        ) : null}
      </span>
    </Command.Item>
  )
}

const join = (...parts: (string | false | null | undefined)[]) => parts.filter(Boolean).join(' · ')

function firstValue(results: SearchResults): string {
  if (results.organizations[0]) return `organization-${results.organizations[0].id}`
  if (results.contacts[0]) return `contact-${results.contacts[0].id}`
  if (results.deals[0]) return `deal-${results.deals[0].id}`
  return ''
}

function Results({
  results,
  recent,
  stale,
  open,
}: {
  results: SearchResults
  recent: boolean
  /** Still showing the answer to an earlier search, so nothing can be opened yet. */
  stale: boolean
  open: (path: string) => void
}) {
  const heading = (name: string) => (recent ? `Recent ${name.toLowerCase()}` : name)
  return (
    <>
      {results.organizations.length > 0 ? (
        <Command.Group heading={heading('Organizations')}>
          {results.organizations.map((org) => (
            <Row
              key={org.id}
              value={`organization-${org.id}`}
              disabled={stale}
              onSelect={() => open(routes.organization(org.id))}
              icon={<OrganizationsIcon className="h-4 w-4" />}
              title={org.name}
              detail={join(
                org.industry,
                org.contact_count > 0 && plural(org.contact_count, 'contact'),
              )}
            />
          ))}
        </Command.Group>
      ) : null}
      {results.contacts.length > 0 ? (
        <Command.Group heading={heading('Contacts')}>
          {results.contacts.map((contact) => (
            <Row
              key={contact.id}
              value={`contact-${contact.id}`}
              disabled={stale}
              onSelect={() => open(routes.contact(contact.id))}
              icon={<ContactsIcon className="h-4 w-4" />}
              title={contact.name}
              detail={join(contact.email, contact.organization?.name)}
            />
          ))}
        </Command.Group>
      ) : null}
      {results.deals.length > 0 ? (
        <Command.Group heading={heading('Deals')}>
          {results.deals.map((deal) => (
            <Row
              key={deal.id}
              value={`deal-${deal.id}`}
              disabled={stale}
              onSelect={() => open(routes.deal(deal.id))}
              icon={<DealsIcon className="h-4 w-4" />}
              title={deal.name}
              detail={join(deal.stage, formatMoney(deal.value_cents), deal.organization?.name)}
            />
          ))}
        </Command.Group>
      ) : null}
    </>
  )
}

/**
 * GS1: the command palette. Typing searches on the server after a short pause, results are grouped
 * by type, the arrow keys and Enter jump to a record, and with nothing typed it lists recent ones.
 */
export function SearchPalette({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const navigate = useNavigate()
  const [text, setText] = useState('')
  const settled = useDebounced(text, SEARCH_DELAY_MS)
  const search = useSearchLookup(settled, open)
  const results = search.data
  const typed = text.trim()
  const total = results
    ? results.organizations.length + results.contacts.length + results.deals.length
    : 0
  // What is on screen answers what was typed, not an earlier pause.
  const current = search.isSuccess && !search.isPlaceholderData && settled.trim() === typed
  const [selected, select] = useSelection(current ? results : undefined, firstValue)

  function change(next: boolean) {
    if (!next) setText('')
    onOpenChange(next)
  }

  function jump(path: string) {
    change(false)
    void navigate(path)
  }

  return (
    <RadixDialog.Root open={open} onOpenChange={change}>
      <RadixDialog.Portal>
        <RadixDialog.Overlay className="animate-overlay-in fixed inset-0 z-40 bg-midnight/45 backdrop-blur-[2px]" />
        <RadixDialog.Content
          aria-describedby={undefined}
          className="animate-dialog-in fixed top-[16vh] left-1/2 z-50 w-[calc(100vw-2rem)] max-w-xl -translate-x-1/2 overflow-hidden rounded-panel bg-panel shadow-lift focus:outline-none"
        >
          <RadixDialog.Title className="sr-only">Search</RadixDialog.Title>
          <Command shouldFilter={false} loop label="Search" value={selected} onValueChange={select}>
            <div className="flex items-center gap-3 px-5 py-4">
              <SearchIcon className="h-5 w-5 shrink-0 text-midnight-soft" />
              <Command.Input
                value={text}
                onValueChange={setText}
                placeholder="Search organizations, contacts and deals"
                aria-label="Search"
                maxLength={MAX_SEARCH_LENGTH}
                className="min-w-0 flex-1 bg-transparent text-[1.05rem] text-midnight outline-none placeholder:text-midnight-soft"
              />
              <kbd className="rounded-md bg-page px-1.5 py-0.5 font-mono text-[0.7rem] text-midnight-soft">
                Esc
              </kbd>
            </div>
            <Command.List
              aria-busy={!current}
              data-stale={!current}
              className="max-h-[52vh] overflow-y-auto bg-white px-2 py-2 data-[stale=true]:opacity-60 [&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:pt-2 [&_[cmdk-group-heading]]:pb-1 [&_[cmdk-group-heading]]:text-[0.74rem] [&_[cmdk-group-heading]]:font-semibold [&_[cmdk-group-heading]]:tracking-wide [&_[cmdk-group-heading]]:text-midnight-soft [&_[cmdk-group-heading]]:uppercase"
            >
              {results ? (
                <Results results={results} recent={typed === ''} stale={!current} open={jump} />
              ) : search.isError ? (
                <p role="alert" className="px-3 py-8 text-center text-midnight-soft">
                  Search didn&apos;t load. Try again in a moment.
                </p>
              ) : (
                <div aria-label="Searching" className="flex flex-col gap-2 px-3 py-3">
                  <Skeleton className="h-10" />
                  <Skeleton className="h-10" />
                </div>
              )}
              {current && total === 0 ? (
                <p role="status" className="px-3 py-8 text-center text-midnight-soft">
                  {typed === ''
                    ? 'Nothing here yet. Add an organization to get started.'
                    : `Nothing found for '${typed}'.`}
                </p>
              ) : null}
            </Command.List>
            <p className="flex gap-4 bg-page/60 px-5 py-2.5 text-[0.78rem] text-midnight-soft">
              <span>↑ ↓ to move</span>
              <span>Enter to open</span>
              <span>Esc to close</span>
            </p>
          </Command>
        </RadixDialog.Content>
      </RadixDialog.Portal>
    </RadixDialog.Root>
  )
}
