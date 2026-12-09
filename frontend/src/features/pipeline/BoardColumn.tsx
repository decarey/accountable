import { useDroppable } from '@dnd-kit/core'
import { SortableContext, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import clsx from 'clsx'
import { type KeyboardEvent, useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { Button } from '../../components/Button'
import { PlusIcon } from '../../components/icons'
import { formatMoney } from '../../lib/money'
import { routes } from '../../lib/routes'
import { type Stage, stageTone } from '../deals'
import type { Card, Column } from './board'
import { DealCardView } from './DealCard'

const dot: Record<string, string> = {
  cerulean: 'bg-cerulean-deep',
  marigold: 'bg-marigold',
  coral: 'bg-coral',
  midnight: 'bg-midnight',
}

function SortableCard({ deal }: { deal: Card }) {
  const navigate = useNavigate()
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: deal.id,
  })
  const droppedAt = useRef(0)

  // A drop must not also count as a click that opens the deal: note when the drag ended.
  useEffect(() => {
    if (!isDragging) return
    return () => {
      droppedAt.current = Date.now()
    }
  }, [isDragging])

  function open() {
    if (Date.now() - droppedAt.current > 250) void navigate(routes.deal(deal.id))
  }

  return (
    // The list item stays a plain list item; the button the drag library describes is inside it.
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className="list-none"
    >
      {/* dnd-kit's attributes make this a button with a Tab stop; these say so where the linter can see it. */}
      <div
        {...attributes}
        {...listeners}
        role="button"
        tabIndex={0}
        onClick={open}
        onKeyDown={(event: KeyboardEvent) => {
          // Space picks the card up (dnd-kit). Enter opens the deal.
          if (event.key === 'Enter') {
            event.preventDefault()
            open()
          } else listeners?.onKeyDown?.(event)
        }}
        className="touch-none rounded-control focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cerulean"
      >
        <DealCardView deal={deal} placeholder={isDragging} />
      </div>
    </li>
  )
}

/** P1, P5, P6: one open stage: its name and figures, its cards, and Add deal at the foot. */
export function BoardColumn({
  column,
  ids,
  cards,
  onAdd,
}: {
  column: Column
  /** The order the cards are in right now, which differs from the saved order mid-drag. */
  ids: number[]
  cards: Map<number, Card>
  onAdd: (stage: Stage) => void
}) {
  const { setNodeRef, isOver } = useDroppable({ id: column.stage })
  const stage = column.stage as Stage
  const shown = ids.map((id) => cards.get(id)).filter((card): card is Card => card !== undefined)
  const tone = stageTone[stage] ?? 'grey'

  return (
    <section
      aria-label={column.stage}
      className="flex min-w-[15rem] flex-col rounded-panel bg-panel p-4 shadow-panel"
    >
      <header className="mb-3">
        <h2 className="flex items-center gap-2 text-[1.05rem] font-semibold">
          <span aria-hidden="true" className={clsx('h-2.5 w-2.5 rounded-full', dot[tone])} />
          {column.stage}
          <span className="rounded-full bg-page px-2 text-[0.82rem] font-medium text-midnight-soft">
            {column.count}
          </span>
        </h2>
        <dl className="mt-1.5 flex flex-col gap-0.5 text-[0.85rem]">
          <div className="flex justify-between gap-2">
            <dt className="text-midnight-soft">Value</dt>
            <dd className="font-semibold">{formatMoney(column.value_cents)}</dd>
          </div>
          <div className="flex justify-between gap-2">
            <dt className="text-midnight-soft">Expected</dt>
            <dd className="font-semibold">{formatMoney(column.expected_revenue_cents)}</dd>
          </div>
        </dl>
      </header>
      <SortableContext items={ids} strategy={verticalListSortingStrategy}>
        <ul
          ref={setNodeRef}
          aria-label={`${column.stage} deals`}
          className={clsx(
            'flex min-h-24 flex-1 flex-col gap-2 rounded-control p-1 transition-colors',
            isOver && 'bg-sea-mist/30',
          )}
        >
          {shown.map((deal) => (
            <SortableCard key={deal.id} deal={deal} />
          ))}
          {shown.length === 0 ? (
            <li className="list-none px-2 py-6 text-center text-[0.92rem] text-midnight-soft">
              Nothing in {column.stage} yet.
            </li>
          ) : null}
        </ul>
      </SortableContext>
      <Button className="mt-3" icon={PlusIcon} onClick={() => onAdd(stage)}>
        Add deal
      </Button>
    </section>
  )
}
