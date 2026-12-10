import { type ReactNode, useState } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import { ErrorBoundary } from './ErrorBoundary'
import { focusSearch, useGlobalShortcuts } from '../lib/shortcuts'
import { useTheme } from '../lib/theme'
import { Sidebar } from './Sidebar'
import { ToastProvider } from './Toast'
import { TopBar } from './TopBar'
import { type Account, UserMenu } from './UserMenu'

export type ShellOverlays = {
  quickAddOpen: boolean
  onQuickAddOpenChange: (open: boolean) => void
}

/**
 * SH1, SH2, SH7 and SH8: the sidebar on the page background, and the top bar, with search and the
 * user menu, above the content beside it. It also owns the shortcuts (KB1, KB2, KB7), the light or dark mode (SH6) and whether Quick add
 * is open; the route table says what search and Quick add are, so the shell imports no feature.
 */
export function AppShell({
  search,
  account,
  overlays,
}: {
  search?: ReactNode
  /** Who is signed in, and how to sign out, for the user menu (SH8). */
  account?: Account & { signOut: () => void }
  overlays?: (state: ShellOverlays) => ReactNode
}) {
  const location = useLocation()
  const [quickAddOpen, setQuickAddOpen] = useState(false)
  const theme = useTheme()
  useGlobalShortcuts({
    search: () => focusSearch(),
    'quick-add': () => setQuickAddOpen(true),
    theme: theme.toggle,
  })
  return (
    <ToastProvider>
      <div className="flex min-h-screen gap-3 p-3">
        <Sidebar onQuickAdd={() => setQuickAddOpen(true)} />
        <main className="min-w-0 flex-1 px-4 pb-10">
          <TopBar
            search={search}
            menu={
              account ? (
                <UserMenu
                  account={account}
                  theme={theme.choice}
                  onThemeChange={theme.choose}
                  onSignOut={account.signOut}
                />
              ) : null
            }
          />
          <ErrorBoundary resetKey={location.pathname}>
            <Outlet />
          </ErrorBoundary>
        </main>
      </div>
      {overlays?.({
        quickAddOpen,
        onQuickAddOpenChange: setQuickAddOpen,
      })}
    </ToastProvider>
  )
}
