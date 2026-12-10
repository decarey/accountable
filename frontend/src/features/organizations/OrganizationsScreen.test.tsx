import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { jsonResponse, renderWithProviders, stubApi, whoAdded } from '../../test/render'
import type { Organization } from './api'
import { OrganizationsScreen } from './OrganizationsScreen'

function org(id: number, name: string, extra: Partial<Organization> = {}): Organization {
  return {
    id,
    name,
    website: null,
    industry: null,
    notes: null,
    contact_count: 0,
    open_deal_count: 0,
    created_at: '2026-12-01T10:00:00Z',
    updated_at: '2026-12-01T10:00:00Z',
    ...whoAdded(),
    ...extra,
  }
}

const ACME = org(1, 'Acme Ltd', {
  industry: 'Retail',
  website: 'https://acme.example',
  contact_count: 4,
  open_deal_count: 2,
})
const BRIGHT = org(2, 'Brightwave', { industry: 'Software' })

function page(items: Organization[], total = items.length) {
  return { items, total, page: 1, page_size: 25 }
}

/** The list answers as given; the extra endpoints the dialogs use answer with empty values. */
function serve(list: (request: { url: URL }) => unknown) {
  return stubApi((request) => {
    if (request.url.pathname === '/api/organizations/industries') return []
    if (request.url.pathname.endsWith('/archive-preview')) {
      return { contacts: 0, deals: 0, activities: 0 }
    }
    return list(request)
  })
}

function location() {
  return screen.getByTestId('location').textContent
}

beforeEach(() => {
  vi.stubGlobal('scrollTo', () => undefined)
  Element.prototype.scrollIntoView = () => undefined
})
afterEach(() => {
  vi.unstubAllGlobals()
})

describe('organizations list', () => {
  it('[TC1] shows Name, Industry, Website, Contacts, Open deals and Updated', async () => {
    serve(() => page([ACME, BRIGHT]))
    renderWithProviders(<OrganizationsScreen />, '/organizations')
    await screen.findByRole('link', { name: 'Acme Ltd' })
    const headers = screen.getAllByRole('columnheader')
    expect(headers.map((h) => h.textContent)).toEqual([
      'Name',
      'Industry',
      'Website',
      'Contacts',
      'Open deals',
      'Updated',
      'Actions',
    ])
    const row = screen.getByRole('row', { name: 'Acme Ltd' })
    expect(within(row).getByRole('link', { name: 'Acme Ltd' })).toHaveAttribute(
      'href',
      '/organizations/1',
    )
    expect(within(row).getByText('acme.example')).toBeInTheDocument()
    expect(
      within(row)
        .getAllByRole('cell')
        .map((c) => c.textContent),
    ).toContain('4')
  })

  it('[R8] shows skeletons while loading, not a spinner', () => {
    stubApi(() => new Promise(() => undefined) as never)
    renderWithProviders(<OrganizationsScreen />, '/organizations')
    expect(document.querySelectorAll('.animate-shimmer').length).toBeGreaterThan(3)
    expect(screen.queryByRole('progressbar')).toBeNull()
  })

  it('[R8] shows an error with a retry button, and retry loads the list', async () => {
    let failing = true
    serve(() =>
      failing
        ? jsonResponse(500, { error: { code: 'server', message: 'Boom', fields: {} } })
        : page([ACME]),
    )
    const user = userEvent.setup()
    renderWithProviders(<OrganizationsScreen />, '/organizations')
    expect(await screen.findByRole('alert')).toHaveTextContent("organizations didn't load")
    failing = false
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('link', { name: 'Acme Ltd' })).toBeInTheDocument()
  })

  it('[T7] with no records at all, says so and offers to add the first', async () => {
    serve(() => page([]))
    const user = userEvent.setup()
    renderWithProviders(<OrganizationsScreen />, '/organizations')
    expect(await screen.findByText('No organizations yet.')).toBeInTheDocument()
    expect(screen.getByText('Add the first one.')).toBeInTheDocument()
    const buttons = screen.getAllByRole('button', { name: 'Add organization' })
    await user.click(buttons[buttons.length - 1]!)
    expect(await screen.findByRole('dialog', { name: 'Add organization' })).toBeInTheDocument()
  })

  it('[T7] with a search that matches nothing, offers Clear search', async () => {
    serve((request) => (request.url.searchParams.get('q') ? page([]) : page([ACME])))
    const user = userEvent.setup()
    renderWithProviders(<OrganizationsScreen />, '/organizations?q=xyz')
    expect(await screen.findByText("Nothing matches 'xyz'.")).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Clear search' }))
    expect(await screen.findByRole('link', { name: 'Acme Ltd' })).toBeInTheDocument()
    expect(location()).toBe('/organizations')
    expect(screen.getByRole('searchbox')).toHaveValue('')
  })
})

describe('search, sort and paging in the URL', () => {
  it('[T1] searches 250 ms after the last keystroke and puts it in the URL', async () => {
    const calls = serve(() => page([ACME]))
    const user = userEvent.setup()
    renderWithProviders(<OrganizationsScreen />, '/organizations')
    await screen.findByRole('link', { name: 'Acme Ltd' })
    const before = calls.length
    await user.type(screen.getByRole('searchbox'), 'acm')
    // Typing is fast, so nothing has been asked yet.
    expect(calls.length).toBe(before)
    await waitFor(() => expect(location()).toBe('/organizations?q=acm'))
    await waitFor(() => expect(calls.at(-1)?.url.searchParams.get('q')).toBe('acm'))
    // One request for the whole word, not one per letter.
    expect(calls.length - before).toBe(1)
  })

  it('[T1] a refresh keeps the search: the box is filled from the URL', async () => {
    const calls = serve(() => page([ACME]))
    renderWithProviders(<OrganizationsScreen />, '/organizations?q=acme')
    expect(screen.getByRole('searchbox')).toHaveValue('acme')
    await screen.findByRole('link', { name: 'Acme Ltd' })
    expect(calls[0]?.url.searchParams.get('q')).toBe('acme')
  })

  it('[T2] a click sorts ascending, then descending, then back to the default', async () => {
    const calls = serve(() => page([ACME, BRIGHT]))
    const user = userEvent.setup()
    renderWithProviders(<OrganizationsScreen />, '/organizations')
    await screen.findByRole('link', { name: 'Acme Ltd' })
    const heading = () => screen.getByRole('columnheader', { name: /Industry/ })

    await user.click(within(heading()).getByRole('button'))
    expect(location()).toBe('/organizations?sort=industry&order=asc')
    expect(heading()).toHaveAttribute('aria-sort', 'ascending')

    await user.click(within(heading()).getByRole('button'))
    expect(location()).toBe('/organizations?sort=industry&order=desc')
    expect(heading()).toHaveAttribute('aria-sort', 'descending')

    await user.click(within(heading()).getByRole('button'))
    expect(location()).toBe('/organizations')
    expect(heading()).not.toHaveAttribute('aria-sort')
    expect(screen.getByRole('columnheader', { name: /Name/ })).toHaveAttribute(
      'aria-sort',
      'ascending',
    )
    await waitFor(() => expect(calls.at(-1)?.url.searchParams.get('sort')).toBe('name'))
  })

  it('[T2] the default column flips on its first click, then returns to the default', async () => {
    serve(() => page([ACME, BRIGHT]))
    const user = userEvent.setup()
    renderWithProviders(<OrganizationsScreen />, '/organizations')
    await screen.findByRole('link', { name: 'Acme Ltd' })
    const name = () => screen.getByRole('columnheader', { name: /Name/ })
    await user.click(within(name()).getByRole('button'))
    expect(location()).toBe('/organizations?sort=name&order=desc')
    await user.click(within(name()).getByRole('button'))
    expect(location()).toBe('/organizations')
  })

  it('[T2] shows an arrow on the sorted column only', async () => {
    serve(() => page([ACME]))
    renderWithProviders(<OrganizationsScreen />, '/organizations?sort=contacts&order=desc')
    await screen.findByRole('link', { name: 'Acme Ltd' })
    expect(
      within(screen.getByRole('columnheader', { name: /^Contacts/ }))
        .getByRole('button')
        .querySelector('svg'),
    ).not.toBeNull()
    expect(
      within(screen.getByRole('columnheader', { name: /Industry/ }))
        .getByRole('button')
        .querySelector('svg'),
    ).toBeNull()
  })

  it('[T3] shows the range and moves between pages', async () => {
    const rows = Array.from({ length: 25 }, (_, n) => org(n + 1, `Org ${n + 1}`))
    const calls = serve(() => page(rows, 3412))
    const user = userEvent.setup()
    renderWithProviders(<OrganizationsScreen />, '/organizations')
    expect(await screen.findByText('1 to 25 of 3,412')).toBeInTheDocument()
    expect(screen.getByText('Page 1 of 137')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'First page' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Previous page' })).toBeDisabled()

    await user.click(screen.getByRole('button', { name: 'Next page' }))
    expect(location()).toBe('/organizations?page=2')
    expect(await screen.findByText('26 to 50 of 3,412')).toBeInTheDocument()
    expect(calls.at(-1)?.url.searchParams.get('page')).toBe('2')
    expect(calls.at(-1)?.url.searchParams.get('page_size')).toBe('25')

    await user.click(screen.getByRole('button', { name: 'Last page' }))
    expect(location()).toBe('/organizations?page=137')
    await user.click(screen.getByRole('button', { name: 'First page' }))
    expect(location()).toBe('/organizations')
  })

  it('[T3] the last page shows its own shorter range', async () => {
    serve(() => page([org(1, 'Only one')], 26))
    renderWithProviders(<OrganizationsScreen />, '/organizations?page=2')
    expect(await screen.findByText('26 to 26 of 26')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Next page' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Last page' })).toBeDisabled()
  })

  it('[T3] a new search goes back to the first page', async () => {
    serve(() => page([ACME], 80))
    const user = userEvent.setup()
    renderWithProviders(<OrganizationsScreen />, '/organizations?page=3')
    await screen.findByRole('link', { name: 'Acme Ltd' })
    await user.type(screen.getByRole('searchbox'), 'a')
    await waitFor(() => expect(location()).toBe('/organizations?q=a'))
  })
})

describe('rows', () => {
  it('[T4] clicking a row opens it, but the Edit and Delete buttons do not', async () => {
    serve(() => page([ACME]))
    const user = userEvent.setup()
    renderWithProviders(<OrganizationsScreen />, '/organizations')
    const row = await screen.findByRole('row', { name: 'Acme Ltd' })

    await user.click(within(row).getByRole('button', { name: 'Edit organization Acme Ltd' }))
    expect(await screen.findByRole('dialog', { name: 'Edit organization' })).toBeInTheDocument()
    expect(location()).toBe('/organizations')
    await user.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())

    await user.click(within(row).getByRole('button', { name: 'Delete organization Acme Ltd' }))
    expect(await screen.findByRole('dialog', { name: 'Archive Acme Ltd?' })).toBeInTheDocument()
    expect(location()).toBe('/organizations')
    await user.click(screen.getByRole('button', { name: 'Cancel' }))

    await user.click(within(row).getByText('Retail'))
    expect(location()).toBe('/organizations/1')
  })

  it('[T8] arrow keys move between rows and Enter opens the focused one', async () => {
    serve(() => page([ACME, BRIGHT]))
    const user = userEvent.setup()
    renderWithProviders(<OrganizationsScreen />, '/organizations')
    const first = await screen.findByRole('row', { name: 'Acme Ltd' })
    const second = screen.getByRole('row', { name: 'Brightwave' })
    first.focus()
    await user.keyboard('{ArrowDown}')
    expect(second).toHaveFocus()
    await user.keyboard('{ArrowUp}')
    expect(first).toHaveFocus()
    await user.keyboard('{ArrowDown}{Enter}')
    expect(location()).toBe('/organizations/2')
  })

  it('[T8] keeps the header in place while the rows scroll', async () => {
    serve(() => page([ACME]))
    renderWithProviders(<OrganizationsScreen />, '/organizations')
    const header = (await screen.findAllByRole('columnheader'))[0]!
    expect(header.className).toContain('sticky')
    expect(header.className).toContain('top-0')
    // The table sits in its own scrolling box, so the sticky header has something to stick to.
    expect(header.closest('div')?.className).toContain('overflow-auto')
  })
})
