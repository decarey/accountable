import * as RadixToast from '@radix-ui/react-toast'
import clsx from 'clsx'
import { createContext, type ReactNode, useCallback, useContext, useMemo, useState } from 'react'
import { AlertIcon, CheckIcon, CloseIcon } from './icons'

type ToastKind = 'success' | 'error'
type ToastItem = {
  id: number
  kind: ToastKind
  title: string
  action?: { label: string; onClick: () => void }
}

type ToastApi = {
  /** R8: a short confirmation after every save. */
  success: (title: string, action?: ToastItem['action']) => void
  error: (title: string) => void
}

const ToastContext = createContext<ToastApi | null>(null)

let nextId = 1

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([])

  const add = useCallback((kind: ToastKind, title: string, action?: ToastItem['action']) => {
    setItems((current) => [...current.slice(-2), { id: nextId++, kind, title, action }])
  }, [])

  const api = useMemo<ToastApi>(
    () => ({
      success: (title, action) => add('success', title, action),
      error: (title) => add('error', title),
    }),
    [add],
  )

  return (
    <ToastContext.Provider value={api}>
      <RadixToast.Provider swipeDirection="right" duration={4000} label="Notifications">
        {children}
        {items.map((item) => (
          <RadixToast.Root
            key={item.id}
            duration={item.action ? 8000 : item.kind === 'error' ? 7000 : 4000}
            onOpenChange={(open) => {
              if (!open) setItems((current) => current.filter((t) => t.id !== item.id))
            }}
            className="animate-toast-in data-[state=closed]:animate-toast-out flex items-center gap-3 rounded-panel bg-strong py-3 pr-2 pl-4 text-white shadow-lift"
          >
            {item.kind === 'success' ? (
              <CheckIcon className="h-5 w-5 shrink-0 text-sea-green-on-strong" />
            ) : (
              <AlertIcon className="h-5 w-5 shrink-0 text-coral-on-strong" />
            )}
            <RadixToast.Title className="flex-1 text-[0.93rem] font-medium">
              {item.title}
            </RadixToast.Title>
            {item.action ? (
              <RadixToast.Action
                altText={item.action.label}
                onClick={item.action.onClick}
                className="rounded-control px-3 py-1.5 text-[0.9rem] font-semibold text-sea-green-on-strong transition-colors hover:bg-white/10"
              >
                {item.action.label}
              </RadixToast.Action>
            ) : null}
            <RadixToast.Close
              aria-label="Dismiss"
              className={clsx(
                'grid h-8 w-8 shrink-0 place-items-center rounded-control text-sea-mist transition-colors hover:bg-white/10 hover:text-white',
              )}
            >
              <CloseIcon className="h-4 w-4" />
            </RadixToast.Close>
          </RadixToast.Root>
        ))}
        <RadixToast.Viewport className="fixed right-5 bottom-5 z-[60] flex w-96 max-w-[calc(100vw-2.5rem)] flex-col gap-2 outline-none" />
      </RadixToast.Provider>
    </ToastContext.Provider>
  )
}

export function useToast(): ToastApi {
  const api = useContext(ToastContext)
  if (!api) throw new Error('useToast must be used inside a ToastProvider')
  return api
}
