import type { components } from '../../api/schema'
import { OPEN_STAGES, STAGE_PROBABILITY, type Stage } from '../deals'

export type Board = components['schemas']['PipelineRead']
export type Card = components['schemas']['DealRead']
export type Column = components['schemas']['PipelineColumn']

/** R5: whole cents, rounded half up, the same arithmetic as the server (AMB-4). */
export function expectedRevenue(valueCents: number, probability: number): number {
  return Math.floor((valueCents * probability + 50) / 100)
}

function totalsOf(cards: Card[]) {
  return {
    count: cards.length,
    value_cents: cards.reduce((sum, card) => sum + card.value_cents, 0),
    expected_revenue_cents: cards.reduce((sum, card) => sum + card.expected_revenue_cents, 0),
  }
}

/** The deal ids of each open column, in board order. */
export function idsByStage(board: Board): Record<string, number[]> {
  const ids: Record<string, number[]> = {}
  for (const column of board.columns) ids[column.stage] = column.deals.map((deal) => deal.id)
  return ids
}

/** The id of the card that comes after this one in its column, or null if it is last. */
export function nextSibling(
  board: Board,
  dealId: number,
): { stage: string; nextId: number | null } | null {
  for (const column of board.columns) {
    const index = column.deals.findIndex((deal) => deal.id === dealId)
    if (index !== -1) return { stage: column.stage, nextId: column.deals[index + 1]?.id ?? null }
  }
  return null
}

/**
 * P3: what the board looks like once a card is dropped, worked out in the browser so the figures
 * change at once. The server does the same on its side and its answer replaces this. A new stage
 * takes that stage's usual probability (R6); a card dropped on Won or Lost leaves the board (P8).
 */
export function applyMove(
  board: Board,
  dealId: number,
  stage: Stage,
  beforeId: number | null,
): Board {
  const found = board.columns.flatMap((column) => column.deals).find((deal) => deal.id === dealId)
  if (!found) return board
  const stageChanged = found.stage !== stage
  const probability = stageChanged ? STAGE_PROBABILITY[stage] : found.probability
  const moved: Card = {
    ...found,
    stage,
    probability,
    expected_revenue_cents: expectedRevenue(found.value_cents, probability),
  }
  const columns = board.columns.map((column) => {
    const rest = column.deals.filter((deal) => deal.id !== dealId)
    let deals = rest
    if (column.stage === stage && (OPEN_STAGES as readonly string[]).includes(stage)) {
      const index = beforeId === null ? -1 : rest.findIndex((deal) => deal.id === beforeId)
      deals =
        index === -1 ? [...rest, moved] : [...rest.slice(0, index), moved, ...rest.slice(index)]
    }
    return { ...column, deals, ...totalsOf(deals) }
  })
  return { columns, totals: totalsOf(columns.flatMap((column) => column.deals)) }
}
