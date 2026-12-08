import type { ReactNode } from 'react'

/** T7: short, friendly, and with a button for the obvious next step. */
export function EmptyState({
  title,
  text,
  action,
}: {
  title: string
  text?: string
  action?: ReactNode
}) {
  return (
    <div className="animate-rise-in flex flex-col items-center gap-3 px-6 py-14 text-center">
      <p className="font-serif text-[1.7rem] leading-tight">{title}</p>
      {text ? <p className="max-w-md text-midnight-soft">{text}</p> : null}
      {action ? <div className="mt-1">{action}</div> : null}
    </div>
  )
}
