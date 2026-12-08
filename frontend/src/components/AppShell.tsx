import { Outlet } from 'react-router-dom'
import { Sidebar } from './Sidebar'

/** SH1 and SH2: the sidebar on the page background, and the content area beside it. */
export function AppShell() {
  return (
    <div className="flex min-h-screen gap-3 p-3">
      <Sidebar />
      <main className="min-w-0 flex-1 px-4 pt-4 pb-10">
        <Outlet />
      </main>
    </div>
  )
}
