const numbers = new Intl.NumberFormat('en-US')

/** `3,412`. */
export function formatNumber(value: number): string {
  return numbers.format(value)
}

/** `1 contact`, `4 contacts`. */
export function plural(count: number, one: string, many = `${one}s`): string {
  return `${formatNumber(count)} ${count === 1 ? one : many}`
}

/** "4 contacts, 3 deals and 12 activities", leaving out anything that is zero. Empty when all are. */
export function listCounts(parts: [number, string, string?][]): string {
  const shown = parts
    .filter(([count]) => count > 0)
    .map(([count, one, many]) => plural(count, one, many))
  if (shown.length <= 1) return shown.join('')
  return `${shown.slice(0, -1).join(', ')} and ${shown[shown.length - 1]}`
}
