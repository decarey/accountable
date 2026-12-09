import { arrayMove } from '@dnd-kit/sortable'
import { type Stage, isStage } from '../deals'
import { ZONE_PREFIX } from './DropZones'

/**
 * What a drag on the board means, worked out from ids alone so it can be tested without a browser.
 * A card's id is its deal id (a number); a column's id is its stage (a string); the Won and Lost
 * zones are `ZONE_PREFIX` plus the stage.
 */

/** The deal ids in each open column, in order. */
export type Order = Record<string, number[]>

/** Where a held card started: its stage and the card that followed it (for Undo, P4). */
export type Origin = { stage: string; nextId: number | null }

export type Id = string | number

/** The stage a Won or Lost zone stands for, or null when the id is not a zone. */
export function zoneStage(id: Id): string | null {
  const text = String(id)
  return text.startsWith(ZONE_PREFIX) ? text.slice(ZONE_PREFIX.length) : null
}

/** The column a card or column id is in, or undefined when it is neither. */
export function containerOf(id: Id, order: Order): string | undefined {
  if (typeof id === 'string' && id in order) return id
  return Object.keys(order).find((stage) => order[stage]?.includes(Number(id)))
}

/**
 * P3: a card dropped in its own column. Over a card, it takes that card's place; over the column
 * itself (a string id), it goes last.
 */
export function reordered(list: number[], dealId: number, overId: Id): number[] {
  const oldIndex = list.indexOf(dealId)
  const newIndex = typeof overId === 'string' ? list.length - 1 : list.indexOf(Number(overId))
  if (oldIndex === -1 || newIndex === -1 || oldIndex === newIndex) return list
  return arrayMove(list, oldIndex, newIndex)
}

/**
 * P3: while a card is held over another column, the order it would have if dropped now. It goes
 * in front of the card it is over, or after it when `below`; over the column itself, last.
 * Returns null when nothing changes (over a zone, nowhere, or its own column).
 */
export function orderWhileOver(
  order: Order,
  activeId: Id,
  overId: Id,
  below: boolean,
): Order | null {
  if (zoneStage(overId) !== null) return null
  const from = containerOf(activeId, order)
  const to = containerOf(overId, order)
  if (!from || !to || from === to) return null
  const id = Number(activeId)
  const target = order[to] ?? []
  let index = target.length
  if (!(typeof overId === 'string' && overId in order)) {
    const overIndex = target.indexOf(Number(overId))
    if (overIndex >= 0) index = overIndex + (below ? 1 : 0)
  }
  return {
    ...order,
    [from]: (order[from] ?? []).filter((item) => item !== id),
    [to]: [...target.slice(0, index), id, ...target.slice(index)],
  }
}

/** A drop to save: the stage and the card it goes in front of (null means last). */
export type Drop = { stage: Stage; beforeId: number | null }

/**
 * P3, P8: what a drop saves. Over a Won or Lost zone, that stage. Over a column or card, that
 * column and the card after the dropped one. Null when nothing is to be saved: dropped nowhere, or
 * back where it started.
 */
export function dropOf(order: Order, activeId: Id, overId: Id, origin: Origin): Drop | null {
  const zone = zoneStage(overId)
  if (zone !== null) return isStage(zone) ? { stage: zone, beforeId: null } : null
  const dealId = Number(activeId)
  const column = containerOf(activeId, order)
  const target = containerOf(overId, order)
  if (!column || !target || !isStage(target)) return null
  const inTarget = order[target] ?? []
  const list = column === target ? reordered(inTarget, dealId, overId) : inTarget
  const beforeId = list[list.indexOf(dealId) + 1] ?? null
  if (target === origin.stage && beforeId === origin.nextId) return null
  return { stage: target, beforeId }
}

/** P7: where a card is, in words, for the screen reader. */
export function placeOf(id: Id | undefined, order: Order): string {
  if (id === undefined) return 'nowhere'
  const zone = zoneStage(id)
  if (zone !== null) return `the ${zone} zone`
  const stage = containerOf(id, order)
  if (!stage) return 'nowhere'
  if (typeof id === 'string') return `the ${stage} column`
  return `${stage}, position ${(order[stage] ?? []).indexOf(Number(id)) + 1}`
}
