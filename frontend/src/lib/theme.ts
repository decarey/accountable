import { useCallback, useEffect, useState, useSyncExternalStore } from 'react'

/** What is showing. */
export type Theme = 'light' | 'dark'
/** What the person chose in the user menu (SH6, SH8). System follows the device. */
export type ThemeChoice = Theme | 'system'

/** Kept in step with public/theme-boot.js, which applies it before the first paint. */
export const THEME_STORAGE_KEY = 'accountable.theme'
const DARK_QUERY = '(prefers-color-scheme: dark)'

/** SH6: System unless this browser remembers Light or Dark. Storage can be refused: System too. */
export function readChoice(): ThemeChoice {
  try {
    const stored = window.localStorage.getItem(THEME_STORAGE_KEY)
    return stored === 'light' || stored === 'dark' ? stored : 'system'
  } catch {
    return 'system'
  }
}

function rememberChoice(choice: ThemeChoice): void {
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, choice)
  } catch {
    // Private browsing can refuse storage. The mode still switches for this visit.
  }
}

/** The device's own setting. A browser that can't say is light. */
function deviceTheme(): Theme {
  return typeof window.matchMedia === 'function' && window.matchMedia(DARK_QUERY).matches
    ? 'dark'
    : 'light'
}

function watchDevice(changed: () => void): () => void {
  if (typeof window.matchMedia !== 'function') return () => undefined
  const query = window.matchMedia(DARK_QUERY)
  query.addEventListener('change', changed)
  return () => query.removeEventListener('change', changed)
}

export function resolveTheme(choice: ThemeChoice, device: Theme): Theme {
  return choice === 'system' ? device : choice
}

/** The tokens in theme.css switch on this attribute, so every screen follows at once. */
export function applyTheme(theme: Theme, root: HTMLElement = document.documentElement): void {
  if (theme === 'dark') root.dataset.theme = 'dark'
  else delete root.dataset.theme
}

export type ThemeState = {
  choice: ThemeChoice
  theme: Theme
  /** The menu's Light, Dark or System: applied at once and remembered. */
  choose: (choice: ThemeChoice) => void
  /** KB7: `D` sets the opposite of what is showing, as that choice, so on System it leaves System. */
  toggle: () => void
}

/** SH6, KB7: the remembered choice, what it shows now, following the device live on System. */
export function useTheme(): ThemeState {
  const [choice, setChoice] = useState<ThemeChoice>(readChoice)
  const device = useSyncExternalStore(watchDevice, deviceTheme, () => 'light' as const)
  const theme = resolveTheme(choice, device)
  useEffect(() => {
    applyTheme(theme)
  }, [theme])
  const choose = useCallback((next: ThemeChoice) => {
    rememberChoice(next)
    setChoice(next)
  }, [])
  const toggle = useCallback(() => choose(theme === 'dark' ? 'light' : 'dark'), [choose, theme])
  return { choice, theme, choose, toggle }
}
