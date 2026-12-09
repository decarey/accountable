import { Command } from 'cmdk'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { messageOf } from '../../api/errors'
import { useDebounced } from '../../lib/useDebounced'
import { useSelection } from '../../lib/useSelection'
import { type SearchResults, useSearchLookup } from '../../api/lookups'
import { Button } from '../../components/Button'
import { Dialog } from '../../components/Dialog'
import { ContactsIcon, DealsIcon, SearchIcon } from '../../components/icons'
import { useToast } from '../../components/Toast'
import { MAX_SEARCH_LENGTH } from '../../lib/limits'
import { formatMoney } from '../../lib/money'
import { routes } from '../../lib/routes'
import { ActivityFields, submitOnShortcut } from './ActivityFields'
import { useCreateActivity } from './api'
import { bodyOf, dateError, descriptionError, useActivityDraft } from './draft'
import { rememberType } from './type'

type Target = { kind: 'contact' | 'deal'; id: number; name: string }

const pathOf = (target: Target) =>
  target.kind === 'deal' ? routes.deal(target.id) : routes.contact(target.id)

/** Step one: find the contact or deal. Recent ones first (Q1), only those two kinds (AMB-27). */
function Picker({ onPick }: { onPick: (target: Target) => void }) {
  const [text, setText] = useState('')
  const settled = useDebounced(text, 150)
  const search = useSearchLookup(settled)
  const results: Pick<SearchResults, 'contacts' | 'deals'> | undefined = search.data
  const typed = text.trim()
  const current = search.isSuccess && !search.isPlaceholderData && settled.trim() === typed
  const [selected, select] = useSelection(current ? results : undefined, (list) =>
    list.contacts[0]
      ? `contact-${list.contacts[0].id}`
      : list.deals[0]
        ? `deal-${list.deals[0].id}`
        : '',
  )
  const empty = current && results?.contacts.length === 0 && results.deals.length === 0

  return (
    <Command
      shouldFilter={false}
      loop
      label="Contact or deal"
      value={selected}
      onValueChange={select}
    >
      <div className="flex items-center gap-3 rounded-control bg-page px-3.5 py-3">
        <SearchIcon className="h-[18px] w-[18px] shrink-0 text-midnight-soft" />
        <Command.Input
          value={text}
          onValueChange={setText}
          aria-label="Contact or deal"
          maxLength={MAX_SEARCH_LENGTH}
          placeholder="Search for a contact or a deal"
          className="min-w-0 flex-1 bg-transparent text-midnight outline-none placeholder:text-midnight-soft"
        />
      </div>
      <Command.List className="mt-2 max-h-[40vh] overflow-y-auto [&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:pt-2 [&_[cmdk-group-heading]]:pb-1 [&_[cmdk-group-heading]]:text-[0.74rem] [&_[cmdk-group-heading]]:font-semibold [&_[cmdk-group-heading]]:tracking-wide [&_[cmdk-group-heading]]:text-midnight-soft [&_[cmdk-group-heading]]:uppercase">
        {results && results.contacts.length > 0 ? (
          <Command.Group heading={typed ? 'Contacts' : 'Recent contacts'}>
            {results.contacts.map((contact) => (
              <Command.Item
                key={contact.id}
                value={`contact-${contact.id}`}
                disabled={!current}
                onSelect={() => onPick({ kind: 'contact', id: contact.id, name: contact.name })}
                className="flex cursor-pointer items-center gap-3 rounded-control px-3 py-2.5 data-[selected=true]:bg-page"
              >
                <ContactsIcon className="h-4 w-4 shrink-0 text-midnight-soft" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{contact.name}</span>
                  <span className="block truncate text-[0.85rem] text-midnight-soft">
                    {[contact.email, contact.organization?.name].filter(Boolean).join(' · ')}
                  </span>
                </span>
              </Command.Item>
            ))}
          </Command.Group>
        ) : null}
        {results && results.deals.length > 0 ? (
          <Command.Group heading={typed ? 'Deals' : 'Recent deals'}>
            {results.deals.map((deal) => (
              <Command.Item
                key={deal.id}
                value={`deal-${deal.id}`}
                disabled={!current}
                onSelect={() => onPick({ kind: 'deal', id: deal.id, name: deal.name })}
                className="flex cursor-pointer items-center gap-3 rounded-control px-3 py-2.5 data-[selected=true]:bg-page"
              >
                <DealsIcon className="h-4 w-4 shrink-0 text-midnight-soft" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{deal.name}</span>
                  <span className="block truncate text-[0.85rem] text-midnight-soft">
                    {[deal.stage, formatMoney(deal.value_cents), deal.organization?.name]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                </span>
              </Command.Item>
            ))}
          </Command.Group>
        ) : null}
        {empty ? (
          <p role="status" className="px-3 py-6 text-center text-midnight-soft">
            {typed ? `Nothing found for '${typed}'.` : 'No contacts or deals yet.'}
          </p>
        ) : null}
      </Command.List>
    </Command>
  )
}

/** Step two: the same fields as the inline form, for the record that was picked. */
function Entry({
  target,
  onChange,
  onDone,
}: {
  target: Target
  onChange: () => void
  onDone: () => void
}) {
  const [draft, change] = useActivityDraft()
  const [error, setError] = useState<string | null>(null)
  const create = useCreateActivity()
  const toast = useToast()
  const navigate = useNavigate()
  const noun = target.kind === 'deal' ? 'deal' : 'contact'

  function log() {
    if (create.isPending) return // a held or repeated Ctrl+Enter must not log it again
    const problem = descriptionError(draft.description) ?? dateError(draft)
    if (problem) {
      setError(problem)
      return
    }
    setError(null)
    create.mutate(
      {
        ...bodyOf(draft),
        ...(target.kind === 'deal' ? { deal_id: target.id } : { contact_id: target.id }),
      },
      {
        onSuccess: () => {
          rememberType(draft.type)
          toast.success(`Logged on ${target.name}.`, {
            label: `Open ${noun}`,
            onClick: () => void navigate(pathOf(target)),
          })
          onDone()
        },
        onError: (failure) => setError(messageOf(failure)),
      },
    )
  }

  return (
    <form
      aria-label="Log an activity"
      noValidate
      onSubmit={(event) => {
        event.preventDefault()
        log()
      }}
      className="flex flex-col gap-4"
    >
      <p className="flex items-center justify-between gap-3 rounded-control bg-page px-3.5 py-2.5">
        <span className="min-w-0 truncate">
          <span className="text-midnight-soft">
            {target.kind === 'deal' ? 'Deal' : 'Contact'}:{' '}
          </span>
          <span className="font-medium">{target.name}</span>
        </span>
        <Button variant="ghost" className="!px-3 !py-1.5" onClick={onChange}>
          Change
        </Button>
      </p>
      <ActivityFields
        draft={draft}
        onChange={(patch) => {
          change(patch)
          if (patch.description !== undefined) setError(null)
        }}
        error={error}
        onKeyDown={(event) => submitOnShortcut(event, log)}
        autoFocus
        idPrefix="quick-add"
      />
      <div className="flex items-center justify-end gap-2">
        <Button onClick={onDone}>Cancel</Button>
        <Button type="submit" variant="primary" disabled={create.isPending}>
          Log
        </Button>
      </div>
    </form>
  )
}

function QuickAdd({ onOpenChange }: { onOpenChange: (open: boolean) => void }) {
  const [target, setTarget] = useState<Target | null>(null)
  return (
    <Dialog
      open
      onOpenChange={onOpenChange}
      title="Quick add"
      description={target ? 'Log what happened.' : 'Who is it about? Pick a contact or a deal.'}
    >
      {target ? (
        <Entry
          target={target}
          onChange={() => setTarget(null)}
          onDone={() => onOpenChange(false)}
        />
      ) : (
        <Picker onPick={setTarget} />
      )}
    </Dialog>
  )
}

/**
 * Q1, KB2: log an activity from any screen. Pick a contact or deal, then fill in the same fields
 * as the inline form. It remembers nothing between uses, and Esc closes it.
 */
export function QuickAddDialog({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  // Mounted only while open, so every use starts clean.
  return open ? <QuickAdd onOpenChange={onOpenChange} /> : null
}
