import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { renderWithProviders, stubApi } from '../../test/render'
import { QuickAddDialog } from './QuickAddDialog'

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
const ORG = { id: 1, name: 'Nimbus Cloud' }

beforeEach(() => {
  Element.prototype.scrollIntoView = () => undefined
  Element.prototype.hasPointerCapture = () => false
  Element.prototype.setPointerCapture = () => undefined
  Element.prototype.releasePointerCapture = () => undefined
  window.localStorage.clear()
  window.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
})
afterEach(() => vi.unstubAllGlobals())

function serve() {
  return stubApi((request) => {
    if (request.url.pathname === '/api/search') {
      return { organizations: [ORG], contacts: [CONTACT], deals: [DEAL] }
    }
    if (request.url.pathname === '/api/activities' && request.method === 'POST') {
      return { id: 9, ...(request.body as object) }
    }
    return {}
  })
}

function render(onOpenChange = vi.fn()) {
  renderWithProviders(<QuickAddDialog open onOpenChange={onOpenChange} />)
  return onOpenChange
}

describe('Quick add', () => {
  it('[Q1] first asks for a contact or a deal, recent ones first, and never an organization', async () => {
    serve()
    render()
    expect(await screen.findByRole('dialog', { name: 'Quick add' })).toBeInTheDocument()
    expect(await screen.findByRole('group', { name: 'Recent contacts' })).toHaveTextContent(
      'Nina Nimbus',
    )
    expect(screen.getByRole('group', { name: 'Recent deals' })).toHaveTextContent(
      'Proposal · $20,000 · Nimbus Cloud',
    )
    expect(screen.queryByRole('group', { name: /organizations/i })).toBeNull()
    expect(screen.getByRole('combobox', { name: 'Contact or deal' })).toHaveFocus()
  })

  it('[Q1] after the pick it shows the inline form fields, with focus in the text box', async () => {
    serve()
    const user = userEvent.setup()
    render()
    await user.click(await screen.findByRole('option', { name: /Nina Nimbus/ }))
    const dialog = screen.getByRole('dialog', { name: 'Quick add' })
    expect(dialog).toHaveTextContent('Contact: Nina Nimbus')
    expect(within(dialog).getByRole('radio', { name: 'Note' })).toBeInTheDocument()
    expect(within(dialog).getByRole('radio', { name: 'Call' })).toBeInTheDocument()
    expect(within(dialog).getByRole('radio', { name: 'Email' })).toBeInTheDocument()
    expect(within(dialog).getByRole('textbox', { name: 'Description' })).toHaveFocus()
    expect(within(dialog).getByRole('button', { name: 'Tomorrow' })).toBeInTheDocument()
  })

  it('[Q1] [KB4] a held or repeated Ctrl+Enter logs the entry once, not once per key press', async () => {
    let release: () => void = () => undefined
    const gate = new Promise<void>((resolve) => (release = resolve))
    const calls = stubApi(async (request) => {
      if (request.url.pathname === '/api/search') {
        return { organizations: [ORG], contacts: [CONTACT], deals: [DEAL] }
      }
      if (request.url.pathname === '/api/activities' && request.method === 'POST') {
        await gate // the save is still out while the keys repeat
        return { id: 9, ...(request.body as object) }
      }
      return {}
    })
    const user = userEvent.setup()
    render()
    await user.click(await screen.findByRole('option', { name: /Nina Nimbus/ }))
    await user.type(screen.getByRole('textbox', { name: 'Description' }), 'Agreed the budget')
    await user.keyboard('{Control>}{Enter}{Enter}{Enter}{/Control}')
    await user.click(screen.getByRole('button', { name: /Log|Logging/ }))
    release()
    await waitFor(() => expect(calls.filter((c) => c.method === 'POST')).toHaveLength(1))
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(calls.filter((c) => c.method === 'POST')).toHaveLength(1)
  })

  it('[Q1] Log saves against the contact with its follow-up, and the toast offers the record', async () => {
    const calls = serve()
    const user = userEvent.setup()
    const onOpenChange = render()
    await user.click(await screen.findByRole('option', { name: /Nina Nimbus/ }))
    await user.click(screen.getByRole('radio', { name: 'Call' }))
    await user.type(screen.getByRole('textbox', { name: 'Description' }), 'Agreed the budget')
    await user.click(screen.getByRole('button', { name: 'Tomorrow' }))
    await user.click(screen.getByRole('button', { name: 'Log' }))

    const post = await waitFor(() => {
      const found = calls.find((c) => c.method === 'POST')
      expect(found).toBeDefined()
      return found!
    })
    expect(post.url.pathname).toBe('/api/activities')
    expect(post.body).toMatchObject({
      type: 'call',
      description: 'Agreed the budget',
      contact_id: 2,
    })
    expect((post.body as { follow_up_date: string }).follow_up_date).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    expect(post.body).not.toHaveProperty('deal_id')
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false))
    expect(await screen.findByText('Logged on Nina Nimbus.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Open contact' }))
    expect(screen.getByTestId('location')).toHaveTextContent('/contacts/2')
  })

  it('[Q1] a deal is logged with deal_id, and the toast opens the deal', async () => {
    const calls = serve()
    const user = userEvent.setup()
    render()
    await user.click(await screen.findByRole('option', { name: /Nimbus rollout/ }))
    await user.type(screen.getByRole('textbox', { name: 'Description' }), 'Sent the proposal')
    await user.keyboard('{Control>}{Enter}{/Control}')
    await waitFor(() => expect(calls.some((c) => c.method === 'POST')).toBe(true))
    expect(calls.find((c) => c.method === 'POST')?.body).toMatchObject({
      deal_id: 3,
      description: 'Sent the proposal',
    })
    await user.click(await screen.findByRole('button', { name: 'Open deal' }))
    expect(screen.getByTestId('location')).toHaveTextContent('/deals/3')
  })

  it('[Q1] an empty description is refused with a message, and nothing is sent', async () => {
    const calls = serve()
    const user = userEvent.setup()
    render()
    await user.click(await screen.findByRole('option', { name: /Nina Nimbus/ }))
    await user.click(screen.getByRole('button', { name: 'Log' }))
    expect(await screen.findByText('Add a description.')).toBeInTheDocument()
    expect(calls.some((c) => c.method === 'POST')).toBe(false)
  })

  it('[Q1] Change goes back to the pick', async () => {
    serve()
    const user = userEvent.setup()
    render()
    await user.click(await screen.findByRole('option', { name: /Nina Nimbus/ }))
    await user.click(screen.getByRole('button', { name: 'Change' }))
    expect(screen.getByRole('combobox', { name: 'Contact or deal' })).toBeInTheDocument()
    expect(screen.queryByRole('textbox', { name: 'Description' })).toBeNull()
  })

  it('[Q1] Esc closes it', async () => {
    serve()
    const user = userEvent.setup()
    const onOpenChange = render()
    await screen.findByRole('dialog', { name: 'Quick add' })
    await user.keyboard('{Escape}')
    expect(onOpenChange).toHaveBeenCalledWith(false)
  })

  it('[Q1] nothing is on screen while it is closed', () => {
    serve()
    renderWithProviders(<QuickAddDialog open={false} onOpenChange={() => undefined} />)
    expect(screen.queryByRole('dialog')).toBeNull()
  })
})
