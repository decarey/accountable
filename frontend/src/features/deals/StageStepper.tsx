import clsx from 'clsx'
import { Button } from '../../components/Button'
import { CheckIcon } from '../../components/icons'
import { OPEN_STAGES } from './stage'

/**
 * DP1: New to Negotiation as steps, then Won and Lost as buttons. One click changes the stage;
 * the server sets the probability and writes the history and timeline (R6).
 */
export function StageStepper({
  stage,
  onChange,
  disabled,
}: {
  stage: string
  onChange: (stage: string) => void
  disabled?: boolean
}) {
  const currentIndex = OPEN_STAGES.findIndex((s) => s === stage)
  return (
    <div className="flex flex-wrap items-center gap-4">
      <ol aria-label="Stage" className="flex items-center gap-1">
        {OPEN_STAGES.map((step, index) => {
          const current = step === stage
          const passed = currentIndex !== -1 && index < currentIndex
          return (
            <li key={step}>
              <button
                type="button"
                disabled={disabled}
                aria-current={current ? 'step' : undefined}
                onClick={() => {
                  if (!current) onChange(step)
                }}
                className={clsx(
                  'inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-[0.9rem] font-medium transition-colors disabled:opacity-60',
                  current && 'bg-strong text-white',
                  passed && 'bg-sea-green/25 text-ink hover:bg-sea-green/40',
                  !current && !passed && 'bg-page text-ink-soft hover:bg-tint/60 hover:text-ink',
                )}
              >
                {passed ? <CheckIcon className="h-4 w-4" /> : null}
                {step}
              </button>
            </li>
          )
        })}
      </ol>
      {/* DP1: like the steps, the current one stays at full strength and a click on it does nothing. */}
      <div className="flex items-center gap-2">
        <Button
          variant="primary"
          disabled={disabled}
          aria-current={stage === 'Won' ? 'step' : undefined}
          onClick={() => {
            if (stage !== 'Won') onChange('Won')
          }}
        >
          Won
        </Button>
        <Button
          variant={stage === 'Lost' ? 'strong' : 'secondary'}
          disabled={disabled}
          aria-current={stage === 'Lost' ? 'step' : undefined}
          onClick={() => {
            if (stage !== 'Lost') onChange('Lost')
          }}
        >
          Lost
        </Button>
      </div>
    </div>
  )
}
