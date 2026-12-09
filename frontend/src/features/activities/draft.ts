import { useState } from 'react'
import { DATE_RANGE_MESSAGE, fromLocalInput, isReasonableDate, toLocalInput } from '../../lib/dates'
import type { Activity, ActivityInput } from './api'
import { type ActivityType, isActivityType, lastType } from './type'

export const DESCRIPTION_LIMIT = 2000

/** What the log form and the edit form hold while they are being filled in (F-ACT1 to F-ACT4). */
export type ActivityDraft = {
  type: ActivityType
  description: string
  /** A `datetime-local` value, or empty for "now" (F-ACT3). */
  when: string
  /** A plain date, or empty for no follow-up (F-ACT4). */
  followUp: string
}

export function blankDraft(): ActivityDraft {
  return { type: lastType(), description: '', when: '', followUp: '' }
}

export function draftOf(entry: Activity): ActivityDraft {
  return {
    type: isActivityType(entry.type) ? entry.type : 'note',
    description: entry.description,
    when: toLocalInput(entry.occurred_at),
    followUp: entry.follow_up_date ?? '',
  }
}

/** The rule the server also enforces, so the message shows without a round trip. */
export function descriptionError(description: string): string | null {
  const text = description.trim()
  if (!text) return 'Add a description.'
  if (text.length > DESCRIPTION_LIMIT) return 'Use 2,000 characters or fewer.'
  return null
}

/** The year of the follow-up date or the time is one the server accepts (AMB-86). */
export function dateError(draft: ActivityDraft): string | null {
  const dates = [draft.followUp, draft.when].filter((value) => value !== '')
  return dates.every(isReasonableDate) ? null : DATE_RANGE_MESSAGE
}

export function bodyOf(draft: ActivityDraft): Partial<ActivityInput> {
  return {
    type: draft.type,
    description: draft.description.trim(),
    occurred_at: draft.when ? fromLocalInput(draft.when) : undefined,
    follow_up_date: draft.followUp || null,
  }
}

export function useActivityDraft(initial?: () => ActivityDraft) {
  const [draft, setDraft] = useState<ActivityDraft>(initial ?? blankDraft)
  return [draft, (patch: Partial<ActivityDraft>) => setDraft((d) => ({ ...d, ...patch }))] as const
}
