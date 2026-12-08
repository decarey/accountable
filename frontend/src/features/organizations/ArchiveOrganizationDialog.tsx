import { useState } from 'react'
import { messageOf } from '../../api/errors'
import { ConfirmArchiveDialog } from '../../components/ConfirmArchiveDialog'
import { useToast } from '../../components/Toast'
import { type Organization, useArchiveOrganization, useArchivePreview } from './api'

/** T6: names the organization and what goes with it, then archives on confirm. */
export function ArchiveOrganizationDialog({
  organization,
  onClose,
  onArchived,
}: {
  /** The organization to archive; null keeps the dialog closed. */
  organization: Pick<Organization, 'id' | 'name'> | null
  onClose: () => void
  onArchived?: () => void
}) {
  const toast = useToast()
  const preview = useArchivePreview(organization?.id ?? null)
  const archive = useArchiveOrganization()
  const [error, setError] = useState<string | null>(null)

  async function confirm() {
    if (!organization) return
    setError(null)
    try {
      await archive.mutateAsync(organization.id)
      toast.success(`Archived ${organization.name}.`)
      onClose()
      onArchived?.()
    } catch (failure) {
      setError(messageOf(failure))
    }
  }

  return (
    <ConfirmArchiveDialog
      open={organization !== null}
      onOpenChange={(open) => {
        if (!open) {
          setError(null)
          onClose()
        }
      }}
      name={organization?.name ?? ''}
      counts={preview.data}
      onConfirm={confirm}
      isPending={archive.isPending}
      error={error ?? (preview.isError ? messageOf(preview.error) : null)}
    />
  )
}
