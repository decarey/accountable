import clsx from 'clsx'
import { type KeyboardEvent, type Ref, useState } from 'react'
import { SegmentedFilter } from '../../components/SegmentedFilter'
import { MAX_YEAR, MIN_YEAR, nowLocalInput, todayIso } from '../../lib/dates'
import { type ActivityDraft, DESCRIPTION_LIMIT } from './draft'
import { followUpPresets } from './followUp'
import { ACTIVITY_TYPES, type ActivityType, typeLabel } from './type'

const control =
  'rounded-control bg-page px-3 py-2 text-[0.9rem] text-midnight transition-shadow focus:bg-white focus:shadow-[0_0_0_2px_var(--color-cerulean)] focus:outline-none'

/** TL1: Cmd or Ctrl+Enter submits from the text box or a date field. Returns true when it did. */
export function submitOnShortcut(event: KeyboardEvent, submit: () => void): boolean {
  if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
    event.preventDefault()
    submit()
    return true
  }
  return false
}

/**
 * The fields of an entry, shared by the inline log form, the inline edit form and Quick add:
 * type (F-ACT1), text (F-ACT2), when (F-ACT3) and follow-up (F-ACT4).
 */
export function ActivityFields({
  draft,
  onChange,
  error,
  descriptionRef,
  onKeyDown,
  autoFocus = false,
  placeholder = 'What happened? For example: Sam confirmed the budget.',
  idPrefix,
}: {
  draft: ActivityDraft
  onChange: (patch: Partial<ActivityDraft>) => void
  error?: string | null
  descriptionRef?: Ref<HTMLTextAreaElement>
  /** The form's keys (Cmd or Ctrl+Enter, and Esc where it cancels), on each field that takes typing. */
  onKeyDown?: (event: KeyboardEvent) => void
  autoFocus?: boolean
  placeholder?: string
  idPrefix: string
}) {
  const today = todayIso()
  const presets = followUpPresets(today)
  const [showWhen, setShowWhen] = useState(draft.when !== '')
  const messageId = `${idPrefix}-description-error`
  const remaining = DESCRIPTION_LIMIT - draft.description.length

  return (
    <div className="flex flex-col gap-3">
      <SegmentedFilter
        label="Type"
        options={ACTIVITY_TYPES.map((value) => ({ value, label: typeLabel[value] }))}
        value={draft.type}
        onChange={(value) => onChange({ type: value as ActivityType })}
      />
      <div className="flex flex-col gap-1.5">
        <textarea
          ref={descriptionRef}
          aria-label="Description"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? messageId : undefined}
          rows={3}
          autoFocus={autoFocus}
          onKeyDown={onKeyDown}
          placeholder={placeholder}
          value={draft.description}
          onChange={(event) => onChange({ description: event.target.value })}
          className={clsx(
            control,
            'min-h-[5.5rem] w-full resize-y px-3.5 py-2.5 text-[0.95rem] placeholder:text-midnight-soft/70',
            error && 'bg-raspberry-deep/8 shadow-[0_0_0_2px_var(--color-raspberry-deep)]',
          )}
        />
        {error ? (
          <p id={messageId} role="alert" className="text-[0.85rem] text-raspberry-deep">
            {error}
          </p>
        ) : remaining <= 200 ? (
          <p className="text-right text-[0.8rem] text-midnight-soft">
            {remaining.toLocaleString('en-US')} characters left
          </p>
        ) : null}
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <div role="group" aria-label="Follow-up" className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-[0.85rem] font-semibold">Follow up</span>
          {presets.map((preset) => {
            const chosen = draft.followUp === preset.date
            return (
              <button
                key={preset.label}
                type="button"
                aria-pressed={chosen}
                title={preset.date}
                // A second click on the chosen one clears it (F-ACT4).
                onClick={() => onChange({ followUp: chosen ? '' : preset.date })}
                className={clsx(
                  'rounded-full px-3 py-1 text-[0.85rem] font-medium transition-colors',
                  chosen ? 'bg-midnight text-white' : 'bg-page text-midnight hover:bg-sea-mist/60',
                )}
              >
                {preset.label}
              </button>
            )
          })}
          <input
            type="date"
            aria-label="Follow-up date"
            min={`${MIN_YEAR}-01-01`}
            max={`${MAX_YEAR}-12-31`}
            value={draft.followUp}
            onChange={(event) => onChange({ followUp: event.target.value })}
            onKeyDown={onKeyDown}
            className={clsx(control, 'py-1 text-[0.85rem]')}
          />
        </div>
        <div className="flex items-center gap-2 text-[0.85rem]">
          {showWhen ? (
            <>
              <input
                type="datetime-local"
                aria-label="When"
                min={`${MIN_YEAR}-01-01T00:00`}
                max={`${MAX_YEAR}-12-31T23:59`}
                value={draft.when || nowLocalInput()}
                onChange={(event) => onChange({ when: event.target.value })}
                onKeyDown={onKeyDown}
                className={clsx(control, 'py-1 text-[0.85rem]')}
              />
              <button
                type="button"
                onClick={() => {
                  onChange({ when: '' })
                  setShowWhen(false)
                }}
                className="text-cerulean-deep hover:underline"
              >
                Use now
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => {
                onChange({ when: nowLocalInput() })
                setShowWhen(true)
              }}
              className="text-midnight-soft hover:text-midnight hover:underline"
            >
              When: now (change)
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
