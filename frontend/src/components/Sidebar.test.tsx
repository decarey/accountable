import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from '../test/render'
import { Sidebar } from './Sidebar'

describe('Sidebar', () => {
  it('[SH1] has only Quick add at the bottom, showing its shortcut', () => {
    renderWithProviders(<Sidebar />)
    expect(screen.getAllByRole('button').map((b) => b.textContent)).toEqual(['Quick addQ'])
  })

  it('[SH1] Quick add asks the shell to open it', async () => {
    const onQuickAdd = vi.fn()
    renderWithProviders(<Sidebar onQuickAdd={onQuickAdd} />)
    await userEvent.click(screen.getByRole('button', { name: /quick add/i }))
    expect(onQuickAdd).toHaveBeenCalledOnce()
  })
})
