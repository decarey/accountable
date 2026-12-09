import { type ReactNode, useState } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import { ErrorBoundary } from './ErrorBoundary'
import { useGlobalShortcuts } from '../lib/shortcuts'
import { Sidebar } from './Sidebar'
import { ToastProvider } from './Toast'

export type ShellOverlays = {
  searchOpen: boolean
  onSearchOpenChange: (open: boolean) => void
  quickAddOpen: boolean
  onQuickAddOpenChange: (open: boolean) => void
}

/**
 * SH1 and SH2: the sidebar on the page background, and the content area beside it. It also owns
 * the shortcuts (KB1, KB2) and whether search and Quick add are open; the route table says what
 * those two are, so the shell imports no feature.
 */
export function AppShell({ overlays }: { overlays?: (state: ShellOverlays) => ReactNode }) {
  const location = useLocation()
  const [searchOpen, setSearchOpen] = useState(false)
  const [quickAddOpen, setQuickAddOpen] = useState(false)
  useGlobalShortcuts({
    search: () => setSearchOpen(true),
    'quick-add': () => setQuickAddOpen(true),
  })
  return (
    <ToastProvider>
      <div className="flex min-h-screen gap-3 p-3">
        <Sidebar onSearch={() => setSearchOpen(true)} onQuickAdd={() => setQuickAddOpen(true)} />
        <main className="min-w-0 flex-1 px-4 pt-4 pb-10">
          <ErrorBoundary resetKey={location.pathname}>
            <Outlet />
          </ErrorBoundary>
        </main>
      </div>
      {overlays?.({
        searchOpen,
        onSearchOpenChange: setSearchOpen,
        quickAddOpen,
        onQuickAddOpenChange: setQuickAddOpen,
      })}
    </ToastProvider>
  )
}
