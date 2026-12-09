import clsx from 'clsx'
import { formatNumber, plural } from '../../lib/format'
import { formatMoney } from '../../lib/money'
import type { Stage } from '../deals'
import type { Dashboard } from './api'
import { ChartPanel, ChartTable, PanelEmpty } from './ChartPanel'

type Band = Dashboard['funnel'][number]

const fill: Record<string, string> = {
  New: 'bg-cerulean',
  Qualified: 'bg-marigold',
  Proposal: 'bg-coral',
  Negotiation: 'bg-midnight',
  Won: 'bg-sea-green',
}

/**
 * D4, AMB-5: one band per stage, as wide as the value that has reached it. A deal counts at every
 * stage it got to, so the bands only narrow. Hover (or focus) a band for how many deals and how
 * much of the first band that is.
 */
export function FunnelChart({ bands }: { bands: Band[] }) {
  const top = Math.max(1, ...bands.map((b) => b.value_cents))
  const first = bands[0]?.value_cents ?? 0
  return (
    <ChartPanel
      title="Pipeline funnel"
      subtitle="Value that has reached each stage or gone beyond it"
      className="col-span-2"
      delay={250}
    >
      {first === 0 ? (
        <PanelEmpty>No deals yet, so there is no funnel.</PanelEmpty>
      ) : (
        <ul className="flex flex-1 flex-col justify-center gap-[2px]">
          {bands.map((band) => {
            const share = first === 0 ? 0 : Math.round((band.value_cents / first) * 100)
            return (
              <li key={band.stage}>
                {/* A button so the band is a Tab stop, and focus shows its detail like hover (D4). */}
                <button
                  type="button"
                  aria-label={`${band.stage}: ${formatMoney(band.value_cents)}, ${plural(band.count, 'deal')}`}
                  className="group relative grid w-full grid-cols-[6.5rem_1fr_6.5rem] items-center gap-3 rounded-control py-1.5 text-left hover:bg-page focus-visible:bg-page"
                >
                  <span className="text-[0.9rem] font-medium">{band.stage}</span>
                  <span className="flex justify-center">
                    <span
                      className={clsx(
                        'block h-11 rounded-[4px] transition-[width] duration-700 ease-out',
                        fill[band.stage] ?? 'bg-sea-mist',
                      )}
                      style={{ width: `${Math.max(6, (band.value_cents / top) * 100)}%` }}
                    />
                  </span>
                  <span className="text-right text-[0.9rem] font-semibold tabular-nums">
                    {formatMoney(band.value_cents)}
                  </span>
                  <span
                    role="presentation"
                    className="pointer-events-none absolute -top-9 left-1/2 z-10 -translate-x-1/2 rounded-control bg-midnight px-3 py-1.5 text-[0.82rem] whitespace-nowrap text-white opacity-0 shadow-lift transition-opacity group-focus-visible:opacity-100 group-hover:opacity-100"
                  >
                    {plural(band.count, 'deal')} · {share}% of {bands[0]?.stage as Stage} by value
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      )}
      <ChartTable
        caption="Value that reached each stage"
        head={['Stage', 'Value', 'Deals']}
        rows={bands.map((b) => [b.stage, formatMoney(b.value_cents), formatNumber(b.count)])}
      />
    </ChartPanel>
  )
}
