import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { ThemeChoice } from '../lib/theme'
import { UserMenu } from './UserMenu'

const SAM = { name: 'Sam Patel', email: 'sam@example.com', initials: 'SP' }

function renderMenu(theme: ThemeChoice = 'system') {
  const onThemeChange = vi.fn()
  const onSignOut = vi.fn()
  render(
    <UserMenu account={SAM} theme={theme} onThemeChange={onThemeChange} onSignOut={onSignOut} />,
  )
  return { onThemeChange, onSignOut, user: userEvent.setup() }
}

const badge = () => screen.getByRole('button', { name: 'Account menu, signed in as Sam Patel, SP' })

describe('UserMenu', () => {
  it('[SH8] is a Sea Green badge with the initials in Midnight, named for a screen reader', () => {
    renderMenu()
    expect(badge()).toHaveTextContent('SP')
    expect(badge().className).toContain('bg-sea-green')
    expect(badge().className).toContain('text-midnight')
    expect(badge().className).toContain('rounded-full')
  })

  it('[SH8] opens to the name and email, the theme with the current one ticked, and Sign out', async () => {
    const { user } = renderMenu('dark')
    await user.click(badge())
    const menu = screen.getByRole('menu')
    expect(menu).toHaveTextContent('Sam Patel')
    expect(menu).toHaveTextContent('sam@example.com')
    const themes = screen.getAllByRole('menuitemradio')
    expect(themes.map((t) => t.textContent)).toEqual(['Light', 'Dark', 'System'])
    expect(screen.getByRole('menuitemradio', { name: 'Dark' })).toHaveAttribute(
      'aria-checked',
      'true',
    )
    expect(screen.getByRole('menuitemradio', { name: 'System' })).toHaveAttribute(
      'aria-checked',
      'false',
    )
    expect(screen.getByRole('menuitem', { name: 'Sign out' })).toBeInTheDocument()
  })

  it('[SH8] [SH6] a theme choice applies at once and leaves the menu open', async () => {
    const { user, onThemeChange } = renderMenu()
    await user.click(badge())
    await user.click(screen.getByRole('menuitemradio', { name: 'Dark' }))
    expect(onThemeChange).toHaveBeenCalledWith('dark')
    expect(screen.getByRole('menu')).toBeInTheDocument()
  })

  it('[SH8] the arrow keys move, Enter chooses, and Esc closes and returns the focus', async () => {
    const { user, onThemeChange } = renderMenu()
    badge().focus()
    await user.keyboard('{Enter}')
    expect(screen.getByRole('menu')).toBeInTheDocument()
    // Opened from the keyboard, the first choice has the focus.
    await waitFor(() => expect(screen.getByRole('menuitemradio', { name: 'Light' })).toHaveFocus())
    await user.keyboard('{ArrowDown}')
    expect(screen.getByRole('menuitemradio', { name: 'Dark' })).toHaveFocus()
    await user.keyboard('{Enter}')
    expect(onThemeChange).toHaveBeenCalledWith('dark')
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('menu')).toBeNull()
    expect(badge()).toHaveFocus()
  })

  it('[AU4] Sign out signs out', async () => {
    const { user, onSignOut } = renderMenu()
    await user.click(badge())
    await user.click(screen.getByRole('menuitem', { name: 'Sign out' }))
    expect(onSignOut).toHaveBeenCalledOnce()
  })
})
