import clsx from 'clsx'
import type { ComponentPropsWithoutRef } from 'react'

/** SH2: content sits in white rounded panels, with no outline and no single-edge border. */
export function Panel({ className, ...props }: ComponentPropsWithoutRef<'section'>) {
  return (
    <section className={clsx('rounded-panel bg-panel p-6 shadow-panel', className)} {...props} />
  )
}
