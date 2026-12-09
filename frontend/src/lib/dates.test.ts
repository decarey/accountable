import { describe, expect, it } from 'vitest'
import {
  addDays,
  daysBetween,
  describeDate,
  describeTimestamp,
  formatDate,
  formatDateTime,
  isReasonableDate,
  overdueLabel,
  parseDate,
  toIsoDate,
  todayIso,
} from './dates'

const TODAY = '2026-12-08'

describe('dates', () => {
  it('[R2] shows a date as 8 Dec 2026', () => {
    expect(formatDate('2026-12-08')).toBe('8 Dec 2026')
    expect(formatDate('2026-01-01')).toBe('1 Jan 2026')
    expect(formatDate('2026-09-30')).toBe('30 Sep 2026')
    expect(formatDate('2027-02-28')).toBe('28 Feb 2027')
  })

  it('[R2] does not shift a plain date by the time zone', () => {
    expect(toIsoDate(parseDate('2026-03-29'))).toBe('2026-03-29')
    expect(toIsoDate(parseDate('2026-10-25'))).toBe('2026-10-25') // a daylight saving change
    expect(todayIso(new Date(2026, 11, 8, 23, 59))).toBe('2026-12-08')
    expect(todayIso(new Date(2026, 11, 8, 0, 1))).toBe('2026-12-08')
  })

  it('[R2] says Today, Yesterday and Tomorrow', () => {
    expect(describeDate('2026-12-08', TODAY).label).toBe('Today')
    expect(describeDate('2026-12-07', TODAY).label).toBe('Yesterday')
    expect(describeDate('2026-12-09', TODAY).label).toBe('Tomorrow')
  })

  it('[R2] says 3 days ago and In 3 days within a week', () => {
    expect(describeDate('2026-12-05', TODAY).label).toBe('3 days ago')
    expect(describeDate('2026-12-01', TODAY).label).toBe('7 days ago')
    expect(describeDate('2026-12-11', TODAY).label).toBe('In 3 days')
    expect(describeDate('2026-12-15', TODAY).label).toBe('In 7 days')
  })

  it('[R2] falls back to the full date beyond a week', () => {
    expect(describeDate('2026-11-30', TODAY).label).toBe('30 Nov 2026')
    expect(describeDate('2026-12-16', TODAY).label).toBe('16 Dec 2026')
    expect(describeDate('2025-12-08', TODAY).label).toBe('8 Dec 2025')
  })

  it('[R2] always keeps the full date for the hover text', () => {
    expect(describeDate('2026-12-05', TODAY).title).toBe('5 Dec 2026')
    expect(describeDate('2026-12-08', TODAY).title).toBe('8 Dec 2026')
  })

  it('[R2] counts days across month and year ends', () => {
    expect(daysBetween('2026-12-31', '2027-01-02')).toBe(2)
    expect(daysBetween('2027-03-01', '2027-02-28')).toBe(-1)
    expect(addDays('2026-12-30', 3)).toBe('2027-01-02')
    expect(addDays('2026-12-08', -8)).toBe('2026-11-30')
  })

  it('[R2] shows a stored UTC time in the local zone, with the full time on hover', () => {
    const stamp = new Date(2026, 11, 8, 14, 30).toISOString() // 8 Dec, 14:30 local
    expect(formatDateTime(stamp)).toBe('8 Dec 2026, 14:30')
    const described = describeTimestamp(stamp, TODAY)
    expect(described.label).toBe('Today')
    expect(described.title).toBe('8 Dec 2026, 14:30')
  })

  it('[R2] words overdue follow-ups', () => {
    expect(overdueLabel(1)).toBe('1 day overdue')
    expect(overdueLabel(3)).toBe('3 days overdue')
  })
})

describe('follow-up dates', () => {
  it('[F-ACT4] next week is the next Monday strictly after today (AMB-21)', async () => {
    const { nextMonday } = await import('./dates')
    expect(nextMonday('2026-12-08')).toBe('2026-12-14') // a Tuesday
    expect(nextMonday('2026-12-13')).toBe('2026-12-14') // a Sunday
    expect(nextMonday('2026-12-14')).toBe('2026-12-21') // a Monday is 7 days ahead
    expect(nextMonday('2026-12-31')).toBe('2027-01-04') // across the year
  })

  it('[F-ACT3] a timestamp round-trips through a datetime-local value', async () => {
    const { fromLocalInput, toLocalInput } = await import('./dates')
    const local = toLocalInput('2026-12-08T14:30:00Z')
    expect(local).toMatch(/^2026-12-0[89]T\d\d:30$/)
    expect(fromLocalInput(local)).toBe('2026-12-08T14:30:00.000Z')
  })
})

describe('years', () => {
  it('[R2] keeps a two-digit year as written instead of reading it as 19xx', () => {
    const date = parseDate('0026-12-08')
    expect([date.getFullYear(), date.getMonth(), date.getDate()]).toEqual([26, 11, 8])
    expect(toIsoDate(date)).toBe('0026-12-08') // written back with four digits
    expect(formatDate('0026-12-08')).toBe('8 Dec 26')
    expect(parseDate('2026-02-28').getFullYear()).toBe(2026)
    expect(toIsoDate(parseDate('2024-02-29'))).toBe('2024-02-29') // a leap day stays put
  })

  it('[F-DEAL7] [F-ACT4] accepts years from 1990 to 2100 and nothing outside', () => {
    for (const ok of ['1990-01-01', '2026-12-08', '2100-12-31', '2026-12-08T14:30']) {
      expect(isReasonableDate(ok), ok).toBe(true)
    }
    for (const bad of ['0026-12-08', '1989-12-31', '2101-01-01', '275760-09-13', '', 'soon']) {
      expect(isReasonableDate(bad), bad).toBe(false)
    }
  })
})
