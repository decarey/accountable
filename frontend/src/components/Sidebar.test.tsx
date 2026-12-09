import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import { Sidebar } from './Sidebar'

function renderSidebar(darkMode: boolean, onToggleTheme = vi.fn()) {
  render(
    <MemoryRouter>
      <Sidebar darkMode={darkMode} onToggleTheme={onToggleTheme} />
    </MemoryRouter>,
  )
  return onToggleTheme
}

describe('Sidebar', () => {
  it('[SH5] has a Dark mode button under Search, showing its shortcut', () => {
    renderSidebar(false)
    const buttons = screen.getAllByRole('button')
    const names = buttons.map((b) => b.textContent)
    expect(names).toEqual(['Quick addQ', 'Search/', 'Dark modeD'])
  })

  it('[SH5] tells a screen reader whether dark mode is on', () => {
    renderSidebar(false)
    expect(screen.getByRole('button', { name: /dark mode/i })).toHaveAttribute(
      'aria-pressed',
      'false',
    )
  })

  it('[SH5] shows as pressed in dark mode', () => {
    renderSidebar(true)
    expect(screen.getByRole('button', { name: /dark mode/i, pressed: true })).toBeInTheDocument()
  })

  it('[SH5] asks for the other mode when clicked', async () => {
    const onToggleTheme = renderSidebar(false)
    await userEvent.click(screen.getByRole('button', { name: /dark mode/i }))
    expect(onToggleTheme).toHaveBeenCalledOnce()
  })
})
