import { useState } from 'react'
import { messageOf } from '../../api/errors'
import { ConfirmArchiveDialog } from '../../components/ConfirmArchiveDialog'
import { useToast } from '../../components/Toast'
import { type Contact, useArchiveContact, useArchiveContactPreview } from './api'

/** T6: names the contact and what goes with it, then archives on confirm. */
export function ArchiveContactDialog({
  contact,
  onClose,
  onArchived,
}: {
  /** The contact to archive; null keeps the dialog closed. */
  contact: Pick<Contact, 'id' | 'name'> | null
  onClose: () => void
  onArchived?: () => void
}) {
  const toast = useToast()
  const preview = useArchiveContactPreview(contact?.id ?? null)
  const archive = useArchiveContact()
  const [error, setError] = useState<string | null>(null)

  async function confirm() {
    if (!contact) return
    setError(null)
    try {
      await archive.mutateAsync(contact.id)
      toast.success(`Archived ${contact.name}.`)
      onClose()
      onArchived?.()
    } catch (failure) {
      setError(messageOf(failure))
    }
  }

  return (
    <ConfirmArchiveDialog
      open={contact !== null}
      onOpenChange={(open) => {
        if (!open) {
          setError(null)
          onClose()
        }
      }}
      name={contact?.name ?? ''}
      counts={preview.data}
      onConfirm={confirm}
      isPending={archive.isPending}
      error={error ?? (preview.isError ? messageOf(preview.error) : null)}
    />
  )
}
