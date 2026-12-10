import { useEffect, useRef } from 'react'

/** The search box in the top bar (GS1), which `/` and Cmd/Ctrl+K put the focus in (KB1). */
export const SEARCH_INPUT_ID = 'global-search'

/** KB1: put the focus in the search box, which opens its results. */
export function focusSearch(root: Document = document): void {
  root.getElementById(SEARCH_INPUT_ID)?.focus()
}

/** KB1, KB2 and KB7: which action a key press asks for, if any. */
export type Shortcut = 'search' | 'quick-add' | 'theme'

export type KeyPress = Pick<
  KeyboardEvent,
  'key' | 'metaKey' | 'ctrlKey' | 'altKey' | 'isComposing'
> & { target: EventTarget | null }

const NON_TEXT_INPUTS = new Set([
  'checkbox',
  'radio',
  'button',
  'submit',
  'reset',
  'range',
  'color',
])

/** KB6: is the focus somewhere a person types? Single letters are theirs to type there. */
export function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  if (target.isContentEditable) return true
  if (target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement) return true
  if (target instanceof HTMLInputElement) return !NON_TEXT_INPUTS.has(target.type)
  return false
}

/** AMB-28, KB6: with a dialog or a menu (the user menu) open, the shortcuts do nothing. */
export function dialogIsOpen(root: ParentNode = document): boolean {
  return root.querySelector('[role="dialog"], [role="alertdialog"], [role="menu"]') !== null
}

/**
 * KB1, KB2, KB6, KB7: `/` and Cmd or Ctrl+K go to the search box, `Q` opens Quick add, `D` switches between
 * light and dark mode. The letters are ignored
 * while typing in a field, with Cmd, Ctrl or Alt held, or with a dialog open. Cmd or Ctrl+K is not
 * a letter on its own, so it works from a field too.
 */
export function shortcutFor(press: KeyPress, dialogOpen: boolean): Shortcut | null {
  if (press.isComposing || dialogOpen) return null
  const key = press.key.toLowerCase()
  if (key === 'k' && (press.metaKey || press.ctrlKey) && !press.altKey) return 'search'
  if (press.metaKey || press.ctrlKey || press.altKey || isTyping(press.target)) return null
  if (key === '/') return 'search'
  if (key === 'q') return 'quick-add'
  if (key === 'd') return 'theme'
  return null
}

/**
 * Listens for the shortcuts on the whole page. Escape in a text box lets go of it, so the next
 * key press is a shortcut again (KB3, KB6): the log form on a record page starts with focus in it.
 */
export function useGlobalShortcuts(handlers: Record<Shortcut, () => void>): void {
  const latest = useRef(handlers)
  useEffect(() => {
    latest.current = handlers
  })
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.defaultPrevented) return
      const open = dialogIsOpen()
      const shortcut = shortcutFor(event, open)
      if (shortcut) {
        event.preventDefault()
        latest.current[shortcut]()
      } else if (event.key === 'Escape' && !open && event.target instanceof HTMLTextAreaElement) {
        event.target.blur()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])
}
