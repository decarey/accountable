import { useId } from 'react'
import { ErrorState } from '../../components/ErrorState'
import { Panel } from '../../components/Panel'
import { Skeleton } from '../../components/Skeleton'
import { useTimeline } from './api'
import type { TimelineScope } from './keys'
import { LogForm } from './LogForm'
import { TimelineEntry } from './TimelineEntry'

/** How many entries the server sends for one timeline, newest first (AMB-53). */
export const TIMELINE_LIMIT = 500

/**
 * C1, DP1, O1: the timeline of one record. A contact or a deal also gets the inline log form
 * (TL1); an organization shows everything on its contacts and deals, and logs nothing itself.
 */
export function TimelinePanel({
  scope,
  heading = 'Timeline',
  className,
}: {
  scope: TimelineScope
  heading?: string
  className?: string
}) {
  const headingId = useId()
  const query = useTimeline(scope)
  const canLog = scope.kind !== 'organization'
  const entries = query.data ?? []

  return (
    <Panel aria-labelledby={headingId} className={className}>
      <h2 id={headingId} className="mb-3 text-[1.05rem] font-semibold">
        {heading}
      </h2>
      {canLog ? (
        <LogForm
          scope={scope}
          target={scope.kind === 'contact' ? { contact_id: scope.id } : { deal_id: scope.id }}
        />
      ) : null}
      {query.isPending ? (
        <div aria-busy="true" aria-label="Loading the timeline" className="flex flex-col gap-3">
          <Skeleton className="h-12" />
          <Skeleton className="h-12" />
        </div>
      ) : query.isError ? (
        <ErrorState message="The timeline didn't load." onRetry={() => void query.refetch()} />
      ) : entries.length === 0 ? (
        // TL4: the form above is already focused.
        <p className="py-2 text-midnight-soft">
          {canLog ? 'Nothing logged yet. Log the first call.' : 'Nothing logged yet.'}
        </p>
      ) : (
        <ol className="divide-y divide-sea-mist/50" aria-label={`${heading} entries`}>
          {entries.map((entry) => (
            <TimelineEntry key={entry.id} entry={entry} showOwner={scope.kind === 'organization'} />
          ))}
        </ol>
      )}
      {entries.length >= TIMELINE_LIMIT ? (
        <p className="pt-3 text-[0.9rem] text-midnight-soft">
          Showing the latest {TIMELINE_LIMIT} entries. Older ones are kept but not shown here.
        </p>
      ) : null}
    </Panel>
  )
}
