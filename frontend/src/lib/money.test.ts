import { describe, expect, it } from 'vitest'
import {
  centsToInput,
  MAX_VALUE_CENTS,
  dollarsToCents,
  formatMoney,
  formatMoneyAxis,
  formatMoneyCompact,
} from './money'

describe('money', () => {
  it('[R1] shows whole dollars with a $ and separators', () => {
    expect(formatMoney(1_250_000)).toBe('$12,500')
    expect(formatMoney(0)).toBe('$0')
    expect(formatMoney(100)).toBe('$1')
    expect(formatMoney(123_456_700)).toBe('$1,234,567')
  })

  it('[R1] shows cents only when there are some', () => {
    expect(formatMoney(1_250_050)).toBe('$12,500.50')
    expect(formatMoney(5)).toBe('$0.05')
    expect(formatMoney(-1_250_000)).toBe('-$12,500')
  })

  it('[R1] never shows a bare number', () => {
    for (const cents of [0, 5, 100, 99_900, 1_250_000, 250_000_000]) {
      expect(formatMoney(cents)).toMatch(/^-?\$/)
      expect(formatMoneyCompact(cents)).toMatch(/^-?US\$/)
    }
  })

  it('[R1] uses US$12.5k in tight spaces', () => {
    expect(formatMoneyCompact(1_250_000)).toBe('US$12.5k')
    expect(formatMoneyCompact(1_200_000)).toBe('US$12k')
    expect(formatMoneyCompact(85_000)).toBe('US$850')
    expect(formatMoneyCompact(0)).toBe('US$0')
    expect(formatMoneyCompact(100_000)).toBe('US$1k')
    expect(formatMoneyCompact(18_400_000)).toBe('US$184k')
  })

  it('[R1] rolls over to millions cleanly', () => {
    expect(formatMoneyCompact(99_950_000)).toBe('US$999.5k')
    expect(formatMoneyCompact(99_995_000)).toBe('US$1m') // 999.95k rounds up to 1m
    expect(formatMoneyCompact(120_000_000)).toBe('US$1.2m')
    expect(formatMoneyCompact(250_000_000)).toBe('US$2.5m')
  })

  it('[R1] reads typed amounts into cents', () => {
    expect(dollarsToCents('12500')).toBe(1_250_000)
    expect(dollarsToCents('12,500')).toBe(1_250_000)
    expect(dollarsToCents('$12,500.50')).toBe(1_250_050)
    expect(dollarsToCents(' US$ 12 500 ')).toBe(1_250_000)
    expect(dollarsToCents('0.5')).toBe(50)
    expect(dollarsToCents('-3')).toBe(-300)
  })

  it('[R1] gives a very long number back as more than any deal can be worth', () => {
    expect(dollarsToCents('99999999999999999999')).toBeGreaterThan(MAX_VALUE_CENTS)
    expect(dollarsToCents('9'.repeat(400))).toBeGreaterThan(MAX_VALUE_CENTS)
    expect(dollarsToCents('10,000,000,000')).toBe(MAX_VALUE_CENTS)
  })

  it('[R1] refuses text that is not an amount', () => {
    for (const bad of ['', 'abc', '12.345', '1.2.3', '12k', '$']) {
      expect(dollarsToCents(bad)).toBeNull()
    }
  })

  it('[R1] round-trips cents through the editable text', () => {
    for (const cents of [0, 5, 100, 1_250_050, 1_250_000]) {
      expect(dollarsToCents(centsToInput(cents))).toBe(cents)
    }
  })
})

describe('formatMoneyAxis', () => {
  it('[D3] keeps axis labels short', () => {
    expect(formatMoneyAxis(0)).toBe('$0')
    expect(formatMoneyAxis(85_000)).toBe('$850')
    expect(formatMoneyAxis(1_200_000)).toBe('$12k')
    expect(formatMoneyAxis(1_250_000)).toBe('$12.5k')
    expect(formatMoneyAxis(15_000_000)).toBe('$150k')
    expect(formatMoneyAxis(120_000_000)).toBe('$1.2m')
    expect(formatMoneyAxis(-1_200_000)).toBe('-$12k')
  })
})
