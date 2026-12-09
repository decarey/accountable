import { Panel } from './Panel'

/** Holds a section's place until its phase is built. */
export function ComingSoon({ what }: { what: string }) {
  return (
    <Panel className="flex min-h-64 flex-col items-start justify-center gap-2">
      <p className="font-serif text-3xl">Nothing here yet.</p>
      <p className="max-w-prose text-midnight-soft">{what} is not built yet.</p>
    </Panel>
  )
}
