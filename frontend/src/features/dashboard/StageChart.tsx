import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { plural } from '../../lib/format'
import { formatMoney, formatMoneyAxis } from '../../lib/money'
import type { Dashboard } from './api'
import { niceTicks } from './scale'
import { ChartPanel, ChartTable, LegendItem, PanelEmpty, TooltipCard } from './ChartPanel'

type Stage = Dashboard['by_stage'][number]
type Row = Stage & { rest_cents: number }

/** The stage colours used everywhere else (T10): Cerulean, Marigold, Coral, Midnight. */
const COLOUR: Record<string, string> = {
  New: 'var(--color-cerulean)',
  Qualified: 'var(--color-marigold)',
  Proposal: 'var(--color-coral)',
  Negotiation: 'var(--color-strong)',
}

const AXIS = { fill: 'var(--color-ink-soft)', fontSize: 12 }

type LabelBox = {
  x?: number | string
  y?: number | string
  width?: number | string
  index?: number
}

/**
 * D5, AMB-7: one bar per open stage. The solid part is expected revenue, the pale part is the rest
 * of the open value, so the whole bar is what is open there. Above each bar: its value, and the
 * expected revenue.
 */
export function StageChart({ stages }: { stages: Stage[] }) {
  const rows: Row[] = stages.map((s) => ({
    ...s,
    rest_cents: s.value_cents - s.expected_revenue_cents,
  }))
  const ticks = niceTicks(Math.max(0, ...rows.map((r) => r.value_cents)))
  const empty = rows.every((r) => r.value_cents === 0)

  function top({ x = 0, y = 0, width = 0, index = 0 }: LabelBox) {
    const row = rows[index]
    if (!row || row.value_cents === 0) return null
    const cx = Number(x) + Number(width) / 2
    return (
      <g>
        <text
          x={cx}
          y={Number(y) - 20}
          textAnchor="middle"
          fontSize={12.5}
          fontWeight={600}
          fill="var(--color-ink)"
        >
          {formatMoneyAxis(row.value_cents)}
        </text>
        <text
          x={cx}
          y={Number(y) - 6}
          textAnchor="middle"
          fontSize={11}
          fill="var(--color-ink-soft)"
        >
          exp {formatMoneyAxis(row.expected_revenue_cents)}
        </text>
      </g>
    )
  }

  return (
    <ChartPanel
      title="Pipeline by stage"
      subtitle="Open value by stage, and expected revenue"
      className="col-span-2"
      delay={300}
    >
      {empty ? (
        <PanelEmpty>Nothing is open in the pipeline.</PanelEmpty>
      ) : (
        <>
          <div className="mb-1 flex gap-5">
            <LegendItem swatch={<span className="h-3 w-3 rounded-[3px] bg-midnight-soft" />}>
              Expected revenue
            </LegendItem>
            <LegendItem
              swatch={
                <span className="h-3 w-3 rounded-[3px] bg-midnight-soft opacity-(--chart-faint-opacity)" />
              }
            >
              Rest of the value
            </LegendItem>
          </div>
          <div className="min-h-[260px] flex-1">
            <ResponsiveContainer
              width="100%"
              height="100%"
              initialDimension={{ width: 420, height: 260 }}
            >
              <BarChart data={rows} margin={{ top: 34, right: 4, bottom: 0, left: 0 }}>
                <CartesianGrid vertical={false} stroke="var(--color-line)" strokeOpacity={0.7} />
                <XAxis
                  dataKey="stage"
                  tick={AXIS}
                  tickLine={false}
                  axisLine={false}
                  tickMargin={8}
                />
                <YAxis
                  ticks={ticks}
                  domain={[0, ticks[ticks.length - 1] ?? 'auto']}
                  tickFormatter={formatMoneyAxis}
                  tick={AXIS}
                  tickLine={false}
                  axisLine={false}
                  width={52}
                />
                <Tooltip
                  cursor={{ fill: 'var(--color-page)' }}
                  content={({ active, payload }) => {
                    const row = active ? (payload?.[0]?.payload as Row | undefined) : undefined
                    if (!row) return null
                    return (
                      <TooltipCard
                        title={`${row.stage}, ${plural(row.count, 'deal')}`}
                        rows={[
                          {
                            swatch: (
                              <span
                                className="h-2.5 w-2.5 rounded-[3px]"
                                style={{ background: COLOUR[row.stage] }}
                              />
                            ),
                            label: 'Open value',
                            value: formatMoney(row.value_cents),
                          },
                          {
                            swatch: <span className="h-2.5 w-2.5 rounded-[3px] bg-sea-mist" />,
                            label: 'Expected revenue',
                            value: formatMoney(row.expected_revenue_cents),
                          },
                        ]}
                      />
                    )
                  }}
                />
                <Bar
                  dataKey="expected_revenue_cents"
                  stackId="stage"
                  maxBarSize={24}
                  animationDuration={700}
                  stroke="var(--color-panel)"
                  strokeWidth={0}
                >
                  {rows.map((r) => (
                    <Cell key={r.stage} fill={COLOUR[r.stage]} />
                  ))}
                </Bar>
                <Bar
                  dataKey="rest_cents"
                  stackId="stage"
                  maxBarSize={24}
                  radius={[4, 4, 0, 0]}
                  animationDuration={700}
                >
                  {rows.map((r) => (
                    <Cell
                      key={r.stage}
                      fill={COLOUR[r.stage]}
                      fillOpacity="var(--chart-faint-opacity)"
                    />
                  ))}
                  <LabelList content={(props) => top(props as LabelBox)} />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </>
      )}
      <ChartTable
        caption="Open value and expected revenue by stage"
        head={['Stage', 'Deals', 'Open value', 'Expected revenue']}
        rows={rows.map((r) => [
          r.stage,
          r.count,
          formatMoney(r.value_cents),
          formatMoney(r.expected_revenue_cents),
        ])}
      />
    </ChartPanel>
  )
}
