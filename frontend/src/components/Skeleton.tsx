import clsx from 'clsx'

/** R8: a loading placeholder, never a spinner. */
export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden="true" className={clsx('animate-shimmer rounded-md', className)} />
}
