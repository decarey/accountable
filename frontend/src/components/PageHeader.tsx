import type { ReactNode } from 'react'

/** SH2: the page title in Instrument Serif, with actions on the right of the title row. */
export function PageHeader({ title, actions }: { title: string; actions?: ReactNode }) {
  return (
    <header className="mb-6 flex items-end justify-between gap-4">
      <h1 className="font-serif text-[2.6rem] leading-none tracking-tight">{title}</h1>
      {actions ? <div className="flex items-center gap-2">{actions}</div> : null}
    </header>
  )
}
