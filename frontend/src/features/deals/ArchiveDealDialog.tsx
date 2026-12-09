import { useState } from 'react'
import { messageOf } from '../../api/errors'
import { ConfirmArchiveDialog } from '../../components/ConfirmArchiveDialog'
import { useToast } from '../../components/Toast'
import { type Deal, useArchiveDeal, useArchiveDealPreview } from './api'

/** T6: names the deal and what goes with it, then archives on confirm. */
export function ArchiveDealDialog({
  deal,
  onClose,
  onArchived,
}: {
  /** The deal to archive; null keeps the dialog closed. */
  deal: Pick<Deal, 'id' | 'name'> | null
  onClose: () => void
  onArchived?: () => void
}) {
  const toast = useToast()
  const preview = useArchiveDealPreview(deal?.id ?? null)
  const archive = useArchiveDeal()
  const [error, setError] = useState<string | null>(null)

  async function confirm() {
    if (!deal) return
    setError(null)
    try {
      await archive.mutateAsync(deal.id)
      toast.success(`Archived ${deal.name}.`)
      onClose()
      onArchived?.()
    } catch (failure) {
      setError(messageOf(failure))
    }
  }

  return (
    <ConfirmArchiveDialog
      open={deal !== null}
      onOpenChange={(open) => {
        if (!open) {
          setError(null)
          onClose()
        }
      }}
      name={deal?.name ?? ''}
      counts={preview.data}
      onConfirm={confirm}
      isPending={archive.isPending}
      error={error ?? (preview.isError ? messageOf(preview.error) : null)}
    />
  )
}
