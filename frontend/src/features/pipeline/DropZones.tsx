import { useDroppable } from '@dnd-kit/core'
import clsx from 'clsx'

export const ZONE_PREFIX = 'zone:'

function Zone({ stage }: { stage: 'Won' | 'Lost' }) {
  const { setNodeRef, isOver } = useDroppable({ id: ZONE_PREFIX + stage })
  const won = stage === 'Won'
  return (
    <div
      ref={setNodeRef}
      data-zone={stage}
      className={clsx(
        'flex h-24 flex-1 items-center justify-center rounded-panel border-2 border-dashed text-[1.05rem] font-semibold transition-colors',
        won
          ? isOver
            ? 'border-sea-green bg-sea-green text-midnight'
            : 'border-sea-green bg-sea-green/15 text-midnight'
          : isOver
            ? 'border-midnight-soft bg-midnight-soft text-white'
            : 'border-sea-mist bg-sea-mist/30 text-midnight',
      )}
    >
      Drop here to mark {stage}
    </div>
  )
}

/**
 * P4: while a card is being dragged, two zones slide in below the board. They stick to the bottom
 * of the window, so they can be reached however tall the board is.
 */
export function DropZones() {
  return (
    <div
      className="animate-zone-in sticky bottom-4 z-20 mt-4 flex gap-4"
      aria-label="Close the deal"
    >
      <Zone stage="Won" />
      <Zone stage="Lost" />
    </div>
  )
}
