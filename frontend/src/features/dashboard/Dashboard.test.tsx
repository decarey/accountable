import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { jsonResponse, renderWithProviders, SAM, stubApi } from '../../test/render'
import type { Dashboard } from './api'
import { DashboardScreen } from './DashboardScreen'

beforeAll(() => {
  // Recharts measures its container; jsdom has no layout, so give it something to observe with.
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  )
  // The toast's swipe handling asks for these, and jsdom does not have them.
  Element.prototype.hasPointerCapture = () => false
  Element.prototype.setPointerCapture = () => undefined
  Element.prototype.releasePointerCapture = () => undefined
})
afterEach(() => vi.unstubAllGlobals())

function entry(id: number, description: string, extra: Record<string, unknown> = {}) {
  return {
    id,
    kind: 'user',
    type: 'call',
    description,
    occurred_at: '2026-12-08T10:00:00Z',
    follow_up_date: null,
    done: false,
    overdue: false,
    days_overdue: 0,
    contact_id: null,
    contact: null,
    deal_id: null,
    deal: null,
    created_at: '2026-12-08T10:00:00Z',
    updated_at: '2026-12-08T10:00:00Z',
    created_by: SAM,
    ...extra,
  }
}

const OVERDUE = entry(11, 'Chase the quote', {
  follow_up_date: '2026-11-28',
  overdue: true,
  days_overdue: 10,
  deal_id: 5,
  deal: { id: 5, name: 'Atlas retainer' },
  contact_id: 2,
  contact: { id: 2, name: 'Mina Patel' },
})
const LATER = entry(12, 'Send the contract', {
  follow_up_date: '2027-01-20',
  contact_id: 2,
  contact: { id: 2, name: 'Mina Patel' },
})

const months = ['2026-01', '2026-02', '2026-03'].map((month, index) => ({
  month,
  count: index,
  value_cents: index * 1_000_000,
}))

const DATA = {
  figures: {
    open_value_cents: 128_660_000,
    expected_revenue_cents: 25_144_500,
    won_this_month: { count: 2, value_cents: 9_700_000 },
    late_count: 4,
  },
  won_by_month: months,
  funnel: [
    { stage: 'New', count: 9, value_cents: 168_160_000 },
    { stage: 'Qualified', count: 7, value_cents: 131_630_000 },
    { stage: 'Proposal', count: 5, value_cents: 100_000_000 },
    { stage: 'Negotiation', count: 3, value_cents: 59_200_000 },
    { stage: 'Won', count: 2, value_cents: 28_700_000 },
  ],
  by_stage: [
    { stage: 'New', count: 2, value_cents: 10_000_000, expected_revenue_cents: 500_000 },
    { stage: 'Qualified', count: 0, value_cents: 0, expected_revenue_cents: 0 },
    { stage: 'Proposal', count: 1, value_cents: 4_000_000, expected_revenue_cents: 1_000_000 },
    { stage: 'Negotiation', count: 1, value_cents: 2_000_000, expected_revenue_cents: 800_000 },
  ],
  follow_ups: { total: 2, items: [OVERDUE, LATER] },
  recent_activity: [
    entry(21, 'Rang about the renewal', { contact_id: 2, contact: { id: 2, name: 'Mina Patel' } }),
    entry(22, 'Moved from New to Qualified', {
      kind: 'stage_change',
      type: null,
      deal_id: 5,
      deal: { id: 5, name: 'Atlas retainer' },
      created_by: { id: 3, name: 'Jo Chen' },
    }),
  ],
} satisfies Record<string, unknown> as unknown as Dashboard

const EMPTY: Dashboard = {
  figures: {
    open_value_cents: 0,
    expected_revenue_cents: 0,
    won_this_month: { count: 0, value_cents: 0 },
    late_count: 0,
  },
  won_by_month: months.map((m) => ({ ...m, count: 0, value_cents: 0 })),
  funnel: [],
  by_stage: [],
  follow_ups: { total: 0, items: [] },
  recent_activity: [],
}

type Req = { url: URL; method: string; body: unknown }
function serve(data: Dashboard, extra?: (request: Req) => unknown, dismissed = true) {
  return stubApi((request) => {
    if (request.url.pathname === '/api/dashboard') return data
    if (request.url.pathname === '/api/settings') {
      return { welcome_dismissed: request.method === 'PATCH' ? true : dismissed }
    }
    return extra ? extra(request) : {}
  })
}

const panel = (name: string) => screen.getByRole('region', { name })

describe('dashboard', () => {
  it('[D2] shows the four figures', async () => {
    serve(DATA)
    renderWithProviders(<DashboardScreen />)
    expect(await screen.findByText('$1,286,600')).toBeInTheDocument()
    expect(panel('Open pipeline value')).toHaveTextContent('$1,286,600')
    expect(panel('Expected revenue')).toHaveTextContent('$251,445')
    expect(panel('Won this month')).toHaveTextContent('$97,000')
    expect(panel('Won this month')).toHaveTextContent('2 deals')
    expect(panel('Deals running late')).toHaveTextContent('4')
  })

  it('[D2] running late links to the deals list filtered to late', async () => {
    serve(DATA)
    const user = userEvent.setup()
    renderWithProviders(<DashboardScreen />)
    await screen.findByText('$1,286,600')
    await user.click(within(panel('Deals running late')).getByRole('link', { name: /See them/ }))
    expect(screen.getByTestId('location')).toHaveTextContent('/deals?late=true')
  })

  it('[D1] the welcome banner shows until it is dismissed, and the dismissal is saved', async () => {
    const calls = serve(DATA, undefined, false)
    const user = userEvent.setup()
    renderWithProviders(<DashboardScreen />)
    const banner = await screen.findByRole('region', { name: 'Welcome' })
    expect(banner).toHaveTextContent('This is sample data so you can look around.')
    expect(banner).toHaveTextContent("Archive what you don't need when you're ready to start.")
    await user.click(within(banner).getByRole('button', { name: 'Dismiss' }))
    await waitFor(() => expect(screen.queryByRole('region', { name: 'Welcome' })).toBeNull())
    const patch = calls.find((c) => c.method === 'PATCH')
    expect(patch?.url.pathname).toBe('/api/settings')
    expect(patch?.body).toEqual({ welcome_dismissed: true })
  })

  it('[D1] no banner once it has been dismissed', async () => {
    serve(DATA)
    renderWithProviders(<DashboardScreen />)
    await screen.findByText('$1,286,600')
    expect(screen.queryByRole('region', { name: 'Welcome' })).toBeNull()
  })

  it('[D3] won by month has a legend naming both measures, and a table of the months', async () => {
    serve(DATA)
    renderWithProviders(<DashboardScreen />)
    const chart = within(await screen.findByRole('region', { name: 'Won by month' }))
    expect(chart.getByText('Revenue won (left)')).toBeInTheDocument()
    expect(chart.getByText('Deals won (right)')).toBeInTheDocument()
    const table = chart.getByRole('table', { name: 'Revenue and deals won by month' })
    expect(within(table).getAllByRole('row')).toHaveLength(4)
    expect(within(table).getByText('March 2026')).toBeInTheDocument()
    expect(within(table).getByText('$20,000')).toBeInTheDocument()
  })

  it('[D4] the funnel has a band for each stage, with its value', async () => {
    serve(DATA)
    renderWithProviders(<DashboardScreen />)
    const funnel = within(await screen.findByRole('region', { name: 'Pipeline funnel' }))
    const bands = funnel.getAllByRole('listitem')
    expect(bands.map((b) => within(b).getByRole('button').getAttribute('aria-label'))).toEqual([
      'New: $1,681,600, 9 deals',
      'Qualified: $1,316,300, 7 deals',
      'Proposal: $1,000,000, 5 deals',
      'Negotiation: $592,000, 3 deals',
      'Won: $287,000, 2 deals',
    ])
    expect(bands[4]).toHaveTextContent('17% of New by value')
  })

  it('[D5] pipeline by stage lists value and expected revenue for each open stage', async () => {
    serve(DATA)
    renderWithProviders(<DashboardScreen />)
    const chart = within(await screen.findByRole('region', { name: 'Pipeline by stage' }))
    const rows = chart.getAllByRole('row')
    expect(rows).toHaveLength(5)
    expect(rows[3]).toHaveTextContent('Proposal')
    expect(rows[3]).toHaveTextContent('$40,000')
    expect(rows[3]).toHaveTextContent('$10,000')
    expect(chart.getAllByText('Expected revenue').length).toBeGreaterThan(0)
  })

  it('[D6] follow-ups show overdue in Raspberry with how many days, and link to the record', async () => {
    serve(DATA)
    renderWithProviders(<DashboardScreen />)
    const list = within(await screen.findByRole('region', { name: 'Follow-ups' }))
    const rows = list.getAllByRole('listitem')
    expect(rows).toHaveLength(2)
    expect(rows[0]).toHaveTextContent('Chase the quote')
    expect(rows[0]).toHaveTextContent('Mina Patel · Atlas retainer')
    expect(within(rows[0]!).getByText('10 days overdue').className).toContain('text-raspberry-ink')
    expect(within(rows[0]!).getByText('28 Nov 2026').className).toContain('text-raspberry-ink')
    expect(within(rows[0]!).getByRole('link')).toHaveAttribute('href', '/deals/5')
    expect(within(rows[1]!).getByRole('link')).toHaveAttribute('href', '/contacts/2')
    expect(within(rows[1]!).queryByText(/overdue/)).toBeNull()
    expect(list.getByText('2 open follow-ups')).toBeInTheDocument()
  })

  it('[D6] ticking a follow-up saves it as done, and Undo puts it back', async () => {
    const calls = serve(DATA)
    const user = userEvent.setup()
    renderWithProviders(<DashboardScreen />)
    const list = within(await screen.findByRole('region', { name: 'Follow-ups' }))
    await user.click(list.getByRole('checkbox', { name: 'Mark done: Chase the quote' }))
    const patched = () =>
      calls.filter((c) => c.method === 'PATCH' && c.url.pathname !== '/api/settings')
    await waitFor(() => expect(patched()).toHaveLength(1))
    expect(patched()[0]?.url.pathname).toBe('/api/activities/11')
    expect(patched()[0]?.body).toEqual({ done: true })
    await user.click(await screen.findByRole('button', { name: 'Undo' }))
    await waitFor(() => expect(patched()).toHaveLength(2))
    expect(patched()[1]?.body).toEqual({ done: false })
  })

  it('[D6] with more than ten, See all opens the rest and Show fewer closes them', async () => {
    const many = Array.from({ length: 12 }, (_, n) => entry(100 + n, `Follow up ${n}`))
    const data: Dashboard = {
      ...DATA,
      follow_ups: { total: 12, items: many.slice(0, 10) as never },
    }
    serve(data, (request) =>
      request.url.pathname === '/api/follow-ups' ? { total: 12, items: many } : {},
    )
    const user = userEvent.setup()
    renderWithProviders(<DashboardScreen />)
    const list = within(await screen.findByRole('region', { name: 'Follow-ups' }))
    expect(list.getAllByRole('listitem')).toHaveLength(10)
    await user.click(list.getByRole('button', { name: 'See all 12' }))
    await waitFor(() => expect(list.getAllByRole('listitem')).toHaveLength(12))
    await user.click(list.getByRole('button', { name: 'Show fewer' }))
    expect(list.getAllByRole('listitem')).toHaveLength(10)
  })

  it('[D7] [AU8] recent activity shows user entries and stage moves, who did each, and links', async () => {
    serve(DATA)
    renderWithProviders(<DashboardScreen />)
    const list = within(await screen.findByRole('list', { name: 'Recent activity' }))
    const rows = list.getAllByRole('listitem')
    expect(rows).toHaveLength(2)
    expect(rows[0]).toHaveTextContent('Rang about the renewal')
    expect(rows[0]).toHaveTextContent('Call')
    expect(rows[0]).toHaveTextContent('by Sam Patel')
    expect(within(rows[0]!).getByRole('link', { name: 'Mina Patel' })).toHaveAttribute(
      'href',
      '/contacts/2',
    )
    expect(rows[1]).toHaveTextContent('Moved from New to Qualified')
    expect(rows[1]).toHaveTextContent('Stage change')
    expect(rows[1]).toHaveTextContent('by Jo Chen')
    expect(within(rows[1]!).getByRole('link', { name: 'Atlas retainer' })).toHaveAttribute(
      'href',
      '/deals/5',
    )
  })

  it('[D8] every panel has a one-line empty state', async () => {
    serve({ ...EMPTY, won_by_month: EMPTY.won_by_month })
    renderWithProviders(<DashboardScreen />)
    expect(await screen.findByText('No deals won in the last 12 months yet.')).toBeInTheDocument()
    expect(screen.getByText('No deals yet, so there is no funnel.')).toBeInTheDocument()
    expect(screen.getByText('Nothing is open in the pipeline.')).toBeInTheDocument()
    expect(screen.getByText(/Nothing to follow up/)).toBeInTheDocument()
    expect(screen.getByText(/Nothing has happened yet/)).toBeInTheDocument()
    expect(panel('Deals running late')).toHaveTextContent('Nothing is past its close date')
  })

  it('[R8] shows skeletons while loading, and an error with a retry', async () => {
    let fail = true
    stubApi((request) => {
      if (request.url.pathname === '/api/settings') return { welcome_dismissed: true }
      return fail
        ? jsonResponse(500, { error: { code: 'server', message: 'Oops', fields: {} } })
        : DATA
    })
    const user = userEvent.setup()
    renderWithProviders(<DashboardScreen />)
    expect(screen.getByLabelText('Loading the dashboard')).toBeInTheDocument()
    expect(await screen.findByText("The dashboard didn't load.")).toBeInTheDocument()
    fail = false
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByText('$1,286,600')).toBeInTheDocument()
  })
})
