import { Chip } from '../../components/Chip'
import { isContactStatus, statusLabel, statusTone } from './status'

export function StatusChip({ status }: { status: string }) {
  if (!isContactStatus(status)) return <Chip tone="grey">{status}</Chip>
  return <Chip tone={statusTone[status]}>{statusLabel[status]}</Chip>
}
