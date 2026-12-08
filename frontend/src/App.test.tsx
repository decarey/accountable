import { screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { App } from './App'
import { renderWithProviders, stubApi } from './test/render'

function renderAt(path: string) {
  return renderWithProviders(<App />, path)
}

beforeEach(() => {
  // The organizations screens ask the API; an empty page is enough for these tests.
  stubApi(() => ({ items: [], total: 0, page: 1, page_size: 25 }))
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('app shell', () => {
  it('[SH1] lists the five sections in order, with Quick add and Search at the bottom', () => {
    renderAt('/')
    const links = screen.getAllByRole('link').map((link) => link.textContent)
    expect(links).toEqual(['Dashboard', 'Pipeline', 'Deals', 'Contacts', 'Organizations'])
    expect(screen.getByRole('button', { name: /quick add/i })).toHaveTextContent('Q')
    expect(screen.getByRole('button', { name: /search/i })).toHaveTextContent('/')
  })

  it('[SH1] marks the current section', () => {
    renderAt('/deals')
    expect(screen.getByRole('link', { name: 'Deals' })).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('link', { name: 'Dashboard' })).not.toHaveAttribute('aria-current')
  })

  it.each([
    ['/', 'Dashboard'],
    ['/pipeline', 'Pipeline'],
    ['/deals', 'Deals'],
    ['/deals/4', 'Deal'],
    ['/contacts', 'Contacts'],
    ['/contacts/4', 'Contact'],
    ['/organizations', 'Organizations'],
  ])('[SH4] %s shows the %s page', (path, title) => {
    renderAt(path)
    expect(screen.getByRole('heading', { level: 1, name: title })).toBeInTheDocument()
  })

  it('[SH4] an unknown route shows a friendly page with a link home', () => {
    renderAt('/nowhere')
    expect(screen.getByText("We can't find that page.")).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Go to the dashboard' })).toHaveAttribute('href', '/')
  })
})
