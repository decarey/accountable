/** The Accountable mark and name, for the top of the sidebar. */
export function Wordmark() {
  return (
    <div className="flex items-center gap-2.5 px-2">
      <svg width="32" height="32" viewBox="0 0 32 32" aria-hidden="true">
        <rect width="32" height="32" rx="9" fill="var(--color-midnight)" />
        <path
          d="M9 23 16 9l7 14"
          fill="none"
          stroke="var(--color-sea-green)"
          strokeWidth="3.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M12 18.5h8"
          stroke="var(--color-marigold)"
          strokeWidth="3.2"
          strokeLinecap="round"
        />
      </svg>
      <span className="text-[1.35rem] leading-none font-bold tracking-tight">Accountable</span>
    </div>
  )
}
