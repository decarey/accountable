import { describe, expect, it } from 'vitest'
import themeCss from './theme.css?raw'

/** Read every `--color-*: #hex` from the one source of truth, theme.css. */
function readColors(css: string): Record<string, string> {
  const colors: Record<string, string> = {}
  for (const match of css.matchAll(/--color-([a-z-]+):\s*(#[0-9a-fA-F]{6})\s*;/g)) {
    colors[match[1]!] = match[2]!.toLowerCase()
  }
  return colors
}

function channel(value: number): number {
  const c = value / 255
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
}

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => channel(parseInt(hex.slice(i, i + 2), 16)))
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!
}

export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi! + 0.05) / (lo! + 0.05)
}

const c = readColors(themeCss)
const AA = 4.5

describe('brand tokens', () => {
  it('[QB4] match the brand skill colours exactly', () => {
    expect(c['sea-green']).toBe('#06d6a0')
    expect(c['marigold']).toBe('#ffc145')
    expect(c['coral']).toBe('#f78c6b')
    expect(c['cerulean']).toBe('#118ab2')
    expect(c['raspberry']).toBe('#ef476f')
    expect(c['midnight']).toBe('#073b4c')
    expect(c['sea-mist']).toBe('#cdd8db')
    expect(c['page']).toBe('#f0f4f5')
  })

  // Text colour on fill colour, for every chip, button and marker the app draws.
  const pairings: [string, string, string][] = [
    ['Midnight on Sea Green', 'midnight', 'sea-green'],
    ['Midnight on Marigold', 'midnight', 'marigold'],
    ['Midnight on Coral', 'midnight', 'coral'],
    ['White on Cerulean (deep)', 'panel', 'cerulean-deep'],
    ['White on Raspberry (deep)', 'panel', 'raspberry-deep'],
    ['White on Midnight', 'panel', 'midnight'],
    ['Midnight on the page', 'midnight', 'page'],
    ['Midnight on a panel', 'midnight', 'panel'],
    ['Soft Midnight on a panel', 'midnight-soft', 'panel'],
    ['Soft Midnight on the page', 'midnight-soft', 'page'],
    ['Sea Green ink on a panel', 'sea-green-ink', 'panel'],
    ['Sea Green ink on the page', 'sea-green-ink', 'page'],
    ['Marigold ink on a panel', 'marigold-ink', 'panel'],
    ['Marigold ink on the page', 'marigold-ink', 'page'],
    ['Coral ink on a panel', 'coral-ink', 'panel'],
    ['Cerulean (deep) on a panel', 'cerulean-deep', 'panel'],
    ['Cerulean (deep) on the page', 'cerulean-deep', 'page'],
    ['Raspberry (deep) on a panel', 'raspberry-deep', 'panel'],
    ['Raspberry (deep) on the page', 'raspberry-deep', 'page'],
  ]

  it.each(pairings)('[QB4] %s meets WCAG AA', (_label, text, fill) => {
    const textColor = c[text]
    const fillColor = c[fill]
    expect(textColor, `missing token ${text}`).toBeDefined()
    expect(fillColor, `missing token ${fill}`).toBeDefined()
    expect(contrast(textColor!, fillColor!)).toBeGreaterThanOrEqual(AA)
  })

  it('[QB4] the exact Cerulean and Raspberry need the darker shade for small white text', () => {
    // Documents why AMB-39 exists: the brand hex alone does not pass.
    expect(contrast(c['panel']!, c['cerulean']!)).toBeLessThan(AA)
    expect(contrast(c['panel']!, c['raspberry']!)).toBeLessThan(AA)
  })
})
