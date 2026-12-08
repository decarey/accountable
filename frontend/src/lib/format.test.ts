import { describe, expect, it } from 'vitest'
import { formatNumber, listCounts, plural } from './format'

describe('format', () => {
  it('[T3] puts thousands separators in numbers', () => {
    expect(formatNumber(3412)).toBe('3,412')
    expect(formatNumber(26)).toBe('26')
  })

  it('[T6] counts things with the right plural', () => {
    expect(plural(1, 'contact')).toBe('1 contact')
    expect(plural(0, 'contact')).toBe('0 contacts')
    expect(plural(12, 'activity', 'activities')).toBe('12 activities')
  })

  it('[T6] lists counts in plain English and leaves out zeros', () => {
    expect(
      listCounts([
        [4, 'contact'],
        [3, 'deal'],
        [12, 'activity', 'activities'],
      ]),
    ).toBe('4 contacts, 3 deals and 12 activities')
    expect(
      listCounts([
        [1, 'contact'],
        [0, 'deal'],
        [2, 'activity', 'activities'],
      ]),
    ).toBe('1 contact and 2 activities')
    expect(
      listCounts([
        [0, 'contact'],
        [5, 'deal'],
      ]),
    ).toBe('5 deals')
    expect(listCounts([[0, 'contact']])).toBe('')
  })
})
