import { Chip } from '../../components/Chip'
import { CheckIcon } from '../../components/icons'
import { describeDate, formatDate, overdueLabel } from '../../lib/dates'
import type { Activity } from './api'

/** TL2: a follow-up is open, overdue in Raspberry, or done with a tick. */
export function FollowUpChip({
  entry,
  onToggle,
  disabled,
}: {
  entry: Pick<Activity, 'follow_up_date' | 'done' | 'overdue' | 'days_overdue'>
  /** Marks it done, or open again (TL3). Without it the chip is only a label. */
  onToggle?: () => void
  disabled?: boolean
}) {
  if (!entry.follow_up_date) return null
  const date = entry.follow_up_date
  const label = entry.done
    ? `Follow-up done, ${formatDate(date)}`
    : entry.overdue
      ? `Follow up ${formatDate(date)}, ${overdueLabel(entry.days_overdue)}`
      : `Follow up ${describeDate(date).label}`
  const chip = (
    <Chip tone={entry.done ? 'sea-green' : entry.overdue ? 'raspberry' : 'cerulean'}>
      {entry.done ? <CheckIcon className="mr-1 -ml-0.5 h-3.5 w-3.5" /> : null}
      {label}
    </Chip>
  )
  if (!onToggle) return chip
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onToggle}
      title={entry.done ? 'Mark as not done' : 'Mark as done'}
      aria-label={entry.done ? `${label}. Mark as not done` : `${label}. Mark as done`}
      className="rounded-full transition-opacity hover:opacity-85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cerulean disabled:opacity-60"
    >
      {chip}
    </button>
  )
}
