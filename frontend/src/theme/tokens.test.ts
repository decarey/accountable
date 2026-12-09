import { describe, expect, it } from 'vitest'
import themeCss from './theme.css?raw'

const DARK_SELECTOR = ":root[data-theme='dark']"

/** Read every `--color-*: #hex` in a piece of theme.css. */
function readColors(css: string): Record<string, string> {
  const colors: Record<string, string> = {}
  for (const match of css.matchAll(/--color-([a-z-]+):\s*(#[0-9a-fA-F]{6})\s*;/g)) {
    colors[match[1]!] = match[2]!.toLowerCase()
  }
  return colors
}

/** The body of the first `{ ... }` block after `opener`. */
function block(css: string, opener: string): string {
  const start = css.indexOf(opener)
  if (start < 0) throw new Error(`theme.css has no ${opener} block`)
  const open = css.indexOf('{', start)
  return css.slice(open + 1, css.indexOf('}', open))
}

function channel(value: number): number {
  const c = value / 255
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
}

function rgb(hex: string): number[] {
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
}

function luminance(hex: string): number {
  const [r, g, b] = rgb(hex).map(channel)
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!
}

export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi! + 0.05) / (lo! + 0.05)
}

/** `top` laid over `under` at `share` strength, as Tailwind's `bg-x/60` draws it. */
function wash(top: string, under: string, share: number): string {
  const [t, u] = [rgb(top), rgb(under)]
  const mixed = t.map((v, i) => Math.round(v * share + u[i]! * (1 - share)))
  return `#${mixed.map((v) => v.toString(16).padStart(2, '0')).join('')}`
}

const light = readColors(block(themeCss, '@theme'))
const darkOverrides = readColors(block(themeCss, DARK_SELECTOR))
const dark = { ...light, ...darkOverrides }
const AA = 4.5
const GRAPHIC = 3

/** SH6, T11: the tokens that take a second value in dark mode. Everything else is a brand constant. */
const ROLES = [
  'page',
  'panel',
  'ink',
  'ink-soft',
  'tint',
  'line',
  'strong',
  'sea-green-ink',
  'marigold-ink',
  'coral-ink',
  'cerulean-ink',
  'raspberry-ink',
  'sea-green-on-strong',
  'coral-on-strong',
]

describe('brand tokens', () => {
  it('[QB4] match the brand skill colours exactly', () => {
    expect(light['sea-green']).toBe('#06d6a0')
    expect(light['marigold']).toBe('#ffc145')
    expect(light['coral']).toBe('#f78c6b')
    expect(light['cerulean']).toBe('#118ab2')
    expect(light['raspberry']).toBe('#ef476f')
    expect(light['midnight']).toBe('#073b4c')
    expect(light['sea-mist']).toBe('#cdd8db')
    expect(light['page']).toBe('#f0f4f5')
  })

  it('[SH6] light mode keeps the exact colours it had before dark mode', () => {
    expect(light).toMatchObject({
      page: '#f0f4f5',
      panel: '#ffffff',
      ink: '#073b4c',
      'ink-soft': '#476470',
      tint: '#cdd8db',
      line: '#cdd8db',
      strong: '#073b4c',
      'sea-green-ink': '#037c5d',
      'marigold-ink': '#8a6825',
      'coral-ink': '#a15b46',
      'cerulean-ink': '#0f7799',
      'raspberry-ink': '#c43a5b',
      'sea-green-on-strong': '#06d6a0',
      'coral-on-strong': '#f78c6b',
      'cerulean-deep': '#0f7799',
      'raspberry-deep': '#c43a5b',
      'midnight-soft': '#476470',
    })
  })

  it('[SH6] dark mode uses the brand skill dark surfaces and ink', () => {
    expect(dark['page']).toBe('#04232e')
    expect(dark['panel']).toBe('#000000')
    expect(dark['ink']).toBe(light['sea-mist'])
  })

  it('[T11] dark mode changes role tokens only, so chips and brand fills read the same', () => {
    expect(Object.keys(darkOverrides).sort()).toEqual([...ROLES].sort())
  })

  // Text colour on fill colour, for every chip, button and marker the app draws.
  const pairings: [string, string, string][] = [
    ['Midnight on Sea Green', 'midnight', 'sea-green'],
    ['Midnight on Marigold', 'midnight', 'marigold'],
    ['Midnight on Coral', 'midnight', 'coral'],
    ['Midnight on the grey chip', 'midnight', 'sea-mist'],
    ['White on Cerulean (deep)', 'white', 'cerulean-deep'],
    ['White on Raspberry (deep)', 'white', 'raspberry-deep'],
    ['White on a strong fill', 'white', 'strong'],
    ['White on soft Midnight', 'white', 'midnight-soft'],
    ['Sea Mist on a strong fill', 'sea-mist', 'strong'],
    ['Sea Green on a strong fill', 'sea-green-on-strong', 'strong'],
    ['Ink on the page', 'ink', 'page'],
    ['Ink on a panel', 'ink', 'panel'],
    ['Soft ink on a panel', 'ink-soft', 'panel'],
    ['Soft ink on the page', 'ink-soft', 'page'],
    ['Sea Green ink on a panel', 'sea-green-ink', 'panel'],
    ['Sea Green ink on the page', 'sea-green-ink', 'page'],
    ['Marigold ink on a panel', 'marigold-ink', 'panel'],
    ['Marigold ink on the page', 'marigold-ink', 'page'],
    ['Coral ink on a panel', 'coral-ink', 'panel'],
    ['Cerulean ink on a panel', 'cerulean-ink', 'panel'],
    ['Cerulean ink on the page', 'cerulean-ink', 'page'],
    ['Raspberry ink on a panel', 'raspberry-ink', 'panel'],
    ['Raspberry ink on the page', 'raspberry-ink', 'page'],
  ]
  const modes: [string, Record<string, string>][] = [
    ['light', { ...light, white: '#ffffff' }],
    ['dark', { ...dark, white: '#ffffff' }],
  ]
  const cases = modes.flatMap(([mode, colors]) =>
    pairings.map(([label, text, fill]) => [mode, label, text, fill, colors] as const),
  )

  it.each(cases)('[QB4] [T11] %s mode: %s meets WCAG AA', (_mode, _label, text, fill, colors) => {
    const textColor = colors[text]
    const fillColor = colors[fill]
    expect(textColor, `missing token ${text}`).toBeDefined()
    expect(fillColor, `missing token ${fill}`).toBeDefined()
    expect(contrast(textColor!, fillColor!)).toBeGreaterThanOrEqual(AA)
  })

  it.each(modes)('[QB4] %s mode: ink stays readable on a hover wash', (_mode, colors) => {
    for (const surface of ['page', 'panel']) {
      const hover = wash(colors['tint']!, colors[surface]!, 0.6)
      expect(contrast(colors['ink']!, hover)).toBeGreaterThanOrEqual(AA)
      expect(contrast(colors['ink-soft']!, hover)).toBeGreaterThanOrEqual(AA)
    }
  })

  it('[T11] in dark mode a strong fill and the toast alert icon still stand out', () => {
    expect(contrast(dark['strong']!, dark['panel']!)).toBeGreaterThanOrEqual(GRAPHIC)
    expect(contrast(dark['coral-on-strong']!, dark['strong']!)).toBeGreaterThanOrEqual(GRAPHIC)
  })

  it('[QB4] the exact Cerulean and Raspberry need the darker shade for small white text', () => {
    // Documents why AMB-39 exists: the brand hex alone does not pass.
    expect(contrast('#ffffff', light['cerulean']!)).toBeLessThan(AA)
    expect(contrast('#ffffff', light['raspberry']!)).toBeLessThan(AA)
  })
})

describe('colours stay in theme.css', () => {
  const sources = import.meta.glob<string>(['../**/*.tsx', '!../**/*.test.tsx'], {
    query: '?raw',
    import: 'default',
    eager: true,
  })

  it('[T11] no screen hard-codes a colour, so every colour follows the mode', () => {
    const offenders = Object.entries(sources).filter(([, source]) =>
      /['"`]#[0-9a-fA-F]{3,8}['"`]|rgba?\(/.test(source),
    )
    expect(Object.keys(sources).length).toBeGreaterThan(20)
    expect(offenders.map(([file]) => file)).toEqual([])
  })
})
