import type { ReactNode } from 'react'

/** T7: short, friendly, and with a button for the obvious next step. */
export function EmptyState({
  title,
  text,
  action,
  compact = false,
}: {
  title: string
  text?: string
  action?: ReactNode
  compact?: boolean
}) {
  return (
    <div
      className={`animate-rise-in flex flex-col items-center gap-3 px-6 text-center ${compact ? 'py-6' : 'py-14'}`}
    >
      <p className={`font-serif leading-tight ${compact ? 'text-[1.3rem]' : 'text-[1.7rem]'}`}>
        {title}
      </p>
      {text ? <p className="max-w-md text-midnight-soft">{text}</p> : null}
      {action ? <div className="mt-1">{action}</div> : null}
    </div>
  )
}
