import { addDays, nextMonday } from '../../lib/dates'

/** F-ACT4, AMB-21: Tomorrow, In 3 days, and the next Monday after today. */
export function followUpPresets(today: string): { label: string; date: string }[] {
  return [
    { label: 'Tomorrow', date: addDays(today, 1) },
    { label: 'In 3 days', date: addDays(today, 3) },
    { label: 'Next week', date: nextMonday(today) },
  ]
}
