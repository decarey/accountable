import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { TopBar } from './TopBar'

describe('TopBar', () => {
  it('[SH7] holds search on the left and the menu on the right, on the page colour with no border', () => {
    render(
      <TopBar search={<input aria-label="Search" />} menu={<button type="button">Menu</button>} />,
    )
    const bar = screen.getByTestId('top-bar')
    const [left, right] = Array.from(bar.children)
    expect(left).toContainElement(screen.getByRole('textbox', { name: 'Search' }))
    expect(right).toContainElement(screen.getByRole('button', { name: 'Menu' }))
    expect(bar.className).toContain('bg-page')
    expect(bar.className).toContain('sticky')
    expect(bar.className).not.toMatch(/\bborder\b|shadow/)
  })

  it('[SH7] has no empty menu slot before the menu is given', () => {
    render(<TopBar search={<input aria-label="Search" />} />)
    expect(screen.getByTestId('top-bar').children).toHaveLength(1)
  })
})
