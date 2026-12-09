import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { formatNumber, plural } from '../../lib/format'
import { formatMoney, formatMoneyAxis } from '../../lib/money'
import type { Dashboard } from './api'
import { niceTicks } from './scale'
import { ChartPanel, ChartTable, LegendItem, PanelEmpty, TooltipCard } from './ChartPanel'

type Month = Dashboard['won_by_month'][number]

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const LONG = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
]

/** `2026-03` as `Mar`, and as `March 2026` for the tooltip. */
const shortMonth = (key: string) => MONTHS[Number(key.slice(5, 7)) - 1] ?? key
const longMonth = (key: string) => `${LONG[Number(key.slice(5, 7)) - 1]} ${key.slice(0, 4)}`

const AXIS = { fill: 'var(--color-ink-soft)', fontSize: 12 }

/**
 * D3: revenue won in each of the last 12 months as bars, with the number of deals won as a line.
 * The spec asks for the count on a second axis, so the right-hand axis is named and the legend says
 * which is which (AMB-61).
 */
export function WonByMonthChart({ months }: { months: Month[] }) {
  const total = months.reduce((sum, m) => sum + m.count, 0)
  const last = months[months.length - 1]
  const valueTicks = niceTicks(Math.max(0, ...months.map((m) => m.value_cents)))
  return (
    <ChartPanel
      title="Won by month"
      subtitle="Revenue from deals won, and how many, over the last 12 months"
      className="col-span-3"
      delay={200}
      aside={
        <div className="flex flex-col items-end gap-1">
          <LegendItem swatch={<span className="h-3 w-3 rounded-[3px] bg-sea-green" />}>
            Revenue won (left)
          </LegendItem>
          <LegendItem
            swatch={
              <span className="relative h-0.5 w-4 bg-ink">
                <span className="absolute top-1/2 left-1/2 h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-ink ring-2 ring-panel" />
              </span>
            }
          >
            Deals won (right)
          </LegendItem>
        </div>
      }
    >
      {total === 0 ? (
        <PanelEmpty>No deals won in the last 12 months yet.</PanelEmpty>
      ) : (
        <>
          <div className="min-h-[290px] flex-1">
            <ResponsiveContainer
              width="100%"
              height="100%"
              initialDimension={{ width: 640, height: 290 }}
            >
              <ComposedChart data={months} margin={{ top: 8, right: 4, bottom: 0, left: 0 }}>
                <CartesianGrid vertical={false} stroke="var(--color-line)" strokeOpacity={0.7} />
                <XAxis
                  dataKey="month"
                  tickFormatter={shortMonth}
                  tick={AXIS}
                  tickLine={false}
                  axisLine={false}
                  tickMargin={8}
                />
                <YAxis
                  yAxisId="value"
                  ticks={valueTicks}
                  domain={[0, valueTicks[valueTicks.length - 1] ?? 'auto']}
                  tickFormatter={formatMoneyAxis}
                  tick={AXIS}
                  tickLine={false}
                  axisLine={false}
                  width={52}
                />
                <YAxis
                  yAxisId="count"
                  orientation="right"
                  allowDecimals={false}
                  tickFormatter={formatNumber}
                  tick={AXIS}
                  tickLine={false}
                  axisLine={false}
                  width={28}
                />
                <Tooltip
                  cursor={{ fill: 'var(--color-page)' }}
                  content={({ active, payload }) => {
                    const month = active ? (payload?.[0]?.payload as Month | undefined) : undefined
                    if (!month) return null
                    return (
                      <TooltipCard
                        title={longMonth(month.month)}
                        rows={[
                          {
                            swatch: <span className="h-2.5 w-2.5 rounded-[3px] bg-sea-green" />,
                            label: 'Revenue won',
                            value: formatMoney(month.value_cents),
                          },
                          {
                            swatch: <span className="h-2.5 w-2.5 rounded-full bg-sea-mist" />,
                            label: 'Deals won',
                            value: formatNumber(month.count),
                          },
                        ]}
                      />
                    )
                  }}
                />
                <Bar
                  yAxisId="value"
                  dataKey="value_cents"
                  name="Revenue won"
                  fill="var(--color-sea-green)"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={24}
                  animationDuration={700}
                />
                <Line
                  yAxisId="count"
                  dataKey="count"
                  name="Deals won"
                  type="linear"
                  stroke="var(--color-ink)"
                  strokeWidth={2}
                  strokeLinecap="round"
                  dot={{
                    r: 4,
                    fill: 'var(--color-ink)',
                    stroke: 'var(--color-panel)',
                    strokeWidth: 2,
                  }}
                  activeDot={{
                    r: 5,
                    fill: 'var(--color-ink)',
                    stroke: 'var(--color-panel)',
                    strokeWidth: 2,
                  }}
                  animationDuration={900}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
          <p className="mt-2 text-[0.84rem] text-ink-soft">
            This month so far: {last ? formatMoney(last.value_cents) : '$0'} from{' '}
            {plural(last?.count ?? 0, 'deal')}.
          </p>
        </>
      )}
      <ChartTable
        caption="Revenue and deals won by month"
        head={['Month', 'Revenue won', 'Deals won']}
        rows={months.map((m) => [longMonth(m.month), formatMoney(m.value_cents), m.count])}
      />
    </ChartPanel>
  )
}
