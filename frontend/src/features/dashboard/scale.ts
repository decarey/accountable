/**
 * Axis ticks that land on round numbers: 0, 25k, 50k, 75k and not 0, 95k, 190k. `maxCents` is the
 * tallest value; the result runs from 0 to the first round number above it, in four or five steps.
 */
export function niceTicks(maxCents: number): number[] {
  const top = Math.max(maxCents, 1) / 100 // work in dollars
  const magnitude = 10 ** Math.floor(Math.log10(top))
  const step =
    [1, 2, 2.5, 5, 10].map((m) => m * magnitude).find((candidate) => top / candidate <= 4) ??
    10 * magnitude
  const ticks: number[] = []
  for (let value = 0; value < top + step; value += step) {
    ticks.push(Math.round(value * 100))
    if (value >= top) break
  }
  return ticks
}
