import { act, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { THEME_STORAGE_KEY, applyTheme, readChoice, resolveTheme, useTheme } from './theme'

/** A device whose dark setting the test can flip, as the operating system would. */
function fakeDevice(dark: boolean) {
  const listeners = new Set<() => void>()
  const query = {
    get matches() {
      return dark
    },
    addEventListener: (_: string, listener: () => void) => listeners.add(listener),
    removeEventListener: (_: string, listener: () => void) => listeners.delete(listener),
  }
  vi.stubGlobal('matchMedia', () => query)
  return {
    set(next: boolean) {
      dark = next
      act(() => listeners.forEach((listener) => listener()))
    },
  }
}

afterEach(() => {
  window.localStorage.clear()
  delete document.documentElement.dataset.theme
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('readChoice', () => {
  it('[SH6] is System in a browser that has never chosen', () => {
    expect(readChoice()).toBe('system')
  })

  it('[SH6] is the remembered Light or Dark, and System for anything else', () => {
    window.localStorage.setItem(THEME_STORAGE_KEY, 'dark')
    expect(readChoice()).toBe('dark')
    window.localStorage.setItem(THEME_STORAGE_KEY, 'light')
    expect(readChoice()).toBe('light')
    window.localStorage.setItem(THEME_STORAGE_KEY, 'purple')
    expect(readChoice()).toBe('system')
  })

  it('[SH6] falls back to System when storage is refused', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('refused')
    })
    expect(readChoice()).toBe('system')
  })
})

describe('resolveTheme and applyTheme', () => {
  it('[SH6] System shows what the device shows; Light and Dark show themselves', () => {
    expect(resolveTheme('system', 'dark')).toBe('dark')
    expect(resolveTheme('system', 'light')).toBe('light')
    expect(resolveTheme('light', 'dark')).toBe('light')
    expect(resolveTheme('dark', 'light')).toBe('dark')
  })

  it('[SH6] marks the page dark, and clears the mark for light', () => {
    applyTheme('dark')
    expect(document.documentElement.dataset.theme).toBe('dark')
    applyTheme('light')
    expect(document.documentElement.dataset.theme).toBeUndefined()
  })
})

describe('useTheme', () => {
  it('[SH6] starts on System and follows the device when it changes', () => {
    const device = fakeDevice(false)
    const { result } = renderHook(() => useTheme())
    expect(result.current.choice).toBe('system')
    expect(result.current.theme).toBe('light')
    device.set(true)
    expect(result.current.theme).toBe('dark')
    expect(document.documentElement.dataset.theme).toBe('dark')
    device.set(false)
    expect(document.documentElement.dataset.theme).toBeUndefined()
  })

  it('[SH6] [SH8] a choice applies at once and is remembered, and then the device is ignored', () => {
    const device = fakeDevice(false)
    const { result } = renderHook(() => useTheme())
    act(() => result.current.choose('dark'))
    expect(result.current.theme).toBe('dark')
    expect(document.documentElement.dataset.theme).toBe('dark')
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark')
    device.set(false)
    expect(result.current.theme).toBe('dark')
    act(() => result.current.choose('system'))
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('system')
    expect(result.current.theme).toBe('light')
  })

  it('[KB7] D from System on a dark device gives Light, remembered as Light', () => {
    fakeDevice(true)
    const { result } = renderHook(() => useTheme())
    expect(result.current.theme).toBe('dark')
    act(() => result.current.toggle())
    expect(result.current.choice).toBe('light')
    expect(result.current.theme).toBe('light')
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('light')
    act(() => result.current.toggle())
    expect(result.current.choice).toBe('dark')
  })

  it('[SH6] still switches for this visit when storage is refused', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('refused')
    })
    const { result } = renderHook(() => useTheme())
    act(() => result.current.choose('dark'))
    expect(result.current.theme).toBe('dark')
    expect(document.documentElement.dataset.theme).toBe('dark')
  })

  it('[SH6] a browser with no matchMedia is light on System', () => {
    vi.stubGlobal('matchMedia', undefined)
    const { result } = renderHook(() => useTheme())
    expect(result.current.theme).toBe('light')
  })
})

describe('public/theme-boot.js', () => {
  const [boot = ''] = Object.values(
    import.meta.glob<string>('../../public/theme-boot.js', {
      query: '?raw',
      import: 'default',
      eager: true,
    }),
  )
  const [indexHtml = ''] = Object.values(
    import.meta.glob<string>('../../index.html', { query: '?raw', import: 'default', eager: true }),
  )
  const runBoot = () => new Function(boot)()

  it('[SH6] runs from <head>, before the app, as a file of its own and not an inline script', () => {
    expect(indexHtml).toContain('<script src="/theme-boot.js"></script>')
    expect(indexHtml.indexOf('/theme-boot.js')).toBeLessThan(indexHtml.indexOf('</head>'))
    expect(indexHtml).not.toMatch(/<script>/)
  })

  it.each([
    ['dark', false, 'dark'],
    ['light', true, undefined],
    ['system', true, 'dark'],
    ['system', false, undefined],
    [null, true, 'dark'],
  ] as const)(
    '[SH6] with %s remembered and a dark device %s, it marks the page %s',
    (choice, dark, expected) => {
      fakeDevice(dark)
      if (choice) window.localStorage.setItem(THEME_STORAGE_KEY, choice)
      runBoot()
      expect(document.documentElement.dataset.theme).toBe(expected)
    },
  )
})
