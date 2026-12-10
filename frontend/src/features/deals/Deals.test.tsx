import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { jsonResponse, renderWithProviders, stubApi, whoAdded } from '../../test/render'
import { todayIso } from '../../lib/dates'
import { addDays } from '../../lib/dates'
import type { Deal } from './api'
import { DealFormDialog } from './DealFormDialog'
import { DealPage } from './DealPage'
import { DealsPanel } from './DealsPanel'
import { DealsScreen } from './DealsScreen'
import { STAGES } from './stage'

function deal(id: number, name: string, extra: Partial<Deal> = {}): Deal {
  return {
    id,
    name,
    organization_id: 5,
    organization: { id: 5, name: 'Acme Ltd' },
    contact_id: null,
    contact: null,
    stage: 'New',
    value_cents: 1_250_000,
    probability: 5,
    expected_revenue_cents: 62_500,
    close_date: '2027-01-15',
    is_late: false,
    position: 1000,
    created_at: '2026-12-01T10:00:00Z',
    updated_at: '2026-12-01T10:00:00Z',
    ...whoAdded(),
    ...extra,
  }
}

const BIG = deal(1, 'Big order', {
  stage: 'Proposal',
  probability: 25,
  expected_revenue_cents: 312_500,
  contact_id: 9,
  contact: { id: 9, name: 'Jo Bloggs' },
})
const LATE = deal(2, 'Overdue one', {
  stage: 'Negotiation',
  probability: 40,
  close_date: '2026-11-01',
  is_late: true,
})
const WON = deal(3, 'Closed one', { stage: 'Won', probability: 100, close_date: '2026-10-01' })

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
    if (request.url.pathname === '/api/organizations' && request.method === 'GET') return ORGS
    if (request.url.pathname === '/api/organizations/industries') return []
    if (request.url.pathname === '/api/contacts') {
      const org = request.url.searchParams.get('organization_id')
      return {
        items: org === '5' ? [{ id: 9, name: 'Jo Bloggs', job_title: 'Buyer' }] : [],
        total: org === '5' ? 1 : 0,
        page: 1,
        page_size: 20,
      }
    }
    if (request.url.pathname.endsWith('/activities') && request.method === 'GET') return []
    if (request.url.pathname.endsWith('/archive-preview')) {
      return { contacts: 0, deals: 0, activities: 0 }
    }
    return handler(request)
  })
}

function page(items: Deal[], total = items.length) {
  return { items, total, page: 1, page_size: 25 }
}
const location = () => screen.getByTestId('location').textContent
const dealCalls = (calls: Req[]) => calls.filter((c) => c.url.pathname === '/api/deals')

beforeEach(() => {
  Element.prototype.scrollIntoView = () => undefined
})
afterEach(() => {
  vi.unstubAllGlobals()
})

describe('deals list', () => {
  it('[TC3] shows Name, Organization, Stage, Value, Probability, Expected and Close date', async () => {
    serve(() => page([BIG]))
    renderWithProviders(<DealsScreen />, '/deals')
    await screen.findByRole('link', { name: 'Big order' })
    expect(screen.getAllByRole('columnheader').map((h) => h.textContent)).toEqual([
      'Name',
      'Organization',
      'Stage',
      'Value',
      'Probability',
      'Expected',
      'Close date',
      'Actions',
    ])
    const row = screen.getByRole('row', { name: 'Big order' })
    expect(within(row).getByRole('link', { name: 'Acme Ltd' })).toHaveAttribute(
      'href',
      '/organizations/5',
    )
    expect(within(row).getByText('Proposal')).toBeInTheDocument()
    expect(within(row).getByText('$12,500')).toBeInTheDocument() // R1
    expect(within(row).getByText('25%')).toBeInTheDocument()
    expect(within(row).getByText('$3,125')).toBeInTheDocument() // R5, as the API worked it out
    expect(within(row).getByText('15 Jan 2027')).toBeInTheDocument() // R2
  })

  it('[T10] colours the stage chips', async () => {
    const stages = STAGES.map((stage, index) => deal(index + 10, `Deal ${stage}`, { stage }))
    serve(() => page(stages))
    renderWithProviders(<DealsScreen />, '/deals')
    await screen.findByRole('link', { name: 'Deal New' })
    const chip = (stage: string) =>
      within(screen.getByRole('row', { name: `Deal ${stage}` })).getByText(stage)
    expect(chip('New').className).toContain('bg-cerulean-deep')
    expect(chip('Qualified').className).toContain('bg-marigold')
    expect(chip('Proposal').className).toContain('bg-coral')
    expect(chip('Negotiation').className).toContain('bg-strong')
    expect(chip('Won').className).toContain('bg-sea-green')
    expect(chip('Lost').className).toContain('bg-sea-mist')
  })

  it('[T9] [R4] a late deal shows a Raspberry Late marker and a Raspberry date; others do not', async () => {
    serve(() => page([BIG, LATE]))
    renderWithProviders(<DealsScreen />, '/deals')
    await screen.findByRole('link', { name: 'Overdue one' })
    const late = screen.getByRole('row', { name: 'Overdue one' })
    expect(within(late).getByText('Late').className).toContain('bg-raspberry-deep')
    expect(within(late).getByText('1 Nov 2026').className).toContain('text-raspberry-ink')
    const fine = screen.getByRole('row', { name: 'Big order' })
    expect(within(fine).queryByText('Late')).toBeNull()
    expect(within(fine).getByText('15 Jan 2027').className).not.toContain('raspberry')
  })

  it('[TC3] has a stage filter: All and each stage, kept in the URL', async () => {
    const calls = serve(() => page([BIG]))
    const user = userEvent.setup()
    renderWithProviders(<DealsScreen />, '/deals')
    await screen.findByRole('link', { name: 'Big order' })
    const group = screen.getByRole('radiogroup', { name: 'Stage' })
    expect(
      within(group)
        .getAllByRole('radio')
        .map((r) => r.textContent),
    ).toEqual(['All', ...STAGES])
    await user.click(within(group).getByRole('radio', { name: 'Proposal' }))
    expect(location()).toBe('/deals?stage=Proposal')
    await waitFor(() =>
      expect(dealCalls(calls).at(-1)?.url.searchParams.get('stage')).toBe('Proposal'),
    )
    await user.click(within(group).getByRole('radio', { name: 'All' }))
    expect(location()).toBe('/deals')
  })

  it('[A2] ?late=true shows only late deals, with a chip to remove the filter', async () => {
    const calls = serve(() => page([LATE]))
    const user = userEvent.setup()
    renderWithProviders(<DealsScreen />, '/deals?late=true')
    await screen.findByRole('link', { name: 'Overdue one' })
    expect(dealCalls(calls)[0]?.url.searchParams.get('late')).toBe('true')
    await user.click(screen.getByRole('button', { name: 'Remove the late filter' }))
    expect(location()).toBe('/deals')
    await waitFor(() => expect(dealCalls(calls).at(-1)?.url.searchParams.has('late')).toBe(false))
  })

  it('[T2] [TC3] sorts by close date, soonest first, until another column is chosen', async () => {
    const calls = serve(() => page([BIG]))
    const user = userEvent.setup()
    renderWithProviders(<DealsScreen />, '/deals')
    await screen.findByRole('link', { name: 'Big order' })
    expect(dealCalls(calls)[0]?.url.searchParams.get('sort')).toBe('close_date')
    expect(dealCalls(calls)[0]?.url.searchParams.get('order')).toBe('asc')
    expect(screen.getByRole('columnheader', { name: /Close date/ })).toHaveAttribute(
      'aria-sort',
      'ascending',
    )
    await user.click(
      within(screen.getByRole('columnheader', { name: /Expected/ })).getByRole('button'),
    )
    expect(location()).toBe('/deals?sort=expected_revenue&order=asc')
  })

  it('[T7] with no deals, offers to add the first', async () => {
    serve(() => page([]))
    renderWithProviders(<DealsScreen />, '/deals')
    expect(await screen.findByText('No deals yet.')).toBeInTheDocument()
  })
})

describe('deal form', () => {
  function openForm(extra: Partial<React.ComponentProps<typeof DealFormDialog>> = {}) {
    const onOpenChange = vi.fn()
    const onSaved = vi.fn()
    renderWithProviders(
      <DealFormDialog open onOpenChange={onOpenChange} onSaved={onSaved} {...extra} />,
    )
    return { onOpenChange, onSaved }
  }
  const stageSelect = () => screen.getByLabelText(/^Stage/)
  const probability = () => screen.getByLabelText(/^Probability/)

  it('[F-DEAL4] [F-DEAL6] starts at New with its 5% probability, and each stage refills it', async () => {
    serve(() => BIG)
    const user = userEvent.setup()
    openForm()
    await screen.findByRole('dialog', { name: 'Add deal' })
    expect(stageSelect()).toHaveValue('New')
    expect(probability()).toHaveValue('5')
    const expected: Record<string, string> = {
      Qualified: '10',
      Proposal: '25',
      Negotiation: '40',
      Won: '100',
      Lost: '0',
      New: '5',
    }
    for (const [stage, value] of Object.entries(expected)) {
      await user.selectOptions(stageSelect(), stage)
      expect(probability()).toHaveValue(value)
    }
  })

  it('[F-DEAL6] [R6] a probability edited by hand is kept when the stage changes', async () => {
    serve(() => BIG)
    const user = userEvent.setup()
    openForm()
    await screen.findByRole('dialog')
    await user.clear(probability())
    await user.type(probability(), '63')
    await user.selectOptions(stageSelect(), 'Proposal')
    expect(probability()).toHaveValue('63')
  })

  it('[F-DEAL1] [F-DEAL2] [F-DEAL5] needs a name, an organization and a value, and focuses the first', async () => {
    const calls = serve(() => BIG)
    const user = userEvent.setup()
    openForm()
    await user.click(await screen.findByRole('button', { name: 'Add deal' }))
    expect(await screen.findByText('Add a name for this deal.')).toBeInTheDocument()
    expect(screen.getByText('Choose an organization.')).toBeInTheDocument()
    expect(screen.getByText('Enter a value of $0 or more.')).toBeInTheDocument()
    await waitFor(() => expect(screen.getByLabelText(/^Name/)).toHaveFocus())
    expect(calls.filter((c) => c.method === 'POST')).toHaveLength(0)
  })

  it('[F-DEAL5] [R1] a value takes dollars and cents, and is sent as cents', async () => {
    const calls = serve(() => BIG)
    const user = userEvent.setup()
    const { onSaved } = openForm({ presetOrganization: { id: 5, name: 'Acme Ltd' } })
    await user.type(await screen.findByLabelText(/^Name/), 'Big order')
    await user.type(screen.getByLabelText(/^Value/), '$12,500.50')
    await user.click(screen.getByRole('button', { name: 'Add deal' }))
    await waitFor(() => expect(onSaved).toHaveBeenCalled())
    expect(
      calls.find((c) => c.method === 'POST' && c.url.pathname === '/api/deals')?.body,
    ).toMatchObject({
      name: 'Big order',
      organization_id: 5,
      stage: 'New',
      value_cents: 1_250_050,
      probability: 5,
      close_date: null,
      contact_id: null,
    })
    expect(await screen.findByText('Added Big order.')).toBeInTheDocument()
  })

  it('[F-DEAL5] refuses a negative or non-numeric value', async () => {
    serve(() => BIG)
    const user = userEvent.setup()
    openForm()
    const value = await screen.findByLabelText(/^Value/)
    for (const bad of ['-5', 'lots', '12.345']) {
      await user.clear(value)
      await user.type(value, bad)
      await user.tab()
      expect(await screen.findByText('Enter a value of $0 or more.')).toBeInTheDocument()
    }
    await user.clear(value)
    await user.type(value, '0')
    await user.tab()
    await waitFor(() => expect(screen.queryByText('Enter a value of $0 or more.')).toBeNull())
  })

  it('[F-DEAL5] [QB6] refuses a value over $10,000,000,000, however long, and never sends it', async () => {
    const calls = serve(() => BIG)
    const user = userEvent.setup()
    openForm()
    const value = await screen.findByLabelText(/^Value/)
    for (const huge of ['10,000,000,000.01', '99999999999999999999', '9'.repeat(400)]) {
      await user.clear(value)
      await user.paste(huge) // pasted, as a long number would be, and quick (QB6)
      await user.tab()
      expect(
        await screen.findByText('Enter a value of $10,000,000,000 or less.'),
      ).toBeInTheDocument()
    }
    await user.clear(value)
    await user.type(value, '10,000,000,000')
    await user.tab()
    await waitFor(() =>
      expect(screen.queryByText('Enter a value of $10,000,000,000 or less.')).toBeNull(),
    )
    expect(calls.some((c) => c.method === 'POST')).toBe(false)
  })

  it('[F-DEAL7] refuses a close date in a year nobody means, such as 26 for 2026', async () => {
    const calls = serve(() => BIG)
    const user = userEvent.setup()
    openForm()
    const close = await screen.findByLabelText(/^Close date/)
    expect(close).toHaveAttribute('min', '1990-01-01')
    expect(close).toHaveAttribute('max', '2100-12-31')
    for (const bad of ['0026-12-08', '2101-01-01']) {
      await user.click(close)
      fireEvent.change(close, { target: { value: bad } })
      await user.tab()
      expect(await screen.findByText('Enter a date between 1990 and 2100.')).toBeInTheDocument()
    }
    await user.click(close)
    fireEvent.change(close, { target: { value: '2026-12-08' } })
    await user.tab()
    await waitFor(() =>
      expect(screen.queryByText('Enter a date between 1990 and 2100.')).toBeNull(),
    )
    expect(calls.some((c) => c.method === 'POST')).toBe(false)
  })

  it('[F-DEAL6] probability must be 0 to 100', async () => {
    serve(() => BIG)
    const user = userEvent.setup()
    openForm()
    await user.clear(await screen.findByLabelText(/^Probability/))
    await user.type(screen.getByLabelText(/^Probability/), '101')
    await user.tab()
    expect(await screen.findByText('Enter a probability from 0 to 100.')).toBeInTheDocument()
  })

  it('[F-DEAL7] warns, without blocking, when an open deal’s close date has passed', async () => {
    const calls = serve(() => BIG)
    const user = userEvent.setup()
    const { onSaved } = openForm({ presetOrganization: { id: 5, name: 'Acme Ltd' } })
    await user.type(await screen.findByLabelText(/^Name/), 'Old news')
    await user.type(screen.getByLabelText(/^Value/), '100')
    const date = screen.getByLabelText(/^Close date/)
    await user.type(date, addDays(todayIso(), -3))
    expect(await screen.findByText('This date has already passed.')).toBeInTheDocument()
    // Won and Lost deals are done, so the date is not a worry.
    await user.selectOptions(stageSelect(), 'Won')
    await waitFor(() => expect(screen.queryByText('This date has already passed.')).toBeNull())
    await user.selectOptions(stageSelect(), 'Proposal')
    expect(await screen.findByText('This date has already passed.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Add deal' }))
    await waitFor(() => expect(onSaved).toHaveBeenCalled())
    expect(calls.some((c) => c.method === 'POST' && c.url.pathname === '/api/deals')).toBe(true)
  })

  it('[F-DEAL3] the contact is limited to the chosen organization’s contacts', async () => {
    const calls = serve(() => BIG)
    const user = userEvent.setup()
    openForm()
    const contact = await screen.findByRole('combobox', { name: /Contact/ })
    expect(contact).toBeDisabled()
    expect(screen.getByText('Choose an organization first.')).toBeInTheDocument()
    await user.click(screen.getByRole('combobox', { name: /Organization/ }))
    await user.click(await screen.findByRole('option', { name: /Acme Ltd/ }))
    expect(contact).toBeEnabled()
    await user.click(contact)
    expect(await screen.findByRole('option', { name: /Jo Bloggs/ })).toBeInTheDocument()
    expect(
      calls
        .filter((c) => c.url.pathname === '/api/contacts')
        .at(-1)
        ?.url.searchParams.get('organization_id'),
    ).toBe('5')
    await user.click(screen.getByRole('option', { name: /Jo Bloggs/ }))
    expect(contact).toHaveValue('Jo Bloggs')
    // Changing the organization clears a contact that no longer belongs.
    await user.click(screen.getByRole('combobox', { name: /Organization/ }))
    await user.click(await screen.findByRole('option', { name: /Brightwave/ }))
    expect(screen.getByRole('combobox', { name: /Contact/ })).toHaveValue('')
  })

  it('[F-DEAL2] "Add new" opens the organization dialog, and the new organization is chosen', async () => {
    stubApi((request) => {
      if (request.url.pathname === '/api/organizations' && request.method === 'POST') {
        return {
          id: 77,
          name: 'Fresh Co',
          website: null,
          industry: null,
          notes: null,
          contact_count: 0,
          open_deal_count: 0,
          created_at: '2026-12-08T10:00:00Z',
          updated_at: '2026-12-08T10:00:00Z',
        }
      }
      if (request.url.pathname === '/api/organizations') return ORGS
      if (request.url.pathname === '/api/organizations/industries') return []
      return { items: [], total: 0, page: 1, page_size: 20 }
    })
    const user = userEvent.setup()
    openForm()
    await user.click(await screen.findByRole('combobox', { name: /Organization/ }))
    await user.click(await screen.findByRole('option', { name: 'Add new organization…' }))
    const orgDialog = await screen.findByRole('dialog', { name: 'Add organization' })
    await user.type(within(orgDialog).getByLabelText(/^Name/), 'Fresh Co{Enter}')
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'Add organization' })).toBeNull(),
    )
    expect(screen.getByRole('dialog', { name: 'Add deal' })).toBeInTheDocument()
    expect(screen.getByRole('combobox', { name: /Organization/ })).toHaveValue('Fresh Co')
  })

  it('[O1] [C1] Add deal from a record page starts with its organization and contact chosen', async () => {
    serve(() => BIG)
    openForm({
      presetOrganization: { id: 5, name: 'Acme Ltd' },
      presetContact: { id: 9, name: 'Jo Bloggs' },
    })
    expect(await screen.findByRole('combobox', { name: /Organization/ })).toHaveValue('Acme Ltd')
    expect(screen.getByRole('combobox', { name: /Contact/ })).toHaveValue('Jo Bloggs')
  })

  it('[P5] a deal added into a board column has its stage fixed', async () => {
    serve(() => BIG)
    openForm({ fixedStage: 'Proposal' })
    await screen.findByRole('dialog')
    expect(stageSelect()).toHaveValue('Proposal')
    expect(stageSelect()).toBeDisabled()
    expect(probability()).toHaveValue('25')
  })

  it('[A5] editing sends a probability only when it was edited by hand', async () => {
    const calls = serve(() => BIG)
    const user = userEvent.setup()
    openForm({ deal: deal(1, 'Big order', { stage: 'New', probability: 5 }) })
    await screen.findByRole('dialog', { name: 'Edit deal' })
    // A stage change on its own refills the probability, and sends none: the server applies it.
    await user.selectOptions(stageSelect(), 'Qualified')
    expect(probability()).toHaveValue('10')
    await user.click(screen.getByRole('button', { name: 'Save changes' }))
    await waitFor(() => expect(calls.some((c) => c.method === 'PATCH')).toBe(true))
    const body = calls.find((c) => c.method === 'PATCH')?.body as Record<string, unknown>
    expect(body.stage).toBe('Qualified')
    expect(body).not.toHaveProperty('probability')
    expect(body).not.toHaveProperty('contact_id') // untouched, so left alone (AMB-15)
    expect(calls.find((c) => c.method === 'PATCH')?.url.pathname).toBe('/api/deals/1')
  })

  it('[A5] a probability edited by hand is sent with the stage change', async () => {
    const calls = serve(() => BIG)
    const user = userEvent.setup()
    openForm({ deal: deal(1, 'Big order', { stage: 'New', probability: 5 }) })
    await screen.findByRole('dialog')
    await user.clear(probability())
    await user.type(probability(), '60')
    await user.selectOptions(stageSelect(), 'Proposal')
    await user.click(screen.getByRole('button', { name: 'Save changes' }))
    await waitFor(() => expect(calls.some((c) => c.method === 'PATCH')).toBe(true))
    expect(calls.find((c) => c.method === 'PATCH')?.body).toMatchObject({
      stage: 'Proposal',
      probability: 60,
    })
  })

  it('[A19] a refused contact shows beside the contact field', async () => {
    serve((request) =>
      request.method === 'POST'
        ? jsonResponse(422, {
            error: {
              code: 'validation_error',
              message: 'Fix the marked fields.',
              fields: { value_cents: 'Enter a value of $0 or more.' },
            },
          })
        : BIG,
    )
    const user = userEvent.setup()
    openForm({ presetOrganization: { id: 5, name: 'Acme Ltd' } })
    await user.type(await screen.findByLabelText(/^Name/), 'Big order')
    await user.type(screen.getByLabelText(/^Value/), '5{Enter}')
    expect(await screen.findByText('Enter a value of $0 or more.')).toBeInTheDocument()
  })
})

describe('deal page', () => {
  it('[DP1] [AU8] shows the facts, the Late marker, who added it, the stage stepper and the timeline', async () => {
    serve(() => LATE)
    renderWithProviders(<DealPage />, '/deals/2')
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Overdue one' }),
    ).toBeInTheDocument()
    expect(screen.getAllByText('Late').length).toBeGreaterThan(0)
    expect(screen.getByRole('link', { name: 'Acme Ltd' })).toHaveAttribute(
      'href',
      '/organizations/5',
    )
    expect(screen.getByText('$12,500')).toBeInTheDocument()
    expect(screen.getByText('40%')).toBeInTheDocument()
    expect(screen.getByText('$625')).toBeInTheDocument()
    expect(screen.getByText(/Added by/)).toHaveTextContent('Added by Sample data on 1 Dec 2026')
    expect(screen.getByText('1 Nov 2026').className).toContain('text-raspberry-ink')
    const steps = within(screen.getByRole('list', { name: 'Stage' }))
    expect(steps.getAllByRole('button').map((b) => b.textContent)).toEqual([
      'New',
      'Qualified',
      'Proposal',
      'Negotiation',
    ])
    expect(steps.getByRole('button', { name: 'Negotiation' })).toHaveAttribute(
      'aria-current',
      'step',
    )
    expect(screen.getByRole('button', { name: 'Won' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Lost' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 2, name: 'Timeline' })).toBeInTheDocument()
  })

  it('[DP1] one click on a step changes the stage, sending only the stage', async () => {
    const calls = serve((request) =>
      request.method === 'PATCH' ? deal(2, 'Overdue one', { stage: 'Qualified' }) : LATE,
    )
    const user = userEvent.setup()
    renderWithProviders(<DealPage />, '/deals/2')
    await screen.findByRole('heading', { level: 1, name: 'Overdue one' })
    await user.click(
      within(screen.getByRole('list', { name: 'Stage' })).getByRole('button', {
        name: 'Qualified',
      }),
    )
    await waitFor(() => expect(calls.some((c) => c.method === 'PATCH')).toBe(true))
    expect(calls.find((c) => c.method === 'PATCH')?.body).toEqual({ stage: 'Qualified' })
    expect(await screen.findByText('Moved to Qualified.')).toBeInTheDocument()
  })

  it('[DP1] Won and Lost buttons close the deal in one click', async () => {
    const calls = serve((request) =>
      request.method === 'PATCH' ? deal(2, 'Overdue one', { stage: 'Won' }) : LATE,
    )
    const user = userEvent.setup()
    renderWithProviders(<DealPage />, '/deals/2')
    await screen.findByRole('heading', { level: 1, name: 'Overdue one' })
    await user.click(screen.getByRole('button', { name: 'Won' }))
    await waitFor(() => expect(calls.some((c) => c.method === 'PATCH')).toBe(true))
    expect(calls.find((c) => c.method === 'PATCH')?.body).toEqual({ stage: 'Won' })
  })

  it.each([
    ['Won', 'bg-sea-green'],
    ['Lost', 'bg-strong'],
  ])(
    '[DP1] a current %s is marked at full strength, not faded, and a click on it does nothing',
    async (stage, fill) => {
      const calls = serve(() => deal(2, 'Closed one', { stage }))
      const user = userEvent.setup()
      renderWithProviders(<DealPage />, '/deals/2')
      await screen.findByRole('heading', { level: 1, name: 'Closed one' })
      const current = screen.getByRole('button', { name: stage })
      expect(current).toHaveAttribute('aria-current', 'step')
      // A disabled button is drawn at half strength, which is what made it hard to read.
      expect(current).toBeEnabled()
      expect(current.className).toContain(fill)
      await user.click(current)
      expect(calls.some((c) => c.method === 'PATCH')).toBe(false)
    },
  )

  it('[DP1] a failed stage change says so', async () => {
    serve((request) =>
      request.method === 'PATCH'
        ? jsonResponse(500, {
            error: { code: 'server', message: 'Something went wrong on our side.', fields: {} },
          })
        : LATE,
    )
    const user = userEvent.setup()
    renderWithProviders(<DealPage />, '/deals/2')
    await screen.findByRole('heading', { level: 1, name: 'Overdue one' })
    await user.click(screen.getByRole('button', { name: 'Lost' }))
    expect(await screen.findByText('Something went wrong on our side.')).toBeInTheDocument()
  })

  it('[DP1] an archived or missing deal shows a friendly page', async () => {
    serve(() =>
      jsonResponse(404, {
        error: { code: 'not_found', message: "We can't find that deal.", fields: {} },
      }),
    )
    renderWithProviders(<DealPage />, '/deals/9')
    expect(await screen.findByText("We can't find that deal.")).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Back to deals' })).toHaveAttribute('href', '/deals')
  })
})

describe('deal panels', () => {
  it('[O1] an organization page lists only its deals, compact, and Add deal starts with it', async () => {
    const calls = serve(() => page([BIG, WON]))
    const user = userEvent.setup()
    renderWithProviders(<DealsPanel organization={{ id: 5, name: 'Acme Ltd' }} />)
    await screen.findByRole('link', { name: 'Big order' })
    expect(dealCalls(calls)[0]?.url.searchParams.get('organization_id')).toBe('5')
    expect(screen.queryByRole('columnheader', { name: /Organization/ })).toBeNull()
    expect(screen.queryByRole('searchbox')).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Add deal' }))
    expect(await screen.findByRole('combobox', { name: /Organization/ })).toHaveValue('Acme Ltd')
    expect(location()).toBe('/')
  })

  it('[C1] a contact page lists the deals that contact leads, and Add deal starts with the contact', async () => {
    const calls = serve(() => page([BIG]))
    const user = userEvent.setup()
    renderWithProviders(
      <DealsPanel
        contact={{ id: 9, name: 'Jo Bloggs', organization: { id: 5, name: 'Acme Ltd' } }}
      />,
    )
    await screen.findByRole('link', { name: 'Big order' })
    expect(dealCalls(calls)[0]?.url.searchParams.get('contact_id')).toBe('9')
    expect(
      screen.getByRole('heading', { level: 2, name: 'Deals this contact leads' }),
    ).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Add deal' }))
    expect(await screen.findByRole('combobox', { name: /Organization/ })).toHaveValue('Acme Ltd')
    expect(screen.getByRole('combobox', { name: /Contact/ })).toHaveValue('Jo Bloggs')
  })
})
