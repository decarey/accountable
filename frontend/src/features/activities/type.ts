import type { ComponentType, SVGProps } from 'react'
import { MailIcon, NoteIcon, PhoneIcon } from '../../components/icons'

export const ACTIVITY_TYPES = ['note', 'call', 'email'] as const
export type ActivityType = (typeof ACTIVITY_TYPES)[number]

export const typeLabel: Record<ActivityType, string> = {
  note: 'Note',
  call: 'Call',
  email: 'Email',
}

export const typeIcon: Record<ActivityType, ComponentType<SVGProps<SVGSVGElement>>> = {
  note: NoteIcon,
  call: PhoneIcon,
  email: MailIcon,
}

export function isActivityType(value: string | null | undefined): value is ActivityType {
  return (ACTIVITY_TYPES as readonly string[]).includes(value ?? '')
}

const STORAGE_KEY = 'accountable.lastActivityType'

/** F-ACT1, AMB-23: the type last used is remembered in this browser. It starts as a note. */
export function lastType(): ActivityType {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY)
    return isActivityType(stored) ? stored : 'note'
  } catch {
    return 'note'
  }
}

export function rememberType(type: ActivityType): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, type)
  } catch {
    // Private browsing can refuse storage. Remembering is a nicety, so carry on.
  }
}
