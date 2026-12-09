import { describe, expect, it } from 'vitest'
import {
  type Order,
  containerOf,
  dropOf,
  orderWhileOver,
  placeOf,
  reordered,
  zoneStage,
} from './drag'
import { ZONE_PREFIX } from './DropZones'

// New: 1, 2, 3. Qualified: 4. Proposal: none. Negotiation: 5, 6.
const ORDER: Order = { New: [1, 2, 3], Qualified: [4], Proposal: [], Negotiation: [5, 6] }
const won = `${ZONE_PREFIX}Won`
const lost = `${ZONE_PREFIX}Lost`

describe('board drag rules', () => {
  it('[P4] knows a Won or Lost zone from a card or a column', () => {
    expect(zoneStage(won)).toBe('Won')
    expect(zoneStage(lost)).toBe('Lost')
    expect(zoneStage('New')).toBeNull()
    expect(zoneStage(4)).toBeNull()
  })

  it('[P3] finds the column of a card, and a column by its own id', () => {
    expect(containerOf(2, ORDER)).toBe('New')
    expect(containerOf(6, ORDER)).toBe('Negotiation')
    expect(containerOf('Proposal', ORDER)).toBe('Proposal')
    expect(containerOf(99, ORDER)).toBeUndefined()
    expect(containerOf('Nowhere', ORDER)).toBeUndefined()
  })

  it('[P3] within a column a card takes the place of the card it is dropped on', () => {
    expect(reordered([1, 2, 3], 1, 3)).toEqual([2, 3, 1])
    expect(reordered([1, 2, 3], 3, 1)).toEqual([3, 1, 2])
  })

  it('[P3] within a column, dropped on the column itself, a card goes last', () => {
    expect(reordered([1, 2, 3], 1, 'New')).toEqual([2, 3, 1])
  })

  it('[P3] within a column, dropped on itself or on a card that is not there, nothing moves', () => {
    const list = [1, 2, 3]
    expect(reordered(list, 2, 2)).toBe(list)
    expect(reordered(list, 2, 99)).toBe(list)
    expect(reordered(list, 99, 1)).toBe(list)
  })

  it('[P3] held over a card in another column, it goes in front of that card', () => {
    expect(orderWhileOver(ORDER, 1, 5, false)).toEqual({
      ...ORDER,
      New: [2, 3],
      Negotiation: [1, 5, 6],
    })
  })

  it('[P3] held below a card in another column, it goes after that card', () => {
    expect(orderWhileOver(ORDER, 1, 5, true)?.Negotiation).toEqual([5, 1, 6])
  })

  it('[P3] held over another column itself, including an empty one, it goes last', () => {
    expect(orderWhileOver(ORDER, 1, 'Negotiation', false)?.Negotiation).toEqual([5, 6, 1])
    expect(orderWhileOver(ORDER, 1, 'Proposal', true)?.Proposal).toEqual([1])
  })

  it('[P3] held over its own column, a zone or nothing known, the order does not change', () => {
    expect(orderWhileOver(ORDER, 1, 3, false)).toBeNull()
    expect(orderWhileOver(ORDER, 1, 'New', false)).toBeNull()
    expect(orderWhileOver(ORDER, 1, won, false)).toBeNull()
    expect(orderWhileOver(ORDER, 1, 99, false)).toBeNull()
    expect(orderWhileOver(ORDER, 99, 5, false)).toBeNull()
  })

  it('[P8] a drop on Won or Lost saves that stage, with no card to go before', () => {
    const origin = { stage: 'New', nextId: 2 }
    expect(dropOf(ORDER, 1, won, origin)).toEqual({ stage: 'Won', beforeId: null })
    expect(dropOf(ORDER, 1, lost, origin)).toEqual({ stage: 'Lost', beforeId: null })
    expect(dropOf(ORDER, 1, `${ZONE_PREFIX}Somewhere`, origin)).toBeNull()
  })

  it('[P3] a drop in another column saves that stage and the card that now follows it', () => {
    // While held, the card already sits in its new place, so the drop is over the card itself.
    const held = orderWhileOver(ORDER, 1, 5, false)!
    expect(dropOf(held, 1, 1, { stage: 'New', nextId: 2 })).toEqual({
      stage: 'Negotiation',
      beforeId: 5,
    })
  })

  it('[P3] a drop last in a column saves no card to go before', () => {
    const held = orderWhileOver(ORDER, 1, 'Proposal', false)!
    expect(dropOf(held, 1, 'Proposal', { stage: 'New', nextId: 2 })).toEqual({
      stage: 'Proposal',
      beforeId: null,
    })
  })

  it('[P3] a drop lower in its own column saves its new place', () => {
    expect(dropOf(ORDER, 1, 3, { stage: 'New', nextId: 2 })).toEqual({
      stage: 'New',
      beforeId: null,
    })
    expect(dropOf(ORDER, 3, 1, { stage: 'New', nextId: null })).toEqual({
      stage: 'New',
      beforeId: 1,
    })
  })

  it('[P3] a drop back where the card started saves nothing', () => {
    expect(dropOf(ORDER, 2, 2, { stage: 'New', nextId: 3 })).toBeNull()
  })

  it('[P3] a drop on something that is not a column or card saves nothing', () => {
    expect(dropOf(ORDER, 1, 99, { stage: 'New', nextId: 2 })).toBeNull()
    expect(dropOf(ORDER, 99, 5, { stage: 'New', nextId: 2 })).toBeNull()
    expect(dropOf({ Elsewhere: [1] }, 1, 1, { stage: 'New', nextId: 2 })).toBeNull()
  })

  it('[P7] says in words where a held card is, for the screen reader', () => {
    expect(placeOf(undefined, ORDER)).toBe('nowhere')
    expect(placeOf(won, ORDER)).toBe('the Won zone')
    expect(placeOf('Proposal', ORDER)).toBe('the Proposal column')
    expect(placeOf(6, ORDER)).toBe('Negotiation, position 2')
    expect(placeOf(99, ORDER)).toBe('nowhere')
  })
})
