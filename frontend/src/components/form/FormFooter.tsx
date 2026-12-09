import { Button } from '../Button'

/** F-GEN1: the buttons under every Add and Edit dialog. Both wait while a save is out. */
export function FormFooter({
  editing,
  pending,
  addLabel,
  onCancel,
}: {
  editing: boolean
  pending: boolean
  /** The submit button when adding, such as "Add deal". Editing always says "Save changes". */
  addLabel: string
  onCancel: () => void
}) {
  let label = editing ? 'Save changes' : addLabel
  if (pending) label = 'Saving…'
  return (
    <>
      <Button onClick={onCancel} disabled={pending}>
        Cancel
      </Button>
      <Button type="submit" variant="primary" disabled={pending}>
        {label}
      </Button>
    </>
  )
}
