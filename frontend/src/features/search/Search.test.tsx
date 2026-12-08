import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { renderWithProviders, stubApi } from '../../test/render'
import { SearchPalette } from './SearchPalette'

const ORG = {
  id: 1,
  name: 'Nimbus Cloud',
  industry: 'Software',
  website: null,
  notes: null,
  contact_count: 2,
  open_deal_count: 1,
}
const CONTACT = {
  id: 2,
  name: 'Nina Nimbus',
  email: 'nina@nimbus.example',
  organization: { id: 1, name: 'Nimbus Cloud' },
}
const DEAL = {
  id: 3,
  name: 'Nimbus rollout',
  stage: 'Proposal',
  value_cents: 2_000_000,
  organization: { id: 1, name: 'Nimbus Cloud' },
}
const FOUND = { organizations: [ORG], contacts: [CONTACT], deals: [DEAL] }
const NONE = { organizations: [], contacts: [], deals: [] }

beforeEach(() => {
  Element.prototype.scrollIntoView = () => undefined
  window.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

function serve(answer: (q: string) => unknown) {
  return stubApi((request) =>
    request.url.pathname === '/api/search' ? answer(request.url.searchParams.get('q') ?? '') : {},
  )
}

function open(onOpenChange = vi.fn()) {
  renderWithProviders(<SearchPalette open onOpenChange={onOpenChange} />)
  return onOpenChange
}

describe('search palette', () => {
  it('[GS1] with nothing typed it lists recent records, by type', async () => {
    serve(() => FOUND)
    open()
    const recent = await screen.findByRole('group', { name: 'Recent organizations' })
    expect(recent).toHaveTextContent('Nimbus Cloud')
    expect(screen.getByRole('group', { name: 'Recent contacts' })).toBeInTheDocument()
    expect(screen.getByRole('group', { name: 'Recent deals' })).toBeInTheDocument()
  })

  it('[GS1] shows each kind with its key detail', async () => {
    serve(() => FOUND)
    const user = userEvent.setup()
    open()
    await user.type(await screen.findByRole('combobox', { name: 'Search' }), 'nimbus')
    const orgs = await screen.findByRole('group', { name: 'Organizations' })
    expect(orgs).toHaveTextContent('Software · 2 contacts')
    expect(screen.getByRole('group', { name: 'Contacts' })).toHaveTextContent(
      'nina@nimbus.example · Nimbus Cloud',
    )
    expect(screen.getByRole('group', { name: 'Deals' })).toHaveTextContent(
      'Proposal · $20,000 · Nimbus Cloud',
    )
  })

  it('[GS1] asks the server once the typing pauses, not on every key', async () => {
    const calls = serve(() => FOUND)
    const user = userEvent.setup({ delay: 5 })
    open()
    await screen.findByRole('group', { name: 'Recent organizations' })
    const before = calls.length
    await user.type(screen.getByRole('combobox', { name: 'Search' }), 'nimbus')
    await waitFor(() => expect(calls.at(-1)?.url.searchParams.get('q')).toBe('nimbus'))
    const asked = calls.slice(before).map((c) => c.url.searchParams.get('q'))
    expect(asked).not.toContain('n')
    expect(asked).not.toContain('nim')
  })

  it("[GS1] says 'Nothing found for' what was typed", async () => {
    serve((q) => (q === '' ? FOUND : NONE))
    const user = userEvent.setup()
    open()
    await user.type(await screen.findByRole('combobox', { name: 'Search' }), 'xyz')
    expect(await screen.findByText("Nothing found for 'xyz'.")).toBeInTheDocument()
    expect(screen.queryByRole('option')).toBeNull()
  })

  it('[GS1] Enter opens the selected record, and the arrow keys move the selection', async () => {
    serve(() => FOUND)
    const user = userEvent.setup()
    const onOpenChange = open()
    const input = await screen.findByRole('combobox', { name: 'Search' })
    await user.type(input, 'nimbus')
    const list = document.querySelector('[cmdk-list]')!
    await waitFor(() => expect(list).toHaveAttribute('aria-busy', 'false'))
    expect(screen.getByRole('option', { selected: true })).toHaveTextContent('Nimbus Cloud')
    await user.keyboard('{ArrowDown}{ArrowDown}{Enter}')
    expect(screen.getByTestId('location')).toHaveTextContent('/deals/3')
    expect(onOpenChange).toHaveBeenCalledWith(false)
  })

  it('[GS1] an old answer cannot be opened while a new one is on its way', async () => {
    let release: (value: unknown) => void = () => undefined
    let asked = false
    stubApi((request) => {
      if (request.url.searchParams.get('q') === 'nim') {
        asked = true
        return new Promise((resolve) => {
          release = resolve
        })
      }
      return FOUND
    })
    const user = userEvent.setup()
    open()
    const input = await screen.findByRole('combobox', { name: 'Search' })
    await screen.findByRole('group', { name: 'Recent organizations' })
    await user.type(input, 'nim')
    await waitFor(() =>
      expect(document.querySelector('[cmdk-list]')).toHaveAttribute('aria-busy', 'true'),
    )
    await user.keyboard('{Enter}')
    expect(screen.getByTestId('location')).not.toHaveTextContent('/organizations')
    await waitFor(() => expect(asked).toBe(true)) // the pause has passed and the request is out
    await act(async () => release(FOUND))
    await waitFor(() =>
      expect(document.querySelector('[cmdk-list]')).toHaveAttribute('aria-busy', 'false'),
    )
    await user.keyboard('{Enter}')
    expect(screen.getByTestId('location')).toHaveTextContent('/organizations/1')
  })

  it('[GS1] a click on a row opens it', async () => {
    serve(() => FOUND)
    const user = userEvent.setup()
    open()
    const contacts = await screen.findByRole('group', { name: 'Recent contacts' })
    await user.click(within(contacts).getByRole('option'))
    expect(screen.getByTestId('location')).toHaveTextContent('/contacts/2')
  })
})
