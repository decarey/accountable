import * as RadixDialog from '@radix-ui/react-dialog'
import clsx from 'clsx'
import type { FormEventHandler, ReactNode } from 'react'
import { CloseIcon } from './icons'

export type DialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description?: ReactNode
  children: ReactNode
  /** Buttons along the bottom. */
  footer?: ReactNode
  width?: 'sm' | 'md'
  /** Makes the body and footer one form, so Enter in a field submits it (KB4). */
  onSubmit?: FormEventHandler<HTMLFormElement>
}

/**
 * The one dialog. Esc closes it (KB3), focus is trapped inside it and returned afterwards,
 * and it is named by its title for screen readers.
 */
export function Dialog({
  open,
  onOpenChange,
  title,
  description,
  children,
  footer,
  width = 'md',
  onSubmit,
}: DialogProps) {
  const body = (
    <>
      {children}
      {footer ? <div className="mt-6 flex justify-end gap-2">{footer}</div> : null}
    </>
  )
  return (
    <RadixDialog.Root open={open} onOpenChange={onOpenChange}>
      <RadixDialog.Portal>
        <RadixDialog.Overlay className="animate-overlay-in fixed inset-0 z-40 bg-midnight/45 backdrop-blur-[2px]" />
        <RadixDialog.Content
          onOpenAutoFocus={(event) => {
            // Start in the first field of a form, not on the Close button.
            const field = (event.currentTarget as HTMLElement).querySelector<HTMLElement>(
              'input, textarea, select',
            )
            if (field) {
              event.preventDefault()
              field.focus()
            }
          }}
          className={clsx(
            'animate-dialog-in fixed top-1/2 left-1/2 z-50 max-h-[90vh] w-[calc(100vw-2rem)] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-panel bg-panel p-7 shadow-lift focus:outline-none',
            width === 'sm' ? 'max-w-md' : 'max-w-xl',
          )}
        >
          <div className="mb-5 flex items-start justify-between gap-4">
            <div>
              <RadixDialog.Title className="font-serif text-[1.9rem] leading-tight">
                {title}
              </RadixDialog.Title>
              {description ? (
                <RadixDialog.Description className="mt-1.5 text-[0.95rem] text-midnight-soft">
                  {description}
                </RadixDialog.Description>
              ) : (
                <RadixDialog.Description className="sr-only">{title}</RadixDialog.Description>
              )}
            </div>
            <RadixDialog.Close
              aria-label="Close"
              className="-mt-1 -mr-2 grid h-9 w-9 shrink-0 place-items-center rounded-control text-midnight-soft transition-colors hover:bg-page hover:text-midnight"
            >
              <CloseIcon />
            </RadixDialog.Close>
          </div>
          {onSubmit ? (
            <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
              {body}
            </form>
          ) : (
            body
          )}
        </RadixDialog.Content>
      </RadixDialog.Portal>
    </RadixDialog.Root>
  )
}
