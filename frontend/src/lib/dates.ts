/** R2: dates read `8 Dec 2026`, and are relative (`Today`, `3 days ago`) near today (AMB-2). */

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const DAY_MS = 86_400_000

/** A plain date `2026-12-08` as a local date. It has no time zone, so it must not shift. */
export function parseDate(iso: string): Date {
  const [year = 1970, month = 1, day = 1] = iso.slice(0, 10).split('-').map(Number)
  // `new Date(26, 0, 1)` means 1926, so the year is set on its own to keep it as written.
  const date = new Date(0)
  date.setFullYear(year, month - 1, day)
  date.setHours(0, 0, 0, 0)
  return date
}

/** The years the server accepts for a date or a time (AMB-86). */
export const MIN_YEAR = 1990
export const MAX_YEAR = 2100
export const DATE_RANGE_MESSAGE = `Enter a date between ${MIN_YEAR} and ${MAX_YEAR}.`

/** Whether a date or a `datetime-local` value, typed or picked, is a year people could mean. */
export function isReasonableDate(value: string): boolean {
  const year = /^(\d+)-/.exec(value)?.[1]
  return year !== undefined && Number(year) >= MIN_YEAR && Number(year) <= MAX_YEAR
}

export function toIsoDate(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${String(date.getFullYear()).padStart(4, '0')}-${month}-${day}`
}

/** The user's local date today, as `YYYY-MM-DD` (AMB-1). */
export function todayIso(now: Date = new Date()): string {
  return toIsoDate(now)
}

/** `8 Dec 2026`. */
export function formatDate(iso: string): string {
  const date = parseDate(iso)
  return `${date.getDate()} ${MONTHS[date.getMonth()]} ${date.getFullYear()}`
}

/** A stored UTC timestamp (`2026-12-08T14:30:00Z`) as a local date. */
export function localDateOf(timestamp: string): string {
  return toIsoDate(new Date(timestamp))
}

/** `8 Dec 2026, 14:30` in the user's time zone. */
export function formatDateTime(timestamp: string): string {
  const date = new Date(timestamp)
  const time = `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`
  return `${formatDate(toIsoDate(date))}, ${time}`
}

/** Whole days from `from` to `to` (positive when `to` is later). */
export function daysBetween(from: string, to: string): number {
  return Math.round((parseDate(to).getTime() - parseDate(from).getTime()) / DAY_MS)
}

export function addDays(iso: string, days: number): string {
  const date = parseDate(iso)
  date.setDate(date.getDate() + days)
  return toIsoDate(date)
}

/**
 * A date as people say it: `Today`, `Yesterday`, `3 days ago`, `Tomorrow`, `In 3 days` within a
 * week either side of today, and `8 Nov 2026` beyond that. `title` is always the full date, for hover.
 */
export function describeDate(
  iso: string,
  today: string = todayIso(),
): { label: string; title: string } {
  const title = formatDate(iso)
  const offset = daysBetween(today, iso)
  if (offset === 0) return { label: 'Today', title }
  if (offset === -1) return { label: 'Yesterday', title }
  if (offset === 1) return { label: 'Tomorrow', title }
  if (offset < 0 && offset >= -7) return { label: `${-offset} days ago`, title }
  if (offset > 0 && offset <= 7) return { label: `In ${offset} days`, title }
  return { label: title, title }
}

/** Same, for a stored UTC timestamp: the day is the user's local day. */
export function describeTimestamp(
  timestamp: string,
  today: string = todayIso(),
): { label: string; title: string } {
  return {
    label: describeDate(localDateOf(timestamp), today).label,
    title: formatDateTime(timestamp),
  }
}

/** "3 days overdue" and the like, for a follow-up date. */
export function overdueLabel(daysOverdue: number): string {
  return daysOverdue === 1 ? '1 day overdue' : `${daysOverdue} days overdue`
}

/** The next Monday strictly after `iso`: on a Monday it is 7 days ahead (AMB-21). */
export function nextMonday(iso: string): string {
  const day = parseDate(iso).getDay() // 0 is Sunday
  return addDays(iso, (8 - day) % 7 || 7)
}

/** `14:30` in the user's time zone, for a stored UTC timestamp. */
export function timeOf(timestamp: string): string {
  const date = new Date(timestamp)
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`
}

/** A stored UTC timestamp as the value of a `datetime-local` input: `2026-12-08T14:30`. */
export function toLocalInput(timestamp: string): string {
  return `${localDateOf(timestamp)}T${timeOf(timestamp)}`
}

/** A `datetime-local` value, read as the user's local time, as a UTC timestamp to send. */
export function fromLocalInput(value: string): string {
  return new Date(value).toISOString()
}

/** The current moment as the value of a `datetime-local` input. */
export function nowLocalInput(now: Date = new Date()): string {
  return `${toIsoDate(now)}T${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`
}
