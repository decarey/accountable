import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { jsonResponse, renderWithProviders, stubApi, whoAdded } from '../../test/render'
import type { Contact } from './api'
import { ContactFormDialog } from './ContactFormDialog'
import { ContactPage } from './ContactPage'
import { ContactsScreen } from './ContactsScreen'
import { ContactsPanel } from './ContactsPanel'

function contact(id: number, name: string, extra: Partial<Contact> = {}): Contact {
  return {
    id,
    name,
    email: null,
    phone: null,
    job_title: null,
    status: 'lead',
    organization_id: null,
    organization: null,
    deal_count: 0,
    created_at: '2026-12-01T10:00:00Z',
    updated_at: '2026-12-01T10:00:00Z',
    ...whoAdded(),
    ...extra,
  }
}

const JO = contact(1, 'Jo Bloggs', {
  email: 'jo@acme.example',
  phone: '+1 555 0100',
  job_title: 'Buyer',
  status: 'qualified',
  organization_id: 5,
  organization: { id: 5, name: 'Acme Ltd' },
})
const SAM = contact(2, 'Sam Smith', { status: 'customer' })
const LEE = contact(3, 'Lee Lead')

const ORGS = {
  items: [
    { id: 5, name: 'Acme Ltd', industry: 'Retail' },
    { id: 6, name: 'Brightwave', industry: null },
  ],
  total: 2,
  page: 1,
  page_size: 20,
}

type Req = { url: URL; method: string; body: unknown }

function serve(handler: (request: Req) => unknown) {
  return stubApi((request) => {
    if (request.url.pathname === '/api/organizations') return ORGS
    if (request.url.pathname.endsWith('/activities') && request.method === 'GET') return []
    return handler(request)
  })
}

function page(items: Contact[], total = items.length) {
  return { items, total, page: 1, page_size: 25 }
}
const location = () => screen.getByTestId('location').textContent

beforeEach(() => {
  Element.prototype.scrollIntoView = () => undefined
})
afterEach(() => {
  vi.unstubAllGlobals()
})

describe('contacts list', () => {
  it('[TC2] shows Name, Organization, Job title, Email, Phone, Status and Updated', async () => {
    serve(() => page([JO, SAM]))
    renderWithProviders(<ContactsScreen />, '/contacts')
    await screen.findByRole('link', { name: 'Jo Bloggs' })
    expect(screen.getAllByRole('columnheader').map((h) => h.textContent)).toEqual([
      'Name',
      'Organization',
      'Job title',
      'Email',
      'Phone',
      'Status',
      'Updated',
      'Actions',
    ])
    const row = screen.getByRole('row', { name: 'Jo Bloggs' })
    expect(within(row).getByRole('link', { name: 'Acme Ltd' })).toHaveAttribute(
      'href',
      '/organizations/5',
    )
    expect(within(row).getByText('Buyer')).toBeInTheDocument()
    expect(within(row).getByText('jo@acme.example')).toBeInTheDocument()
    expect(within(row).getByText('+1 555 0100')).toBeInTheDocument()
  })

  it('[T10] colours the status chips: Lead Cerulean, Qualified Marigold, Customer Sea Green', async () => {
    serve(() => page([JO, SAM, LEE]))
    renderWithProviders(<ContactsScreen />, '/contacts')
    await screen.findByRole('link', { name: 'Jo Bloggs' })
    const chip = (name: string, text: string) =>
      within(screen.getByRole('row', { name })).getByText(text)
    expect(chip('Lee Lead', 'Lead').className).toContain('bg-cerulean-deep')
    expect(chip('Jo Bloggs', 'Qualified').className).toContain('bg-marigold')
    expect(chip('Sam Smith', 'Customer').className).toContain('bg-sea-green')
  })

  it('[TC2] has a status filter: All, Lead, Qualified, Customer, kept in the URL', async () => {
    const calls = serve(() => page([JO]))
    const user = userEvent.setup()
    renderWithProviders(<ContactsScreen />, '/contacts')
    await screen.findByRole('link', { name: 'Jo Bloggs' })
    const group = screen.getByRole('radiogroup', { name: 'Status' })
    expect(
      within(group)
        .getAllByRole('radio')
        .map((r) => r.textContent),
    ).toEqual(['All', 'Lead', 'Qualified', 'Customer'])
    expect(within(group).getByRole('radio', { name: 'All' })).toHaveAttribute(
      'aria-checked',
      'true',
    )

    await user.click(within(group).getByRole('radio', { name: 'Qualified' }))
    expect(location()).toBe('/contacts?status=qualified')
    await waitFor(() =>
      expect(
        calls
          .filter((c) => c.url.pathname === '/api/contacts')
          .at(-1)
          ?.url.searchParams.get('status'),
      ).toBe('qualified'),
    )
    await user.click(within(group).getByRole('radio', { name: 'All' }))
    expect(location()).toBe('/contacts')
  })

  it('[TC2] a filter in the URL is applied on load and shown as chosen', async () => {
    const calls = serve(() => page([SAM]))
    renderWithProviders(<ContactsScreen />, '/contacts?status=customer')
    await screen.findByRole('link', { name: 'Sam Smith' })
    expect(screen.getByRole('radio', { name: 'Customer' })).toHaveAttribute('aria-checked', 'true')
    expect(
      calls.find((c) => c.url.pathname === '/api/contacts')?.url.searchParams.get('status'),
    ).toBe('customer')
  })

  it('[T7] with no contacts, offers to add the first; with a filter and no match, says so', async () => {
    serve(() => page([]))
    const user = userEvent.setup()
    const first = renderWithProviders(<ContactsScreen />, '/contacts')
    expect(await screen.findByText('No contacts yet.')).toBeInTheDocument()
    expect(screen.getByText('Add the first one.')).toBeInTheDocument()
    first.unmount()

    renderWithProviders(<ContactsScreen />, '/contacts?status=lead')
    expect(await screen.findByText('No contacts match.')).toBeInTheDocument()
    expect(screen.queryByText('Add the first one.')).toBeNull()
    await user.click(screen.getByRole('radio', { name: 'All' }))
    expect(location()).toBe('/contacts')
  })

  it('[T2] sorts by the Organization column through the API', async () => {
    const calls = serve(() => page([JO]))
    const user = userEvent.setup()
    renderWithProviders(<ContactsScreen />, '/contacts')
    await screen.findByRole('link', { name: 'Jo Bloggs' })
    await user.click(
      within(screen.getByRole('columnheader', { name: /Organization/ })).getByRole('button'),
    )
    expect(location()).toBe('/contacts?sort=organization&order=asc')
    await waitFor(() =>
      expect(
        calls
          .filter((c) => c.url.pathname === '/api/contacts')
          .at(-1)
          ?.url.searchParams.get('sort'),
      ).toBe('organization'),
    )
  })
})

describe('contact form', () => {
  function openForm(extra: Partial<React.ComponentProps<typeof ContactFormDialog>> = {}) {
    const onOpenChange = vi.fn()
    const onSaved = vi.fn()
    renderWithProviders(
      <ContactFormDialog open onOpenChange={onOpenChange} onSaved={onSaved} {...extra} />,
    )
    return { onOpenChange, onSaved }
  }

  it('[F-CON6] status defaults to Lead and offers the three', async () => {
    serve(() => JO)
    openForm()
    const status = await screen.findByLabelText(/^Status/)
    expect(status).toHaveValue('lead')
    expect(
      within(status)
        .getAllByRole('option')
        .map((o) => o.textContent),
    ).toEqual(['Lead', 'Qualified', 'Customer'])
  })

  it('[F-CON1] [F-GEN1] the name is required, and a failed submit focuses it', async () => {
    const calls = serve(() => JO)
    const user = userEvent.setup()
    openForm()
    await user.click(await screen.findByRole('button', { name: 'Add contact' }))
    expect(await screen.findByText('Add a name for this contact.')).toBeInTheDocument()
    await waitFor(() => expect(screen.getByLabelText(/^Name/)).toHaveFocus())
    expect(calls.filter((c) => c.method === 'POST')).toHaveLength(0)
  })

  it('[F-CON2] an email must look like an email, and empty is fine', async () => {
    serve(() => JO)
    const user = userEvent.setup()
    openForm()
    const email = await screen.findByLabelText(/^Email/)
    await user.type(email, 'jo')
    await user.tab()
    expect(await screen.findByText('Enter an email like name@example.com.')).toBeInTheDocument()
    await user.clear(email)
    await user.tab()
    await waitFor(() =>
      expect(screen.queryByText('Enter an email like name@example.com.')).toBeNull(),
    )
  })

  it('[F-CON3] a phone takes digits, spaces and + - ( ) only', async () => {
    serve(() => JO)
    const user = userEvent.setup()
    openForm()
    const phone = await screen.findByLabelText(/^Phone/)
    await user.type(phone, '555-CALL')
    await user.tab()
    expect(await screen.findByText('Use digits, spaces and + - ( ) only.')).toBeInTheDocument()
    await user.clear(phone)
    await user.type(phone, '+1 (555) 010-2030')
    await user.tab()
    await waitFor(() => expect(screen.queryByText(/digits, spaces/)).toBeNull())
  })

  it('[F-CON5] the organization select searches the server and sends the chosen id', async () => {
    const calls = serve(() => JO)
    const user = userEvent.setup()
    const { onSaved } = openForm()
    await user.type(await screen.findByLabelText(/^Name/), 'Jo Bloggs')
    await user.click(screen.getByRole('combobox', { name: /Organization/ }))
    expect(await screen.findByRole('option', { name: /Acme Ltd/ })).toBeInTheDocument()
    await user.type(screen.getByRole('combobox', { name: /Organization/ }), 'bright')
    await waitFor(() =>
      expect(
        calls
          .filter((c) => c.url.pathname === '/api/organizations')
          .at(-1)
          ?.url.searchParams.get('q'),
      ).toBe('bright'),
    )
    await user.click(await screen.findByRole('option', { name: /Brightwave/ }))
    expect(screen.getByRole('combobox', { name: /Organization/ })).toHaveValue('Brightwave')
    await user.click(screen.getByRole('button', { name: 'Add contact' }))
    await waitFor(() => expect(onSaved).toHaveBeenCalled())
    expect(calls.find((c) => c.method === 'POST')?.body).toMatchObject({
      name: 'Jo Bloggs',
      status: 'lead',
      organization_id: 6,
      email: null,
    })
  })

  it('[F-CON5] the organization can be chosen with the keyboard, and cleared', async () => {
    serve(() => JO)
    const user = userEvent.setup()
    openForm()
    const select = await screen.findByRole('combobox', { name: /Organization/ })
    await user.click(select)
    await screen.findByRole('option', { name: /Acme Ltd/ })
    await user.keyboard('{ArrowDown}{Enter}')
    expect(select).toHaveValue('Brightwave')
    await user.click(screen.getByRole('button', { name: 'Clear organization' }))
    expect(select).toHaveValue('')
  })

  it('[O1] Add contact from an organization page starts with that organization chosen', async () => {
    const calls = serve(() => JO)
    const user = userEvent.setup()
    openForm({ presetOrganization: { id: 5, name: 'Acme Ltd' } })
    expect(await screen.findByRole('combobox', { name: /Organization/ })).toHaveValue('Acme Ltd')
    await user.type(screen.getByLabelText(/^Name/), 'New Person{Enter}')
    await waitFor(() => expect(calls.some((c) => c.method === 'POST')).toBe(true))
    expect(calls.find((c) => c.method === 'POST')?.body).toMatchObject({ organization_id: 5 })
  })

  it('[F-GEN2] a duplicate email names the existing contact, links to it, and keeps the form open', async () => {
    serve(() =>
      jsonResponse(409, {
        error: {
          code: 'duplicate',
          message: 'A contact with this email already exists: Jo Bloggs.',
          fields: {},
          existing_id: 1,
        },
      }),
    )
    const user = userEvent.setup()
    const { onOpenChange } = openForm()
    await user.type(await screen.findByLabelText(/^Name/), 'Another Jo')
    await user.type(screen.getByLabelText(/^Email/), 'jo@acme.example{Enter}')
    const link = await screen.findByRole('link', { name: 'Jo Bloggs' })
    expect(link).toHaveAttribute('href', '/contacts/1')
    expect(screen.getByText(/A contact with this email already exists/)).toBeInTheDocument()
    expect(onOpenChange).not.toHaveBeenCalled()
  })

  it('[A5] editing fills in the values, sends a PATCH, and clears fields that were emptied', async () => {
    const calls = serve(() => JO)
    const user = userEvent.setup()
    openForm({ contact: JO })
    expect(await screen.findByRole('dialog', { name: 'Edit contact' })).toBeInTheDocument()
    expect(screen.getByLabelText(/^Name/)).toHaveValue('Jo Bloggs')
    expect(screen.getByLabelText(/^Status/)).toHaveValue('qualified')
    await user.clear(screen.getByLabelText(/^Phone/))
    await user.click(screen.getByRole('button', { name: 'Save changes' }))
    await waitFor(() => expect(calls.some((c) => c.method === 'PATCH')).toBe(true))
    const patch = calls.find((c) => c.method === 'PATCH')
    expect(patch?.url.pathname).toBe('/api/contacts/1')
    expect(patch?.body).toMatchObject({ phone: null, email: 'jo@acme.example', organization_id: 5 })
    expect(await screen.findByText('Saved Jo Bloggs.')).toBeInTheDocument()
  })
})

describe('contact page links', () => {
  it('[C1] builds the mail link safely, so a stored address cannot add mail parameters', async () => {
    serve(() => ({ ...JO, email: 'jo+tag@acme.example?cc=x', phone: null }))
    renderWithProviders(<ContactPage renderPanels={() => null} />, '/contacts/1')
    const link = await screen.findByRole('link', { name: 'jo+tag@acme.example?cc=x' })
    const href = link.getAttribute('href') ?? ''
    expect(href).toBe('mailto:jo%2Btag@acme.example%3Fcc%3Dx')
    expect(href.slice('mailto:'.length)).not.toMatch(/[?&#]/)
  })
})

describe('contact page', () => {
  it('[C1] [AU8] shows name, status chip, job title, email and phone as links, the organization link, who added it, and the panels', async () => {
    serve(() => JO)
    const renderPanels = vi.fn(() => <h2>Deals panel from the route table</h2>)
    renderWithProviders(<ContactPage renderPanels={renderPanels} />, '/contacts/1')
    expect(await screen.findByText('Jo Bloggs')).toBeInTheDocument()
    expect(screen.getByText('Qualified').className).toContain('bg-marigold')
    expect(screen.getByText('Buyer')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'jo@acme.example' })).toHaveAttribute(
      'href',
      'mailto:jo@acme.example',
    )
    expect(screen.getByRole('link', { name: '+1 555 0100' })).toHaveAttribute(
      'href',
      'tel:+15550100',
    )
    expect(screen.getByRole('link', { name: 'Acme Ltd' })).toHaveAttribute(
      'href',
      '/organizations/5',
    )
    expect(screen.getByRole('button', { name: 'Edit' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Delete' })).toBeInTheDocument()
    expect(screen.getByText(/Added by/)).toHaveTextContent('Added by Sample data on 1 Dec 2026')
    // The route table supplies the deals panel, given the contact and its organization.
    expect(await screen.findByText('Deals panel from the route table')).toBeInTheDocument()
    expect(renderPanels).toHaveBeenCalledWith({
      id: 1,
      name: 'Jo Bloggs',
      organization: { id: 5, name: 'Acme Ltd' },
    })
    expect(screen.getByRole('heading', { level: 2, name: 'Timeline' })).toBeInTheDocument()
  })
})

describe('organization contact panel', () => {
  it('[O1] lists only that organization’s contacts in a compact table, with Add contact', async () => {
    const calls = serve(() => page([JO]))
    const user = userEvent.setup()
    renderWithProviders(<ContactsPanel organization={{ id: 5, name: 'Acme Ltd' }} />)
    await screen.findByRole('link', { name: 'Jo Bloggs' })
    expect(
      calls
        .find((c) => c.url.pathname === '/api/contacts')
        ?.url.searchParams.get('organization_id'),
    ).toBe('5')
    // No Organization column, no search box, and the URL is not touched.
    expect(screen.queryByRole('columnheader', { name: /Organization/ })).toBeNull()
    expect(screen.queryByRole('searchbox')).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Add contact' }))
    expect(await screen.findByRole('combobox', { name: /Organization/ })).toHaveValue('Acme Ltd')
    expect(location()).toBe('/')
  })

  it('[T7] says there are no contacts yet when the organization has none', async () => {
    serve(() => page([]))
    renderWithProviders(<ContactsPanel organization={{ id: 5, name: 'Acme Ltd' }} />)
    expect(await screen.findByText('No contacts yet.')).toBeInTheDocument()
  })
})
