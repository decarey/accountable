import clsx from 'clsx'
import type { ReactNode } from 'react'

export type ChipTone =
  'cerulean' | 'marigold' | 'sea-green' | 'coral' | 'midnight' | 'raspberry' | 'grey'

// Each pairing is checked against WCAG AA in theme/tokens.test.ts (AMB-39 explains the deeper shades).
const tones: Record<ChipTone, string> = {
  cerulean: 'bg-cerulean-deep text-white',
  marigold: 'bg-marigold text-midnight',
  'sea-green': 'bg-sea-green text-midnight',
  coral: 'bg-coral text-midnight',
  midnight: 'bg-midnight text-white',
  raspberry: 'bg-raspberry-deep text-white',
  grey: 'bg-sea-mist text-midnight',
}

/** A small coloured label, for statuses, stages and markers (T10). */
export function Chip({ tone, children }: { tone: ChipTone; children: ReactNode }) {
  return (
    <span
      className={clsx(
        'inline-flex items-center rounded-full px-2.5 py-0.5 text-[0.76rem] leading-5 font-semibold whitespace-nowrap',
        tones[tone],
      )}
    >
      {children}
    </span>
  )
}
