import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { jsonResponse, renderWithProviders, stubApi } from '../../test/render'
import { SearchBox } from './SearchBox'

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

/** The box, focused, as `/` leaves it. */
async function focusBox() {
  const user = userEvent.setup()
  renderWithProviders(
    <>
      <SearchBox />
      <button type="button">Elsewhere</button>
    </>,
  )
  const box = screen.getByRole('combobox', { name: 'Search' })
  await user.click(box)
  return { user, box }
}

const list = () => document.getElementById('global-search-results')!
const settledList = () => waitFor(() => expect(list()).toHaveAttribute('aria-busy', 'false'))

describe('search box', () => {
  it('[GS1] shows its placeholder and the / hint, which goes once something is typed', async () => {
    serve(() => FOUND)
    const { user, box } = await focusBox()
    expect(box).toHaveAttribute('id', 'global-search')
    expect(box).toHaveAttribute('placeholder', 'Search organizations, contacts and deals')
    expect(screen.getByText('/', { selector: 'kbd' })).toBeInTheDocument()
    await user.type(box, 'n')
    expect(screen.queryByText('/', { selector: 'kbd' })).toBeNull()
  })

  it('[GS3] empty and focused, it lists the recently changed records of each type', async () => {
    serve(() => FOUND)
    await focusBox()
    const recent = await screen.findByRole('group', { name: 'Recent organizations' })
    expect(recent).toHaveTextContent('Nimbus Cloud')
    expect(screen.getByRole('group', { name: 'Recent contacts' })).toBeInTheDocument()
    expect(screen.getByRole('group', { name: 'Recent deals' })).toBeInTheDocument()
  })

  it('[GS2] results drop down in three groups, each row with its key detail', async () => {
    serve(() => FOUND)
    const { user, box } = await focusBox()
    await user.type(box, 'nimbus')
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
    const { box } = await focusBox()
    await screen.findByRole('group', { name: 'Recent organizations' })
    const before = calls.length
    await userEvent.setup({ delay: 5 }).type(box, 'nimbus')
    await waitFor(() => expect(calls.at(-1)?.url.searchParams.get('q')).toBe('nimbus'))
    const asked = calls.slice(before).map((c) => c.url.searchParams.get('q'))
    expect(asked).not.toContain('n')
    expect(asked).not.toContain('nim')
  })

  it("[GS3] says 'Nothing found for' what was typed", async () => {
    serve((q) => (q === '' ? FOUND : NONE))
    const { user, box } = await focusBox()
    await user.type(box, 'xyz')
    expect(await screen.findByText("Nothing found for 'xyz'.")).toBeInTheDocument()
    expect(screen.queryByRole('option')).toBeNull()
  })

  it('[GS3] a search that fails says so, and Try again asks again', async () => {
    let fail = true
    const calls = stubApi(() =>
      fail
        ? jsonResponse(500, {
            error: { code: 'server', message: 'Something went wrong on our side.', fields: {} },
          })
        : FOUND,
    )
    const { user } = await focusBox()
    expect(await screen.findByText("Search isn't working right now.")).toBeInTheDocument()
    fail = false
    const before = calls.length
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('group', { name: 'Recent organizations' })).toBeInTheDocument()
    expect(calls.length).toBeGreaterThan(before)
  })

  it('[GS2] [KB3] the arrow keys and Enter open a record from the box, which then clears and closes', async () => {
    serve(() => FOUND)
    const { user, box } = await focusBox()
    await user.type(box, 'nimbus')
    await settledList()
    expect(screen.getByRole('option', { selected: true })).toHaveTextContent('Nimbus Cloud')
    await waitFor(() =>
      expect(box.getAttribute('aria-activedescendant')).toBe(
        screen.getByRole('option', { selected: true }).id,
      ),
    )
    await user.keyboard('{ArrowDown}{ArrowDown}{Enter}')
    expect(screen.getByTestId('location')).toHaveTextContent('/deals/3')
    expect(box).toHaveValue('')
    expect(box).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByRole('listbox')).toBeNull()
  })

  it('[GS2] an old answer cannot be opened while a new one is on its way', async () => {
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
    const { user, box } = await focusBox()
    await screen.findByRole('group', { name: 'Recent organizations' })
    await user.type(box, 'nim')
    await waitFor(() => expect(list()).toHaveAttribute('aria-busy', 'true'))
    expect(list()).toHaveAttribute('data-stale', 'true')
    await user.keyboard('{Enter}')
    expect(screen.getByTestId('location')).not.toHaveTextContent('/organizations')
    await waitFor(() => expect(asked).toBe(true)) // the pause has passed and the request is out
    await act(async () => release(FOUND))
    await settledList()
    await user.keyboard('{Enter}')
    expect(screen.getByTestId('location')).toHaveTextContent('/organizations/1')
  })

  it('[GS2] a click on a row opens it', async () => {
    serve(() => FOUND)
    const { user } = await focusBox()
    const contacts = await screen.findByRole('group', { name: 'Recent contacts' })
    await user.click(within(contacts).getByRole('option'))
    expect(screen.getByTestId('location')).toHaveTextContent('/contacts/2')
  })

  it('[GS2] [KB3] Esc closes the results, and a second Esc leaves the box', async () => {
    serve(() => FOUND)
    const { user, box } = await focusBox()
    await screen.findByRole('group', { name: 'Recent organizations' })
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('listbox')).toBeNull()
    expect(box).toHaveFocus()
    await user.keyboard('{Escape}')
    expect(box).not.toHaveFocus()
  })

  it('[GS2] a click outside closes the results', async () => {
    serve(() => FOUND)
    const { user } = await focusBox()
    await screen.findByRole('group', { name: 'Recent organizations' })
    await user.click(screen.getByRole('button', { name: 'Elsewhere' }))
    expect(screen.queryByRole('listbox')).toBeNull()
  })

  it('[GS2] is a combobox that tells a screen reader how many results there are', async () => {
    serve(() => FOUND)
    const { user, box } = await focusBox()
    expect(box).toHaveAttribute('aria-expanded', 'true')
    expect(box).toHaveAttribute(
      'aria-controls',
      screen.getByRole('listbox', { name: 'Search results' }).id,
    )
    await user.type(box, 'nimbus')
    await settledList()
    expect(screen.getByText('3 results')).toHaveAttribute('role', 'status')
  })
})
