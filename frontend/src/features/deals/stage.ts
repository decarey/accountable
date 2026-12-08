import type { ChipTone } from '../../components/Chip'
import type { FilterOption } from '../../components/SegmentedFilter'

export const STAGES = ['New', 'Qualified', 'Proposal', 'Negotiation', 'Won', 'Lost'] as const
export type Stage = (typeof STAGES)[number]

export const OPEN_STAGES: readonly Stage[] = ['New', 'Qualified', 'Proposal', 'Negotiation']

/** T10: New Cerulean, Qualified Marigold, Proposal Coral, Negotiation Midnight, Won Sea Green, Lost grey. */
export const stageTone: Record<Stage, ChipTone> = {
  New: 'cerulean',
  Qualified: 'marigold',
  Proposal: 'coral',
  Negotiation: 'midnight',
  Won: 'sea-green',
  Lost: 'grey',
}

/**
 * R6: the probability a stage starts with. The server owns the rule and applies it on every stage
 * change; this copy only pre-fills the form (F-DEAL6).
 */
export const STAGE_PROBABILITY: Record<Stage, number> = {
  New: 5,
  Qualified: 10,
  Proposal: 25,
  Negotiation: 40,
  Won: 100,
  Lost: 0,
}

export function isStage(value: string): value is Stage {
  return (STAGES as readonly string[]).includes(value)
}

export function isOpen(stage: string): boolean {
  return (OPEN_STAGES as readonly string[]).includes(stage)
}

/** TC3: the filter above the table, All and each stage. */
export const stageFilterOptions: FilterOption[] = [
  { value: '', label: 'All' },
  ...STAGES.map((stage) => ({ value: stage, label: stage })),
]
