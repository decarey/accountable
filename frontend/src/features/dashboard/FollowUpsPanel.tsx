import clsx from 'clsx'
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { messageOf } from '../../api/errors'
import { Button } from '../../components/Button'
import { useToast } from '../../components/Toast'
import { describeDate, formatDate, overdueLabel } from '../../lib/dates'
import { plural } from '../../lib/format'
import { routes } from '../../lib/routes'
import { type Activity, useFollowUps, useSetFollowUpDone } from '../activities'
import { ChartPanel, PanelEmpty } from './ChartPanel'
import type { Dashboard } from './api'

const FADE_MS = 240

/** Where a follow-up leads: its deal if it has one, otherwise its contact. */
function recordOf(entry: Activity): string | null {
  if (entry.deal) return routes.deal(entry.deal.id)
  if (entry.contact) return routes.contact(entry.contact.id)
  return null
}

function FollowUpRow({ entry }: { entry: Activity }) {
  const [leaving, setLeaving] = useState(false)
  const timer = useRef<number | undefined>(undefined)
  const setDone = useSetFollowUpDone()
  const toast = useToast()
  const date = entry.follow_up_date ?? ''
  const who = [entry.contact?.name, entry.deal?.name].filter(Boolean).join(' · ')
  const target = recordOf(entry)

  useEffect(() => () => window.clearTimeout(timer.current), [])

  function tick() {
    // The row fades first, then the save goes, so the change is seen rather than just happening.
    setLeaving(true)
    timer.current = window.setTimeout(() => {
      setDone.mutate(
        { id: entry.id, done: true },
        {
          onSuccess: () =>
            toast.success('Follow-up marked done.', {
              label: 'Undo',
              onClick: () =>
                setDone.mutate(
                  { id: entry.id, done: false },
                  { onError: (error) => toast.error(messageOf(error)) },
                ),
            }),
          onError: (error) => {
            setLeaving(false)
            toast.error(messageOf(error))
          },
        },
      )
    }, FADE_MS)
  }

  const body = (
    <>
      <span className="block truncate font-medium">{entry.description}</span>
      {who ? <span className="block truncate text-[0.85rem] text-midnight-soft">{who}</span> : null}
    </>
  )

  return (
    <li
      className={clsx(
        'flex items-center gap-3 py-2.5 transition-[opacity,transform] ease-out',
        leaving && 'translate-x-3 opacity-0',
      )}
      style={{ transitionDuration: `${FADE_MS}ms` }}
    >
      <input
        type="checkbox"
        aria-label={`Mark done: ${entry.description}`}
        checked={leaving}
        disabled={leaving}
        onChange={tick}
        className="h-5 w-5 shrink-0 cursor-pointer accent-sea-green-ink"
      />
      {target ? (
        <Link to={target} className="min-w-0 flex-1 rounded-control hover:underline">
          {body}
        </Link>
      ) : (
        <div className="min-w-0 flex-1">{body}</div>
      )}
      <span className="shrink-0 text-right text-[0.85rem]">
        {entry.overdue ? (
          <>
            <span className="block font-semibold text-raspberry-deep">{formatDate(date)}</span>
            <span className="block text-raspberry-deep">{overdueLabel(entry.days_overdue)}</span>
          </>
        ) : (
          <span className="block text-midnight-soft" title={formatDate(date)}>
            {describeDate(date).label}
          </span>
        )}
      </span>
    </li>
  )
}

/** D6: open follow-ups, oldest first. Ten show; "See all" opens the rest in place. */
export function FollowUpsPanel({ followUps }: { followUps: Dashboard['follow_ups'] }) {
  const [expanded, setExpanded] = useState(false)
  const all = useFollowUps()
  const items = expanded && all.data ? all.data.items : followUps.items
  const total = followUps.total

  return (
    <ChartPanel
      title="Follow-ups"
      subtitle="What needs doing next, oldest first"
      className="col-span-3"
      delay={350}
      aside={
        total > 0 ? (
          <span className="text-[0.86rem] text-midnight-soft">
            {plural(total, 'open follow-up')}
          </span>
        ) : null
      }
    >
      {total === 0 ? (
        <PanelEmpty>Nothing to follow up. Log an activity with a follow-up date.</PanelEmpty>
      ) : (
        <>
          <ul aria-label="Open follow-ups" className="divide-y divide-page">
            {items.map((entry) => (
              <FollowUpRow key={entry.id} entry={entry} />
            ))}
          </ul>
          {total > followUps.items.length ? (
            <div className="mt-3">
              <Button variant="ghost" onClick={() => setExpanded((open) => !open)}>
                {expanded ? 'Show fewer' : `See all ${total}`}
              </Button>
            </div>
          ) : null}
        </>
      )}
    </ChartPanel>
  )
}
