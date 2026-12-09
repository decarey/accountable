import {
  type CollisionDetection,
  DndContext,
  type DragEndEvent,
  type DragOverEvent,
  DragOverlay,
  type DragStartEvent,
  KeyboardSensor,
  MeasuringStrategy,
  PointerSensor,
  closestCenter,
  getFirstCollision,
  pointerWithin,
  rectIntersection,
  useSensor,
  useSensors,
} from '@dnd-kit/core'
import { sortableKeyboardCoordinates } from '@dnd-kit/sortable'
import { useEffect, useMemo, useRef, useState } from 'react'
import { ApiError, messageOf } from '../../api/errors'
import { Button } from '../../components/Button'
import { ErrorState } from '../../components/ErrorState'
import { PlusIcon } from '../../components/icons'
import { PageHeader } from '../../components/PageHeader'
import { Panel } from '../../components/Panel'
import { Skeleton } from '../../components/Skeleton'
import { useToast } from '../../components/Toast'
import { formatMoney } from '../../lib/money'
import { DealFormDialog, type Stage, isStage } from '../deals'
import { useMoveDeal, usePipeline } from './api'
import { BoardColumn } from './BoardColumn'
import { type Board, type Card, idsByStage, nextSibling } from './board'
import { DealCardView } from './DealCard'
import { type Origin, dropOf, orderWhileOver, placeOf } from './drag'
import { DropZones, ZONE_PREFIX } from './DropZones'

/** P1: the whole board's figures, above the columns. */
function Totals({ board }: { board: Board }) {
  const figures = [
    { label: 'Open deals', value: String(board.totals.count) },
    { label: 'Total value', value: formatMoney(board.totals.value_cents) },
    { label: 'Expected revenue', value: formatMoney(board.totals.expected_revenue_cents) },
  ]
  return (
    <Panel aria-label="Board totals" className="mb-4 !py-4">
      <dl className="flex flex-wrap gap-x-12 gap-y-2">
        {figures.map((figure) => (
          <div key={figure.label}>
            <dt className="text-[0.8rem] font-semibold tracking-wide text-midnight-soft uppercase">
              {figure.label}
            </dt>
            <dd className="text-[1.5rem] leading-tight font-semibold">{figure.value}</dd>
          </div>
        ))}
      </dl>
    </Panel>
  )
}

function BoardSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading the pipeline">
      <Skeleton className="mb-4 h-20 rounded-panel" />
      <div className="grid grid-cols-4 gap-4">
        {[0, 1, 2, 3].map((n) => (
          <Skeleton key={n} className="h-96 rounded-panel" />
        ))}
      </div>
    </div>
  )
}

/** P1 to P8: the board. Cards drag between and within columns, and onto Won and Lost. */
export function PipelineScreen() {
  const query = usePipeline()
  const move = useMoveDeal()
  const toast = useToast()
  const [adding, setAdding] = useState<Stage | null>(null)
  // While a card is held, the order it would have if dropped now. Otherwise the saved order.
  const [held, setHeld] = useState<Record<string, number[]> | null>(null)
  const [activeId, setActiveId] = useState<number | null>(null)
  const origin = useRef<Origin | null>(null)
  const lastOverId = useRef<string | number | null>(null)
  const recentlyMoved = useRef(false)

  const board = query.data
  const cards = useMemo(() => {
    const map = new Map<number, Card>()
    for (const column of board?.columns ?? [])
      for (const deal of column.deals) map.set(deal.id, deal)
    return map
  }, [board])
  const saved = useMemo(() => (board ? idsByStage(board) : {}), [board])
  const ids = held ?? saved

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      recentlyMoved.current = false
    })
    return () => cancelAnimationFrame(frame)
  }, [held])

  const sensors = useSensors(
    // P2: a click still opens the card, because a drag only starts after 5px of movement.
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    // P7: Space picks up and drops, the arrow keys move, Escape cancels.
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
      keyboardCodes: { start: ['Space'], cancel: ['Escape'], end: ['Space'] },
    }),
  )

  // The usual dnd-kit approach for several lists: over a zone, the zone; over a column that has
  // cards, the nearest card; over an empty column, the column. While a card has only just crossed
  // into another column the layout is still settling, so the last answer is kept (otherwise the
  // card can flip between two columns).
  const collisionDetection: CollisionDetection = (args) => {
    // A pointer drag follows the pointer, so the gap between two columns is over neither. A
    // keyboard drag has no pointer, so it goes by the card's own rectangle.
    const hits = args.pointerCoordinates ? pointerWithin(args) : rectIntersection(args)
    const zone = hits.find((hit) => String(hit.id).startsWith(ZONE_PREFIX))
    if (zone) {
      lastOverId.current = zone.id
      return [zone]
    }
    let overId = getFirstCollision(hits, 'id')
    if (overId !== null && overId !== undefined) {
      if (typeof overId === 'string' && overId in ids) {
        const inside = ids[overId] ?? []
        if (inside.length > 0) {
          const nearest = closestCenter({
            ...args,
            droppableContainers: args.droppableContainers.filter((c) =>
              inside.includes(Number(c.id)),
            ),
          })
          overId = nearest[0]?.id ?? overId
        }
      }
      lastOverId.current = overId
      return [{ id: overId }]
    }
    if (recentlyMoved.current && activeId !== null) lastOverId.current = activeId
    return lastOverId.current === null ? [] : [{ id: lastOverId.current }]
  }

  function onDragStart(event: DragStartEvent) {
    const id = Number(event.active.id)
    setActiveId(id)
    setHeld(saved)
    origin.current = board ? nextSibling(board, id) : null
    lastOverId.current = null
  }

  function onDragOver({ active, over }: DragOverEvent) {
    if (!over) return
    const translated = active.rect.current.translated
    const below = translated ? translated.top > over.rect.top + over.rect.height : false
    const next = orderWhileOver(held ?? saved, active.id, over.id, below)
    if (!next) return
    recentlyMoved.current = true
    setHeld(next)
  }

  function drop(dealId: number, stage: Stage, beforeId: number | null, from: Origin) {
    const deal = cards.get(dealId)
    const closing = stage === 'Won' || stage === 'Lost'
    move({ dealId, stage, beforeId }).then(
      () => {
        if (!closing) return
        // P4, AMB-14: Undo is a move back, in front of the card that followed it.
        toast.success(`Marked ${deal?.name ?? 'the deal'} ${stage}.`, {
          label: 'Undo',
          onClick: () => void undo(dealId, from),
        })
      },
      () => toast.error("Couldn't move that deal. Try again."),
    )
  }

  async function undo(dealId: number, from: Origin) {
    if (!isStage(from.stage)) return
    const stage = from.stage
    try {
      try {
        await move({ dealId, stage, beforeId: from.nextId })
      } catch (error) {
        // The card that followed it has since moved on: put the deal last instead.
        if (error instanceof ApiError && error.fields.before_id) {
          await move({ dealId, stage, beforeId: null })
        } else throw error
      }
    } catch (error) {
      toast.error(messageOf(error))
    }
  }

  function onDragEnd({ active, over }: DragEndEvent) {
    const order = held ?? saved
    const from = origin.current
    setActiveId(null)
    setHeld(null)
    origin.current = null
    if (!over || !from) return
    const target = dropOf(order, active.id, over.id, from)
    if (target) drop(Number(active.id), target.stage, target.beforeId, from)
  }

  const where = (id: string | number | undefined) => placeOf(id, held ?? saved)
  const nameOf = (id: string | number) => cards.get(Number(id))?.name ?? 'the deal'
  const announcements = {
    onDragStart: ({ active }: { active: { id: string | number } }) =>
      `Picked up ${nameOf(active.id)}.`,
    onDragOver: ({
      active,
      over,
    }: {
      active: { id: string | number }
      over: { id: string | number } | null
    }) => `${nameOf(active.id)} is over ${where(over?.id)}.`,
    onDragEnd: ({
      active,
      over,
    }: {
      active: { id: string | number }
      over: { id: string | number } | null
    }) =>
      over
        ? `Dropped ${nameOf(active.id)} at ${where(over.id)}.`
        : `${nameOf(active.id)} was put back.`,
    onDragCancel: ({ active }: { active: { id: string | number } }) =>
      `Cancelled. ${nameOf(active.id)} stays where it was.`,
  }

  function onDragCancel() {
    setActiveId(null)
    setHeld(null)
    origin.current = null
  }

  const active = activeId === null ? undefined : cards.get(activeId)

  return (
    <>
      <PageHeader
        title="Pipeline"
        actions={
          <Button variant="primary" icon={PlusIcon} onClick={() => setAdding('New')}>
            Add deal
          </Button>
        }
      />
      {query.isPending ? (
        <BoardSkeleton />
      ) : query.isError || !board ? (
        <Panel>
          <ErrorState message="The pipeline didn't load." onRetry={() => void query.refetch()} />
        </Panel>
      ) : (
        <DndContext
          sensors={sensors}
          collisionDetection={collisionDetection}
          // The columns change height as a card crosses between them, so measure them again.
          measuring={{ droppable: { strategy: MeasuringStrategy.Always } }}
          onDragStart={onDragStart}
          onDragOver={onDragOver}
          onDragEnd={onDragEnd}
          onDragCancel={onDragCancel}
          accessibility={{
            announcements,
            screenReaderInstructions: {
              draggable:
                'Press Space to pick up this deal. Use the arrow keys to move it, and Space to drop it. Press Escape to cancel.',
            },
          }}
        >
          <Totals board={board} />
          <div className="grid grid-cols-4 gap-4 overflow-x-auto pb-2">
            {board.columns.map((column) => (
              <BoardColumn
                key={column.stage}
                column={column}
                ids={ids[column.stage] ?? []}
                cards={cards}
                onAdd={setAdding}
              />
            ))}
          </div>
          {activeId !== null ? <DropZones /> : null}
          <DragOverlay dropAnimation={{ duration: 180 }}>
            {active ? <DealCardView deal={active} dragging /> : null}
          </DragOverlay>
        </DndContext>
      )}
      <DealFormDialog
        open={adding !== null}
        onOpenChange={(open) => {
          if (!open) setAdding(null)
        }}
        fixedStage={adding && adding !== 'New' ? adding : undefined}
      />
    </>
  )
}
