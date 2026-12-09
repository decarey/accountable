import clsx from 'clsx'
import { formatDate } from '../../lib/dates'
import { formatMoney } from '../../lib/money'
import { LateMarker } from '../deals'
import type { Card } from './board'

/** P2: name, organization, value, probability, close date, and a Late marker when it is late. */
export function DealCardView({
  deal,
  dragging = false,
  placeholder = false,
}: {
  deal: Card
  /** The copy that follows the pointer while a card is being dragged. */
  dragging?: boolean
  /** The card's own spot while it is being dragged: shows where it will land. */
  placeholder?: boolean
}) {
  return (
    <div
      className={clsx(
        'flex flex-col gap-1.5 rounded-control bg-page px-3.5 py-3 text-left transition-shadow',
        dragging && 'cursor-grabbing shadow-lift ring-2 ring-cerulean',
        !dragging && !placeholder && 'cursor-grab hover:shadow-panel',
        placeholder && 'opacity-40',
      )}
    >
      <span className="font-semibold break-words">{deal.name}</span>
      {deal.organization ? (
        <span className="text-[0.85rem] break-words text-midnight-soft">
          {deal.organization.name}
        </span>
      ) : null}
      <span className="flex items-baseline justify-between gap-2 text-[0.9rem]">
        <span className="font-semibold">{formatMoney(deal.value_cents)}</span>
        <span className="text-midnight-soft">{deal.probability}%</span>
      </span>
      {deal.close_date ? (
        <span className="flex flex-wrap items-center gap-2 text-[0.82rem]">
          <span className={deal.is_late ? 'font-medium text-raspberry-deep' : 'text-midnight-soft'}>
            {formatDate(deal.close_date)}
          </span>
          {deal.is_late ? <LateMarker /> : null}
        </span>
      ) : null}
    </div>
  )
}
