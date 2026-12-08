import { describe, expect, it } from 'vitest'
import { niceTicks } from './scale'

describe('niceTicks', () => {
  it('[D3] steps by round numbers and ends above the tallest value', () => {
    expect(niceTicks(9_700_000)).toEqual([0, 2_500_000, 5_000_000, 7_500_000, 10_000_000])
    expect(niceTicks(36_900_000)).toEqual([0, 10_000_000, 20_000_000, 30_000_000, 40_000_000])
    expect(niceTicks(40_000_000)).toEqual([0, 10_000_000, 20_000_000, 30_000_000, 40_000_000])
    expect(niceTicks(300_000)).toEqual([0, 100_000, 200_000, 300_000])
  })

  it('[D5] still gives an axis when there is nothing to show', () => {
    const ticks = niceTicks(0)
    expect(ticks[0]).toBe(0)
    expect(ticks.length).toBeGreaterThan(1)
  })
})
