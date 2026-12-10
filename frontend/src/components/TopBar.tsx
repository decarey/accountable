import type { ReactNode } from 'react'

/**
 * SH7: the bar above the content, on the page colour with no border or panel of its own. Search
 * is on the left and the user menu on the right. It stays put while the page scrolls under it.
 */
export function TopBar({ search, menu }: { search?: ReactNode; menu?: ReactNode }) {
  return (
    <header
      data-testid="top-bar"
      className="sticky top-0 z-20 -mx-4 flex items-center justify-between gap-4 bg-page px-4 pt-1 pb-3"
    >
      <div className="min-w-0 flex-1">{search}</div>
      {menu ? <div className="shrink-0">{menu}</div> : null}
    </header>
  )
}
