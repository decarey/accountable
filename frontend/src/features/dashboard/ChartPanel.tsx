import type { ReactNode } from 'react'
import { Panel } from '../../components/Panel'

/** The frame every dashboard panel shares: a title, a one-line subtitle and what goes inside. */
export function ChartPanel({
  title,
  subtitle,
  children,
  className,
  delay = 0,
  aside,
}: {
  title: string
  subtitle?: string
  children: ReactNode
  className?: string
  delay?: number
  aside?: ReactNode
}) {
  return (
    <Panel
      aria-label={title}
      className={`animate-rise-in flex flex-col ${className ?? ''}`}
      style={{ animationDelay: `${delay}ms` }}
    >
      <div className="mb-4 flex items-start justify-between gap-4">
        <div>
          <h2 className="text-[1.05rem] leading-tight font-semibold">{title}</h2>
          {subtitle ? <p className="mt-0.5 text-[0.86rem] text-midnight-soft">{subtitle}</p> : null}
        </div>
        {aside}
      </div>
      {children}
    </Panel>
  )
}

/** D8: every panel has a one-line empty state. */
export function PanelEmpty({ children }: { children: ReactNode }) {
  return (
    <p className="grid flex-1 place-items-center rounded-control bg-page/70 px-4 py-10 text-center text-midnight-soft">
      {children}
    </p>
  )
}

/** A swatch and a name, for a chart legend. */
export function LegendItem({ swatch, children }: { swatch: ReactNode; children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-2 text-[0.84rem] text-midnight-soft">
      {swatch}
      {children}
    </span>
  )
}

/** The chart's numbers as a table for screen readers: the chart itself is a picture. */
export function ChartTable({
  caption,
  head,
  rows,
}: {
  caption: string
  head: string[]
  rows: (string | number)[][]
}) {
  return (
    <table className="sr-only">
      <caption>{caption}</caption>
      <thead>
        <tr>
          {head.map((h) => (
            <th key={h} scope="col">
              {h}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={String(row[0])}>
            {row.map((cell, index) => (
              <td key={head[index]}>{cell}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  )
}

/** The hover card every chart shares. */
export function TooltipCard({
  title,
  rows,
}: {
  title: string
  rows: { swatch: ReactNode; label: string; value: string }[]
}) {
  return (
    <div className="rounded-control bg-midnight px-3.5 py-2.5 text-[0.85rem] text-white shadow-lift">
      <p className="mb-1 font-semibold">{title}</p>
      {rows.map((row) => (
        <p key={row.label} className="flex items-center gap-2 text-sea-mist">
          {row.swatch}
          <span>{row.label}</span>
          <span className="ml-auto pl-4 font-semibold text-white tabular-nums">{row.value}</span>
        </p>
      ))}
    </div>
  )
}
