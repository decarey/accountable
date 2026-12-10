import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { App } from './App'
import { SignedInProvider } from './features/auth'
import { renderWithProviders, stubApi, whoAdded } from './test/render'

const SAM = { id: 2, name: 'Sam Patel', email: 'sam@example.com', initials: 'SP' }

function renderAt(path: string, signOut = vi.fn()) {
  return renderWithProviders(
    <SignedInProvider value={{ me: SAM, signOut }}>
      <App />
    </SignedInProvider>,
    path,
  )
}

beforeEach(() => {
  // The organizations screens ask the API; an empty page is enough for these tests.
  stubApi((request) => {
    const record = /^\/api\/(organizations|contacts|deals)\/4$/.exec(request.url.pathname)
    if (record)
      return {
        id: 4,
        name: `Record ${record[1]}`,
        status: 'lead',
        contact_count: 0,
        open_deal_count: 0,
        created_at: '2026-12-01T10:00:00Z',
        updated_at: '2026-12-01T10:00:00Z',
        ...whoAdded(),
      }
    return { items: [], total: 0, page: 1, page_size: 25 }
  })
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('app shell', () => {
  it('[SH1] lists the five sections in order, with Quick add at the bottom', () => {
    renderAt('/')
    const links = screen.getAllByRole('link').map((link) => link.textContent)
    expect(links).toEqual(['Dashboard', 'Pipeline', 'Deals', 'Contacts', 'Organizations'])
    expect(screen.getByRole('button', { name: /quick add/i })).toHaveTextContent('Q')
    expect(screen.queryByRole('button', { name: /search/i })).toBeNull()
  })

  it('[SH7] [SH8] the user menu is on the right of the top bar, and its Sign out signs out', async () => {
    const signOut = vi.fn()
    renderAt('/', signOut)
    const bar = screen.getByTestId('top-bar')
    const menu = screen.getByRole('button', { name: 'Account menu, signed in as Sam Patel, SP' })
    expect(bar.lastElementChild).toContainElement(menu)
    const user = userEvent.setup()
    await user.click(menu)
    await user.click(screen.getByRole('menuitem', { name: 'Sign out' }))
    expect(signOut).toHaveBeenCalledOnce()
  })

  it('[SH6] [SH8] the sidebar has no Dark mode button: the theme is in the user menu', () => {
    renderAt('/')
    expect(screen.queryByRole('button', { name: /dark mode/i })).toBeNull()
  })

  it('[SH7] [GS1] the search box sits in the top bar, above the page', () => {
    renderAt('/deals')
    const bar = screen.getByTestId('top-bar')
    expect(bar).toContainElement(screen.getByRole('combobox', { name: 'Search' }))
    expect(bar.compareDocumentPosition(screen.getByRole('heading', { level: 1 }))).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    )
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
    ['/contacts', 'Contacts'],
    ['/organizations', 'Organizations'],
  ])('[SH4] %s shows the %s page', (path, title) => {
    renderAt(path)
    expect(screen.getByRole('heading', { level: 1, name: title })).toBeInTheDocument()
  })

  it.each([
    ['/organizations/4', 'Record organizations'],
    ['/contacts/4', 'Record contacts'],
    ['/deals/4', 'Record deals'],
  ])('[SH4] %s opens the record page', async (path, name) => {
    renderAt(path)
    expect(await screen.findByRole('heading', { level: 1, name })).toBeInTheDocument()
  })

  it('[SH4] an unknown route shows a friendly page with a link home', () => {
    renderAt('/nowhere')
    expect(screen.getByText("We can't find that page.")).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Go to the dashboard' })).toHaveAttribute('href', '/')
  })
})
