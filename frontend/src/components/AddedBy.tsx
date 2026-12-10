import { formatDate, formatDateTime, localDateOf } from '../lib/dates'

type Person = { id: number; name: string }

export type AddedByProps = {
  createdBy: Person
  createdAt: string
  updatedBy: Person
  updatedAt: string
}

function On({ timestamp }: { timestamp: string }) {
  return (
    <time dateTime={timestamp} title={formatDateTime(timestamp)}>
      {formatDate(localDateOf(timestamp))}
    </time>
  )
}

/**
 * AU8: under a record's header, in quiet text, who added it and when, and who last changed it once
 * anyone has. The time of each is the hover text.
 */
export function AddedBy({ createdBy, createdAt, updatedBy, updatedAt }: AddedByProps) {
  const changed = updatedAt !== createdAt
  return (
    <p className="text-[0.85rem] text-ink-soft">
      Added by {createdBy.name} on <On timestamp={createdAt} />
      {changed ? (
        <>
          {' · '}Last changed by {updatedBy.name} on <On timestamp={updatedAt} />
        </>
      ) : null}
    </p>
  )
}
