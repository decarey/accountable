import { act, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { THEME_STORAGE_KEY, applyTheme, readTheme, useTheme } from './theme'

afterEach(() => {
  window.localStorage.clear()
  delete document.documentElement.dataset.theme
  vi.restoreAllMocks()
})

describe('readTheme', () => {
  it('[SH6] is light in a browser that has never chosen', () => {
    expect(readTheme()).toBe('light')
  })

  it('[SH6] is dark when this browser remembers dark, and light for anything else', () => {
    window.localStorage.setItem(THEME_STORAGE_KEY, 'dark')
    expect(readTheme()).toBe('dark')
    window.localStorage.setItem(THEME_STORAGE_KEY, 'purple')
    expect(readTheme()).toBe('light')
  })

  it('[SH6] falls back to light when storage is refused', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('refused')
    })
    expect(readTheme()).toBe('light')
  })
})

describe('applyTheme', () => {
  it('[SH6] marks the page dark, and clears the mark for light', () => {
    applyTheme('dark')
    expect(document.documentElement.dataset.theme).toBe('dark')
    applyTheme('light')
    expect(document.documentElement.dataset.theme).toBeUndefined()
  })
})

describe('useTheme', () => {
  it('[SH5] [SH6] switches the page and remembers the choice', () => {
    const { result } = renderHook(() => useTheme())
    expect(result.current[0]).toBe('light')

    act(() => result.current[1]())
    expect(result.current[0]).toBe('dark')
    expect(document.documentElement.dataset.theme).toBe('dark')
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark')

    act(() => result.current[1]())
    expect(result.current[0]).toBe('light')
    expect(document.documentElement.dataset.theme).toBeUndefined()
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('light')
  })

  it('[SH6] still switches for this visit when storage is refused', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('refused')
    })
    const { result } = renderHook(() => useTheme())
    act(() => result.current[1]())
    expect(result.current[0]).toBe('dark')
    expect(document.documentElement.dataset.theme).toBe('dark')
  })
})

describe('the script in index.html', () => {
  const [indexHtml = ''] = Object.values(
    import.meta.glob<string>('../../index.html', { query: '?raw', import: 'default', eager: true }),
  )

  it('[SH6] reads the same key and value, so a reload opens in the remembered mode', () => {
    expect(indexHtml).toContain(`localStorage.getItem('${THEME_STORAGE_KEY}') === 'dark'`)
    expect(indexHtml).toContain("document.documentElement.dataset.theme = 'dark'")
    // It runs in <head>, before the app's own script and the first paint.
    expect(indexHtml.indexOf(THEME_STORAGE_KEY)).toBeLessThan(indexHtml.indexOf('</head>'))
  })
})
