import { afterEach, describe, expect, it } from 'vitest'
import { dialogIsOpen, focusSearch, isTyping, SEARCH_INPUT_ID, shortcutFor } from './shortcuts'

const press = (
  key: string,
  extra: Record<string, unknown> = {},
  target: EventTarget | null = null,
) => ({
  key,
  metaKey: false,
  ctrlKey: false,
  altKey: false,
  isComposing: false,
  target,
  ...extra,
})

afterEach(() => {
  document.body.innerHTML = ''
})

describe('shortcutFor', () => {
  it('[KB1] / and Cmd or Ctrl+K go to search', () => {
    expect(shortcutFor(press('/'), false)).toBe('search')
    expect(shortcutFor(press('k', { metaKey: true }), false)).toBe('search')
    expect(shortcutFor(press('k', { ctrlKey: true }), false)).toBe('search')
    expect(shortcutFor(press('K', { ctrlKey: true }), false)).toBe('search')
  })

  it('[KB2] Q opens Quick add, in either case', () => {
    expect(shortcutFor(press('q'), false)).toBe('quick-add')
    expect(shortcutFor(press('Q'), false)).toBe('quick-add')
  })

  it('[KB7] D switches between light and dark mode, in either case', () => {
    expect(shortcutFor(press('d'), false)).toBe('theme')
    expect(shortcutFor(press('D'), false)).toBe('theme')
  })

  it('[KB6] [KB7] D is ignored in a field, with a modifier held, or with a dialog open', () => {
    const field = document.createElement('input')
    document.body.append(field)
    expect(shortcutFor(press('d', {}, field), false)).toBeNull()
    expect(shortcutFor(press('d', { metaKey: true }), false)).toBeNull()
    expect(shortcutFor(press('d', { ctrlKey: true }), false)).toBeNull()
    expect(shortcutFor(press('d', { altKey: true }), false)).toBeNull()
    expect(shortcutFor(press('d'), true)).toBeNull()
  })

  it('[KB6] the letters are ignored while typing in a field', () => {
    for (const tag of ['input', 'textarea', 'select']) {
      const field = document.createElement(tag)
      document.body.append(field)
      expect(shortcutFor(press('q', {}, field), false)).toBeNull()
      expect(shortcutFor(press('/', {}, field), false)).toBeNull()
    }
    const editable = document.createElement('div')
    editable.contentEditable = 'true'
    // jsdom does not compute isContentEditable, so say what a browser would.
    Object.defineProperty(editable, 'isContentEditable', { value: true })
    document.body.append(editable)
    expect(shortcutFor(press('q', {}, editable), false)).toBeNull()
  })

  it('[KB6] a checkbox or a button is not a place to type', () => {
    const box = document.createElement('input')
    box.type = 'checkbox'
    const button = document.createElement('button')
    document.body.append(box, button)
    expect(isTyping(box)).toBe(false)
    expect(shortcutFor(press('q', {}, box), false)).toBe('quick-add')
    expect(shortcutFor(press('/', {}, button), false)).toBe('search')
  })

  it('[KB1] Cmd or Ctrl+K still works from a field, since it is not a single letter', () => {
    const field = document.createElement('input')
    expect(shortcutFor(press('k', { metaKey: true }, field), false)).toBe('search')
  })

  it('[KB6] nothing fires with a dialog open, or with Cmd, Ctrl or Alt held on a letter', () => {
    expect(shortcutFor(press('/'), true)).toBeNull()
    expect(shortcutFor(press('q'), true)).toBeNull()
    expect(shortcutFor(press('k', { metaKey: true }), true)).toBeNull()
    expect(shortcutFor(press('q', { metaKey: true }), false)).toBeNull()
    expect(shortcutFor(press('q', { ctrlKey: true }), false)).toBeNull()
    expect(shortcutFor(press('q', { altKey: true }), false)).toBeNull()
    expect(shortcutFor(press('k', { metaKey: true, altKey: true }), false)).toBeNull()
  })

  it('[KB6] nothing fires while an input method is composing', () => {
    expect(shortcutFor(press('q', { isComposing: true }), false)).toBeNull()
  })

  it('[KB1] other keys do nothing', () => {
    expect(shortcutFor(press('a'), false)).toBeNull()
    expect(shortcutFor(press('Escape'), false)).toBeNull()
    expect(shortcutFor(press('k'), false)).toBeNull()
  })
})

describe('dialogIsOpen', () => {
  it('[KB6] sees a dialog, and an alert dialog', () => {
    expect(dialogIsOpen()).toBe(false)
    const dialog = document.createElement('div')
    dialog.setAttribute('role', 'dialog')
    document.body.append(dialog)
    expect(dialogIsOpen()).toBe(true)
    dialog.setAttribute('role', 'alertdialog')
    expect(dialogIsOpen()).toBe(true)
    dialog.remove()
    expect(dialogIsOpen()).toBe(false)
  })
})

describe('dialogIsOpen with a menu', () => {
  it('[KB6] [SH8] sees an open menu, such as the user menu, so no shortcut fires under it', () => {
    const menu = document.createElement('div')
    menu.setAttribute('role', 'menu')
    document.body.append(menu)
    expect(dialogIsOpen()).toBe(true)
    expect(shortcutFor(press('d'), dialogIsOpen())).toBeNull()
    expect(shortcutFor(press('k', { metaKey: true }), dialogIsOpen())).toBeNull()
    menu.remove()
    expect(dialogIsOpen()).toBe(false)
  })
})

describe('focusSearch', () => {
  it('[KB1] puts the focus in the search box in the top bar', () => {
    const box = document.createElement('input')
    box.id = SEARCH_INPUT_ID
    document.body.append(box)
    focusSearch()
    expect(box).toHaveFocus()
  })

  it('[KB1] does nothing where there is no search box, such as on the sign-in screen', () => {
    expect(() => focusSearch()).not.toThrow()
  })
})
