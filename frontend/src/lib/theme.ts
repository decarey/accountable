import { useCallback, useEffect, useState } from 'react'

export type Theme = 'light' | 'dark'

/** Kept in step with the inline script in index.html, which applies it before the first paint. */
export const THEME_STORAGE_KEY = 'accountable.theme'

/** SH6: light unless this browser remembers dark. Storage can be refused, which also means light. */
export function readTheme(): Theme {
  try {
    return window.localStorage.getItem(THEME_STORAGE_KEY) === 'dark' ? 'dark' : 'light'
  } catch {
    return 'light'
  }
}

/** The tokens in theme.css switch on this attribute, so every screen follows at once. */
export function applyTheme(theme: Theme, root: HTMLElement = document.documentElement): void {
  if (theme === 'dark') root.dataset.theme = 'dark'
  else delete root.dataset.theme
}

function rememberTheme(theme: Theme): void {
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, theme)
  } catch {
    // Private browsing can refuse storage. The mode still switches for this visit.
  }
}

/** SH5, SH6, KB7: the current mode, and a switch that applies and remembers the other one. */
export function useTheme(): [Theme, () => void] {
  const [theme, setTheme] = useState<Theme>(readTheme)
  useEffect(() => {
    applyTheme(theme)
  }, [theme])
  const toggle = useCallback(() => {
    setTheme((current) => {
      const next = current === 'dark' ? 'light' : 'dark'
      rememberTheme(next)
      return next
    })
  }, [])
  return [theme, toggle]
}
