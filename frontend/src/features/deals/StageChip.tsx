import { Chip } from '../../components/Chip'
import { isStage, stageTone } from './stage'

export function StageChip({ stage }: { stage: string }) {
  return <Chip tone={isStage(stage) ? stageTone[stage] : 'grey'}>{stage}</Chip>
}

/** T9: the Raspberry "Late" marker. */
export function LateMarker() {
  return <Chip tone="raspberry">Late</Chip>
}
