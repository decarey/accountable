/** R1: money is integer cents everywhere except where it is shown, and is never shown bare. */

const wholeDollars = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 })
const dollarsAndCents = new Intl.NumberFormat('en-US', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

/** `$12,500`, or `$12,500.50` when there are cents. */
export function formatMoney(cents: number): string {
  const sign = cents < 0 ? '-' : ''
  const absolute = Math.abs(cents)
  const text =
    absolute % 100 === 0
      ? wholeDollars.format(absolute / 100)
      : dollarsAndCents.format(absolute / 100)
  return `${sign}$${text}`
}

function trimmed(value: number): string {
  return value.toFixed(1).replace(/\.0$/, '')
}

/** `US$12.5k` for tight spaces such as cards and charts. */
export function formatMoneyCompact(cents: number): string {
  const sign = cents < 0 ? '-' : ''
  const dollars = Math.abs(cents) / 100
  if (dollars < 1000) return `${sign}US$${Math.round(dollars)}`
  const thousands = Math.round((dollars / 1000) * 10) / 10
  if (thousands < 1000) return `${sign}US$${trimmed(thousands)}k`
  return `${sign}US$${trimmed(dollars / 1_000_000)}m`
}

/** `$0`, `$850`, `$12k`, `$1.2m`: one style for a chart axis, where there is no room for cents. */
export function formatMoneyAxis(cents: number): string {
  const dollars = Math.abs(cents) / 100
  const sign = cents < 0 ? '-' : ''
  if (dollars < 1000) return `${sign}$${Math.round(dollars)}`
  if (dollars < 1_000_000) return `${sign}$${trimmed(Math.round(dollars / 100) / 10)}k`
  return `${sign}$${trimmed(Math.round(dollars / 100_000) / 10)}m`
}

/** The most a deal can be worth: $10,000,000,000, the same limit as the server. */
export const MAX_VALUE_CENTS = 10 ** 12

/**
 * Turn what someone typed into cents: `12,500`, `$12500.50` and `12 500` all work. Returns null when
 * it is not a money amount, so the form can say so. A very long number comes back huge or imprecise,
 * so callers check it against `MAX_VALUE_CENTS`.
 */
export function dollarsToCents(text: string): number | null {
  const cleaned = text
    .trim()
    .replace(/^US?\$/i, '')
    .replace(/[,\s$]/g, '')
  if (!/^-?\d+(\.\d{1,2})?$/.test(cleaned)) return null
  const [whole = '0', fraction = ''] = cleaned.replace('-', '').split('.')
  const cents = Number(whole) * 100 + Number(fraction.padEnd(2, '0'))
  return cleaned.startsWith('-') ? -cents : cents
}

/** Cents as a plain editable amount, `12500` or `12500.50`. */
export function centsToInput(cents: number): string {
  return cents % 100 === 0 ? String(cents / 100) : (cents / 100).toFixed(2)
}
