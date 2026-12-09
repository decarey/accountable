import { useRef, useState } from 'react'
import { messageOf } from '../../api/errors'
import { Button } from '../../components/Button'
import { type ActivityDraft, bodyOf, dateError, descriptionError, useActivityDraft } from './draft'
import { ActivityFields, submitOnShortcut } from './ActivityFields'
import { useCreateActivity } from './api'
import type { TimelineScope } from './keys'
import { rememberType } from './type'

/**
 * TL1: type toggle, one text box with focus ready, follow-up presets, and Log. Cmd or Ctrl+Enter
 * also logs. The entry is on the timeline at once; the form clears and the focus stays in the box.
 */
export function LogForm({
  scope,
  target,
}: {
  /** The timeline on screen, so the new entry can be shown before the server answers. */
  scope: TimelineScope
  target: { contact_id?: number; deal_id?: number }
}) {
  const [draft, change] = useActivityDraft()
  const [error, setError] = useState<string | null>(null)
  const box = useRef<HTMLTextAreaElement>(null)
  const create = useCreateActivity(scope)

  function log() {
    const problem = descriptionError(draft.description) ?? dateError(draft)
    if (problem) {
      setError(problem)
      box.current?.focus()
      return
    }
    setError(null)
    const sent: ActivityDraft = draft
    rememberType(draft.type)
    create.mutate(
      { ...bodyOf(draft), ...target },
      {
        // The entry came off the timeline again, so the words go back in the box (R8).
        onError: (failure) => {
          change({ ...sent })
          setError(messageOf(failure))
        },
      },
    )
    change({ description: '', followUp: '', when: '' })
    box.current?.focus()
  }

  return (
    <form
      aria-label="Log an activity"
      noValidate
      onSubmit={(event) => {
        event.preventDefault()
        log()
      }}
      className="mb-5 rounded-control bg-page/60 p-3"
    >
      <ActivityFields
        draft={draft}
        onChange={(patch) => {
          change(patch)
          if (patch.description !== undefined) setError(null)
        }}
        error={error}
        descriptionRef={box}
        onKeyDown={(event) => submitOnShortcut(event, log)}
        autoFocus
        idPrefix={`log-${scope.kind}-${scope.id}`}
      />
      <div className="mt-3 flex items-center justify-end gap-3">
        <span className="hidden text-[0.8rem] text-midnight-soft sm:inline">
          Ctrl or Cmd + Enter to log
        </span>
        <Button type="submit" variant="primary">
          Log
        </Button>
      </div>
    </form>
  )
}
