import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { jsonResponse, renderWithProviders, stubApi, whoAdded } from '../../test/render'
import { type Board, type Card, applyMove, expectedRevenue, idsByStage, nextSibling } from './board'
import { PipelineScreen } from './PipelineScreen'

function card(id: number, stage: Card['stage'], value = 1_000_000, probability = 5): Card {
  return {
    id,
    name: `Deal ${id}`,
    organization_id: 1,
    organization: { id: 1, name: 'Acme Ltd' },
    contact_id: null,
    contact: null,
    stage,
    value_cents: value,
    probability,
    expected_revenue_cents: expectedRevenue(value, probability),
    close_date: '2027-01-15',
    is_late: false,
    position: id * 1000,
    created_at: '2026-12-01T10:00:00Z',
    updated_at: '2026-12-01T10:00:00Z',
    ...whoAdded(),
  }
}

function boardOf(cards: Card[]): Board {
  const stages = ['New', 'Qualified', 'Proposal', 'Negotiation']
  const columns = stages.map((stage) => {
    const deals = cards.filter((c) => c.stage === stage)
    return {
      stage,
      count: deals.length,
      value_cents: deals.reduce((sum, c) => sum + c.value_cents, 0),
      expected_revenue_cents: deals.reduce((sum, c) => sum + c.expected_revenue_cents, 0),
      deals,
    }
  })
  return {
    columns,
    totals: {
      count: cards.length,
      value_cents: columns.reduce((sum, c) => sum + c.value_cents, 0),
      expected_revenue_cents: columns.reduce((sum, c) => sum + c.expected_revenue_cents, 0),
    },
  }
}

const A = card(1, 'New', 1_000_000, 5)
const B = card(2, 'New', 2_000_000, 5)
const C = card(3, 'Proposal', 4_000_000, 25)
const BOARD = boardOf([A, B, C])
const names = (board: Board, stage: string) =>
  board.columns.find((c) => c.stage === stage)?.deals.map((d) => d.id)

describe('applyMove', () => {
  it('[R5] expected revenue is whole cents, rounded half up', () => {
    expect(expectedRevenue(1_250_050, 25)).toBe(312_513)
    expect(expectedRevenue(1000, 5)).toBe(50)
    expect(expectedRevenue(99, 50)).toBe(50)
    expect(expectedRevenue(0, 40)).toBe(0)
  })

  it('[P3] moves a card to another column, before another card, and takes the stage probability', () => {
    const next = applyMove(BOARD, 1, 'Proposal', 3)
    expect(names(next, 'New')).toEqual([2])
    expect(names(next, 'Proposal')).toEqual([1, 3])
    const moved = next.columns[2]!.deals[0]!
    expect(moved).toMatchObject({ stage: 'Proposal', probability: 25 }) // R6
    expect(moved.expected_revenue_cents).toBe(250_000)
  })

  it('[P3] with no before card the card goes last', () => {
    expect(names(applyMove(BOARD, 1, 'Proposal', null), 'Proposal')).toEqual([3, 1])
  })

  it('[P3] recomputes the totals of both columns and of the board at once', () => {
    const next = applyMove(BOARD, 2, 'Proposal', null)
    const [newCol, , proposal] = next.columns
    expect(newCol).toMatchObject({
      count: 1,
      value_cents: 1_000_000,
      expected_revenue_cents: 50_000,
    })
    expect(proposal).toMatchObject({
      count: 2,
      value_cents: 6_000_000,
      expected_revenue_cents: 1_000_000 + 500_000,
    })
    expect(next.totals).toEqual({
      count: 3,
      value_cents: 7_000_000,
      expected_revenue_cents: 50_000 + 1_500_000,
    })
  })

  it('[P3] within a column it only changes the order, and the probability stays', () => {
    const edited = boardOf([A, { ...B, probability: 61, expected_revenue_cents: 1_220_000 }, C])
    const next = applyMove(edited, 2, 'New', 1)
    expect(names(next, 'New')).toEqual([2, 1])
    expect(next.columns[0]!.deals[0]!.probability).toBe(61)
    expect(next.totals).toEqual(edited.totals)
  })

  it('[P8] a card dropped on Won or Lost leaves the board', () => {
    const next = applyMove(BOARD, 3, 'Won', null)
    expect(next.columns.flatMap((c) => c.deals).map((d) => d.id)).toEqual([1, 2])
    expect(next.totals.count).toBe(2)
    expect(next.columns[2]).toMatchObject({ count: 0, value_cents: 0 })
  })

  it('[P3] an unknown card leaves the board alone', () => {
    expect(applyMove(BOARD, 99, 'Qualified', null)).toBe(BOARD)
  })

  it('[P3] does not change the board it was given', () => {
    const copy = JSON.stringify(BOARD)
    applyMove(BOARD, 1, 'Proposal', 3)
    expect(JSON.stringify(BOARD)).toBe(copy)
  })

  it('[P4] knows the card that follows one, for Undo', () => {
    expect(nextSibling(BOARD, 1)).toEqual({ stage: 'New', nextId: 2 })
    expect(nextSibling(BOARD, 2)).toEqual({ stage: 'New', nextId: null })
    expect(nextSibling(BOARD, 3)).toEqual({ stage: 'Proposal', nextId: null })
    expect(nextSibling(BOARD, 99)).toBeNull()
    expect(idsByStage(BOARD)).toEqual({
      New: [1, 2],
      Qualified: [],
      Proposal: [3],
      Negotiation: [],
    })
  })
})

type Req = { url: URL; method: string; body: unknown }
function serve(board: Board | Response, handler?: (request: Req) => unknown) {
  return stubApi((request) => {
    if (request.url.pathname === '/api/pipeline') return board
    return handler ? handler(request) : {}
  })
}

beforeEach(() => {
  Element.prototype.scrollIntoView = () => undefined
})
afterEach(() => {
  vi.unstubAllGlobals()
})

describe('pipeline board', () => {
  it('[P1] four columns in order, each with its name, count, value and expected revenue', async () => {
    serve(BOARD)
    renderWithProviders(<PipelineScreen />, '/pipeline')
    await screen.findByRole('region', { name: 'New' })
    const columns = screen.getAllByRole('region').filter((r) => r.tagName === 'SECTION')
    expect(
      screen
        .getAllByRole('heading', { level: 2 })
        .map((h) => h.textContent?.replace(/\d+$/, '').trim()),
    ).toEqual(['New', 'Qualified', 'Proposal', 'Negotiation'])
    expect(columns.length).toBeGreaterThanOrEqual(4)
    const proposal = within(screen.getByRole('region', { name: 'Proposal' }))
    expect(proposal.getByRole('heading', { level: 2 })).toHaveTextContent('Proposal1')
    // The column's value, and the one card in it.
    expect(proposal.getAllByText('$40,000')).toHaveLength(2)
    expect(proposal.getByText('$10,000')).toBeInTheDocument() // 25% of $40,000
    const newCol = within(screen.getByRole('region', { name: 'New' }))
    expect(newCol.getByText('$30,000')).toBeInTheDocument()
    expect(newCol.getByText('$1,500')).toBeInTheDocument()
  })

  it('[P1] a totals strip shows the whole board', async () => {
    serve(BOARD)
    renderWithProviders(<PipelineScreen />, '/pipeline')
    const strip = within(await screen.findByRole('region', { name: 'Board totals' }))
    expect(strip.getByText('3')).toBeInTheDocument()
    expect(strip.getByText('$70,000')).toBeInTheDocument()
    expect(strip.getByText('$11,500')).toBeInTheDocument()
  })

  it('[P2] a card shows name, organization, value, probability, close date and a Late marker', async () => {
    const late = { ...C, is_late: true, close_date: '2026-10-01' }
    serve(boardOf([A, late]))
    renderWithProviders(<PipelineScreen />, '/pipeline')
    const fine = await screen.findByRole('button', { name: /Deal 1/ })
    expect(fine).toHaveTextContent('Acme Ltd')
    expect(fine).toHaveTextContent('$10,000')
    expect(fine).toHaveTextContent('5%')
    expect(fine).toHaveTextContent('15 Jan 2027')
    expect(within(fine).queryByText('Late')).toBeNull()
    const marked = screen.getByRole('button', { name: /Deal 3/ })
    expect(within(marked).getByText('Late').className).toContain('bg-raspberry-deep')
    expect(within(marked).getByText('1 Oct 2026').className).toContain('text-raspberry-ink')
  })

  it('[P2] a click on a card opens its deal', async () => {
    serve(BOARD)
    const user = userEvent.setup()
    renderWithProviders(<PipelineScreen />, '/pipeline')
    await user.click(await screen.findByRole('button', { name: /Deal 3/ }))
    expect(screen.getByTestId('location')).toHaveTextContent('/deals/3')
  })

  it('[P7] cards can be picked up with the keyboard, and Enter opens the deal', async () => {
    serve(BOARD)
    const user = userEvent.setup()
    renderWithProviders(<PipelineScreen />, '/pipeline')
    const first = await screen.findByRole('button', { name: /Deal 1/ })
    expect(first).toHaveAttribute('aria-roledescription', 'sortable')
    expect(first).toHaveAttribute('tabindex', '0')
    first.focus()
    await user.keyboard('{Enter}')
    expect(screen.getByTestId('location')).toHaveTextContent('/deals/1')
  })

  it('[P6] an empty column says so', async () => {
    serve(BOARD)
    renderWithProviders(<PipelineScreen />, '/pipeline')
    await screen.findByRole('region', { name: 'Qualified' })
    expect(screen.getByText('Nothing in Qualified yet.')).toBeInTheDocument()
    expect(screen.getByText('Nothing in Negotiation yet.')).toBeInTheDocument()
    expect(screen.queryByText('Nothing in New yet.')).toBeNull()
    // The add button is the one at the foot of the column.
    const qualified = within(screen.getByRole('region', { name: 'Qualified' }))
    expect(qualified.getByRole('button', { name: 'Add deal' })).toBeInTheDocument()
  })

  it('[P5] Add deal at the foot of a column opens the dialog with that stage fixed', async () => {
    serve(BOARD, (request) =>
      request.url.pathname.startsWith('/api/organizations')
        ? { items: [], total: 0, page: 1, page_size: 20 }
        : {},
    )
    const user = userEvent.setup()
    renderWithProviders(<PipelineScreen />, '/pipeline')
    const column = within(await screen.findByRole('region', { name: 'Proposal' }))
    await user.click(column.getByRole('button', { name: 'Add deal' }))
    const dialog = await screen.findByRole('dialog', { name: 'Add deal' })
    expect(within(dialog).getByLabelText(/^Stage/)).toHaveValue('Proposal')
    expect(within(dialog).getByLabelText(/^Stage/)).toBeDisabled()
    expect(within(dialog).getByLabelText(/^Probability/)).toHaveValue('25')
  })

  it('[P5] the page-level Add deal starts in New, with the stage open to change', async () => {
    serve(BOARD, (request) =>
      request.url.pathname.startsWith('/api/organizations')
        ? { items: [], total: 0, page: 1, page_size: 20 }
        : {},
    )
    const user = userEvent.setup()
    renderWithProviders(<PipelineScreen />, '/pipeline')
    await screen.findByRole('region', { name: 'New' })
    await user.click(screen.getAllByRole('button', { name: 'Add deal' })[0]!)
    const dialog = await screen.findByRole('dialog', { name: 'Add deal' })
    expect(within(dialog).getByLabelText(/^Stage/)).toHaveValue('New')
    expect(within(dialog).getByLabelText(/^Stage/)).toBeEnabled()
  })

  it('[R8] shows skeletons while loading and an error with a retry when it fails', async () => {
    let fail = true
    stubApi(() =>
      fail ? jsonResponse(500, { error: { code: 'server', message: 'Oops', fields: {} } }) : BOARD,
    )
    const user = userEvent.setup()
    renderWithProviders(<PipelineScreen />, '/pipeline')
    expect(screen.getByLabelText('Loading the pipeline')).toBeInTheDocument()
    expect(await screen.findByText("The pipeline didn't load.")).toBeInTheDocument()
    fail = false
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('region', { name: 'Proposal' })).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByText("The pipeline didn't load.")).toBeNull())
  })
})
