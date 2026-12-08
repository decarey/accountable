import type { ChipTone } from '../../components/Chip'
import type { FilterOption } from '../../components/SegmentedFilter'

export const CONTACT_STATUSES = ['lead', 'qualified', 'customer'] as const
export type ContactStatus = (typeof CONTACT_STATUSES)[number]

/** T10: Lead Cerulean, Qualified Marigold, Customer Sea Green. */
export const statusTone: Record<ContactStatus, ChipTone> = {
  lead: 'cerulean',
  qualified: 'marigold',
  customer: 'sea-green',
}

export const statusLabel: Record<ContactStatus, string> = {
  lead: 'Lead',
  qualified: 'Qualified',
  customer: 'Customer',
}

/** TC2: the filter above the table. */
export const statusFilterOptions: FilterOption[] = [
  { value: '', label: 'All' },
  ...CONTACT_STATUSES.map((value) => ({ value, label: statusLabel[value] })),
]

export function isContactStatus(value: string): value is ContactStatus {
  return (CONTACT_STATUSES as readonly string[]).includes(value)
}
