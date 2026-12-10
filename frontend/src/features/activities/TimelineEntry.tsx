import clsx from 'clsx'
import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { messageOf } from '../../api/errors'
import { Button, IconButton } from '../../components/Button'
import { ArrowRightIcon, EditIcon, TrashIcon } from '../../components/icons'
import { useToast } from '../../components/Toast'
import { describeTimestamp, timeOf } from '../../lib/dates'
import { routes } from '../../lib/routes'
import { ActivityFields, submitOnShortcut } from './ActivityFields'
import { type Activity, useArchiveActivity, useUpdateActivity } from './api'
import { bodyOf, dateError, descriptionError, draftOf, useActivityDraft } from './draft'
import { FollowUpChip } from './FollowUpChip'
import { isActivityType, typeIcon, typeLabel } from './type'

function whenOf(timestamp: string): { text: string; title: string } {
  const { label, title } = describeTimestamp(timestamp)
  return { text: `${label}, ${timeOf(timestamp)}`, title }
}

/**
 * TL2 and TL3: one entry. System entries (stage moves) are quieter and have no actions. A user
 * entry can be edited in place, deleted after a small confirm, and its follow-up ticked off.
 */
export function TimelineEntry({
  entry,
  showOwner = false,
}: {
  entry: Activity
  /** On an organization page, a link to the contact or deal the entry belongs to (AMB-17). */
  showOwner?: boolean
}) {
  const [mode, setMode] = useState<'view' | 'edit' | 'confirm'>('view')
  const when = whenOf(entry.occurred_at)
  const pending = entry.id < 0 // still being saved

  if (entry.kind !== 'user') return <SystemEntry entry={entry} showOwner={showOwner} />

  const Icon = typeIcon[isActivityType(entry.type) ? entry.type : 'note']
  const label = typeLabel[isActivityType(entry.type) ? entry.type : 'note']

  return (
    <li className={clsx('flex gap-3 py-3', pending && 'opacity-70')} data-entry>
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-tint/50 text-ink">
        <Icon className="h-[18px] w-[18px]" />
      </span>
      <div className="min-w-0 flex-1">
        {mode === 'edit' ? (
          <EditForm entry={entry} onDone={() => setMode('view')} />
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[0.85rem] text-ink-soft">
              <span className="font-semibold text-ink">{label}</span>
              <span aria-hidden="true">·</span>
              <time dateTime={entry.occurred_at} title={when.title}>
                {when.text}
              </time>
              <span aria-hidden="true">·</span>
              <AddedByName entry={entry} />
              {showOwner ? <EntryOwners entry={entry} /> : null}
            </div>
            <p className="mt-0.5 break-words whitespace-pre-wrap">{entry.description}</p>
            <div className="mt-1.5 flex flex-wrap items-center gap-2">
              <ToggleFollowUp entry={entry} disabled={pending} />
            </div>
            {mode === 'confirm' ? (
              <ConfirmDelete entry={entry} onCancel={() => setMode('view')} />
            ) : null}
          </>
        )}
      </div>
      {mode === 'view' && !pending ? (
        <div className="flex shrink-0 items-start gap-0.5">
          <IconButton
            icon={EditIcon}
            label={`Edit ${label.toLowerCase()}`}
            onClick={() => setMode('edit')}
          />
          <IconButton
            icon={TrashIcon}
            tone="danger"
            label={`Delete ${label.toLowerCase()}`}
            onClick={() => setMode('confirm')}
          />
        </div>
      ) : null}
    </li>
  )
}

/** A stage move: quieter than a user entry, with no actions. */
function SystemEntry({ entry, showOwner }: { entry: Activity; showOwner: boolean }) {
  const when = whenOf(entry.occurred_at)
  return (
    <li className="flex items-center gap-3 py-2 text-[0.88rem] text-ink-soft">
      <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-page">
        <ArrowRightIcon className="h-4 w-4" />
      </span>
      <span>{entry.description}</span>
      <span className="text-[0.8rem]" title={when.title}>
        {when.text}
      </span>
      <span className="text-[0.8rem]">
        <AddedByName entry={entry} />
      </span>
      {showOwner && entry.deal ? (
        <Link to={routes.deal(entry.deal.id)} className="text-cerulean-ink hover:underline">
          {entry.deal.name}
        </Link>
      ) : null}
    </li>
  )
}

/** TL2, AU8: who added the entry. One still being saved names the person adding it. */
function AddedByName({ entry }: { entry: Activity }) {
  return entry.created_by.name ? <span>by {entry.created_by.name}</span> : null
}

/** AMB-17: on an organization page, links to the contact and deal an entry belongs to. */
function EntryOwners({ entry }: { entry: Activity }) {
  if (!entry.contact && !entry.deal) return null
  return (
    <>
      <span aria-hidden="true">·</span>
      {entry.contact ? (
        <Link to={routes.contact(entry.contact.id)} className="text-cerulean-ink hover:underline">
          {entry.contact.name}
        </Link>
      ) : null}
      {entry.deal ? (
        <Link to={routes.deal(entry.deal.id)} className="text-cerulean-ink hover:underline">
          {entry.deal.name}
        </Link>
      ) : null}
    </>
  )
}

function ToggleFollowUp({ entry, disabled }: { entry: Activity; disabled: boolean }) {
  const update = useUpdateActivity(entry.id)
  const toast = useToast()
  if (!entry.follow_up_date) return null
  return (
    <FollowUpChip
      entry={entry}
      disabled={disabled || update.isPending}
      onToggle={() =>
        update.mutate({ done: !entry.done }, { onError: (error) => toast.error(messageOf(error)) })
      }
    />
  )
}

function ConfirmDelete({ entry, onCancel }: { entry: Activity; onCancel: () => void }) {
  const archive = useArchiveActivity()
  const toast = useToast()
  return (
    <div
      role="alertdialog"
      aria-label="Confirm delete"
      className="mt-2 flex flex-wrap items-center gap-3 rounded-control bg-raspberry-deep/8 px-3 py-2"
    >
      <span className="text-[0.9rem]">Delete this entry? It will be archived.</span>
      <Button
        variant="danger"
        disabled={archive.isPending}
        onClick={() =>
          archive.mutate(entry.id, {
            onSuccess: () => toast.success('Deleted the entry.'),
            onError: (error) => toast.error(messageOf(error)),
          })
        }
      >
        Delete
      </Button>
      <Button onClick={onCancel} disabled={archive.isPending}>
        Cancel
      </Button>
    </div>
  )
}

function EditForm({ entry, onDone }: { entry: Activity; onDone: () => void }) {
  const [draft, change] = useActivityDraft(() => draftOf(entry))
  const [error, setError] = useState<string | null>(null)
  const update = useUpdateActivity(entry.id)
  const box = useRef<HTMLTextAreaElement>(null)

  function save() {
    const problem = descriptionError(draft.description) ?? dateError(draft)
    if (problem) {
      setError(problem)
      box.current?.focus()
      return
    }
    const { occurred_at, ...rest } = bodyOf(draft)
    update.mutate(
      { ...rest, occurred_at },
      { onSuccess: onDone, onError: (failure) => setError(messageOf(failure)) },
    )
  }

  return (
    <form
      aria-label="Edit entry"
      noValidate
      onSubmit={(event) => {
        event.preventDefault()
        save()
      }}
    >
      <ActivityFields
        draft={draft}
        onChange={(patch) => {
          change(patch)
          if (patch.description !== undefined) setError(null)
        }}
        error={error}
        descriptionRef={box}
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            event.stopPropagation()
            onDone()
          } else submitOnShortcut(event, save)
        }}
        autoFocus
        idPrefix={`edit-${entry.id}`}
      />
      <div className="mt-3 flex items-center gap-2">
        <Button type="submit" variant="primary" disabled={update.isPending}>
          {update.isPending ? 'Saving…' : 'Save'}
        </Button>
        <Button onClick={onDone} disabled={update.isPending}>
          Cancel
        </Button>
      </div>
    </form>
  )
}
