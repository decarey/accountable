import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Panel } from '../../components/Panel'
import { plural } from '../../lib/format'
import { formatMoney } from '../../lib/money'
import { routes } from '../../lib/routes'
import type { Dashboard } from './api'

function Figure({
  label,
  value,
  note,
  delay,
}: {
  label: string
  value: ReactNode
  note: ReactNode
  delay: number
}) {
  return (
    <Panel
      aria-label={label}
      className="animate-rise-in flex flex-col gap-1.5 !p-5"
      style={{ animationDelay: `${delay}ms` }}
    >
      <p className="text-[0.74rem] font-semibold tracking-wide text-midnight-soft uppercase">
        {label}
      </p>
      <p className="text-[1.9rem] leading-tight font-semibold tracking-tight tabular-nums">
        {value}
      </p>
      <p className="text-[0.86rem] text-midnight-soft">{note}</p>
    </Panel>
  )
}

/** D2: open pipeline value, expected revenue, won this month and deals running late. */
export function Figures({ figures }: { figures: Dashboard['figures'] }) {
  const won = figures.won_this_month
  return (
    <div className="grid grid-cols-4 gap-4">
      <Figure
        label="Open pipeline value"
        value={formatMoney(figures.open_value_cents)}
        note="Deals in New to Negotiation"
        delay={0}
      />
      <Figure
        label="Expected revenue"
        value={formatMoney(figures.expected_revenue_cents)}
        note="Each deal's value times its chance of closing"
        delay={50}
      />
      <Figure
        label="Won this month"
        value={formatMoney(won.value_cents)}
        note={plural(won.count, 'deal')}
        delay={100}
      />
      <Figure
        label="Deals running late"
        value={
          <Link
            to={routes.deals({ late: 'true' })}
            className="rounded-control transition-colors hover:text-raspberry-deep focus-visible:outline-2"
          >
            {figures.late_count}
          </Link>
        }
        note={
          figures.late_count === 0 ? (
            'Nothing is past its close date'
          ) : (
            <Link
              to={routes.deals({ late: 'true' })}
              className="text-cerulean-deep hover:underline"
            >
              See {figures.late_count === 1 ? 'it' : 'them'} in Deals
            </Link>
          )
        }
        delay={150}
      />
    </div>
  )
}
