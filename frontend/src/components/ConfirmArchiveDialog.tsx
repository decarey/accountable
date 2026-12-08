import { listCounts } from '../lib/format'
import { Button } from './Button'
import { Dialog } from './Dialog'
import { Skeleton } from './Skeleton'

export type ArchiveCountsView = { contacts: number; deals: number; activities: number }

export type ConfirmArchiveDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** What is being archived, by name, such as "Acme Ltd". */
  name: string
  /** What else goes with it. Undefined while it is still loading. */
  counts: ArchiveCountsView | undefined
  onConfirm: () => void
  isPending?: boolean
  error?: string | null
}

/** T6: says exactly what an archive takes with it, and that nothing is erased. */
export function ConfirmArchiveDialog({
  open,
  onOpenChange,
  name,
  counts,
  onConfirm,
  isPending = false,
  error,
}: ConfirmArchiveDialogProps) {
  const linked = counts
    ? listCounts([
        [counts.contacts, 'contact'],
        [counts.deals, 'deal'],
        [counts.activities, 'activity', 'activities'],
      ])
    : null

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      width="sm"
      title={`Archive ${name}?`}
      description="It is hidden everywhere in Accountable, but kept in the database."
      footer={
        <>
          <Button onClick={() => onOpenChange(false)} disabled={isPending}>
            Cancel
          </Button>
          <Button variant="danger" onClick={onConfirm} disabled={isPending || !counts}>
            {isPending ? 'Archiving…' : 'Archive'}
          </Button>
        </>
      }
    >
      <div aria-live="polite" className="min-h-6 text-[0.98rem]">
        {counts === undefined ? (
          <Skeleton className="h-5 w-3/4" />
        ) : linked ? (
          <p>This also archives {linked}.</p>
        ) : (
          <p>Nothing else is archived with it.</p>
        )}
      </div>
      {error ? (
        <p role="alert" className="mt-3 text-[0.92rem] text-raspberry-deep">
          {error}
        </p>
      ) : null}
    </Dialog>
  )
}
