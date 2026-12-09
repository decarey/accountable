import clsx from 'clsx'
import { useEffect, useId, useRef, useState } from 'react'
import { MAX_SEARCH_LENGTH } from '../../lib/limits'
import { CloseIcon } from '../icons'
import { Field } from './Field'

export type SelectOption = { id: number; label: string; detail?: string }

export type SearchSelectProps = {
  label: string
  required?: boolean
  hint?: string
  error?: string
  /** The chosen option's id, or null for none. */
  value: number | null
  /** What to show for the chosen option. The form keeps it, as it keeps the id. */
  selectedLabel?: string
  /** What the person has typed, to search the options on the server. */
  onSearch: (text: string) => void
  options: SelectOption[]
  loading?: boolean
  onChange: (id: number | null, option?: SelectOption) => void
  placeholder?: string
  /** Text for an empty result, such as "No organizations match." */
  emptyText: string
  /** Names the field when nothing is chosen, for screen readers. */
  onBlur?: () => void
  disabled?: boolean
  /** Adds an "Add new ..." row at the end of the list, which calls this (F-DEAL2). */
  onCreate?: { label: string; run: () => void }
}

/**
 * A select you can search (F-CON5, F-DEAL3). It is a combobox: type to filter, arrows to move,
 * Enter to choose, and the x to clear. The list comes from the server, so it works at any size.
 */
export function SearchSelect({
  label,
  required,
  hint,
  error,
  value,
  selectedLabel,
  onSearch,
  options,
  loading = false,
  onChange,
  placeholder = 'Search',
  emptyText,
  onBlur,
  disabled = false,
  onCreate,
}: SearchSelectProps) {
  const listId = useId()
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')
  const [active, setActive] = useState(0)
  const wrapper = useRef<HTMLDivElement>(null)

  const shownLabel = value === null ? '' : (selectedLabel ?? '')
  const typing = open || text !== ''

  // Close when focus leaves the whole control.
  useEffect(() => {
    if (!open) return
    function away(event: PointerEvent) {
      if (!wrapper.current?.contains(event.target as Node)) {
        setOpen(false)
        setText('')
        onSearch('')
      }
    }
    document.addEventListener('pointerdown', away)
    return () => document.removeEventListener('pointerdown', away)
  }, [open, onSearch])

  function choose(option: SelectOption) {
    onChange(option.id, option)
    setOpen(false)
    setText('')
    onSearch('')
  }

  function clear() {
    onChange(null)
    setText('')
    onSearch('')
  }

  return (
    <Field label={label} required={required} hint={hint} error={error}>
      {({ id, describedBy, invalid }) => (
        <div ref={wrapper} className="relative">
          <input
            id={id}
            role="combobox"
            aria-expanded={open}
            aria-controls={listId}
            aria-autocomplete="list"
            aria-activedescendant={
              open && options[active] ? `${listId}-${options[active].id}` : undefined
            }
            aria-invalid={invalid || undefined}
            aria-describedby={describedBy}
            autoComplete="off"
            maxLength={MAX_SEARCH_LENGTH}
            disabled={disabled}
            placeholder={shownLabel === '' ? placeholder : undefined}
            value={typing ? text : shownLabel}
            onFocus={() => setOpen(true)}
            onBlur={() => {
              // Let a click on an option land first.
              window.setTimeout(() => {
                if (!wrapper.current?.contains(document.activeElement)) onBlur?.()
              }, 0)
            }}
            onChange={(event) => {
              setText(event.target.value)
              setOpen(true)
              setActive(0)
              onSearch(event.target.value)
            }}
            onKeyDown={(event) => {
              if (event.key === 'ArrowDown') {
                event.preventDefault()
                setOpen(true)
                setActive((index) => Math.min(index + 1, Math.max(options.length - 1, 0)))
              } else if (event.key === 'ArrowUp') {
                event.preventDefault()
                setActive((index) => Math.max(index - 1, 0))
              } else if (event.key === 'Enter' && open) {
                // Choosing is not submitting the form.
                event.preventDefault()
                const option = options[active]
                if (option) choose(option)
              } else if (event.key === 'Escape' && open) {
                setOpen(false)
                setText('')
                onSearch('')
              }
            }}
            className={clsx(
              'w-full rounded-control bg-page py-2.5 pr-10 pl-3.5 text-[0.95rem] text-midnight transition-shadow placeholder:text-midnight-soft/70 focus:bg-white focus:shadow-[0_0_0_2px_var(--color-cerulean)] focus:outline-none',
              invalid && 'bg-raspberry-deep/8 shadow-[0_0_0_2px_var(--color-raspberry-deep)]',
            )}
          />
          {value !== null && !disabled ? (
            <button
              type="button"
              aria-label={`Clear ${label.toLowerCase()}`}
              onClick={clear}
              className="absolute top-1/2 right-2 grid h-7 w-7 -translate-y-1/2 place-items-center rounded-md text-midnight-soft hover:bg-sea-mist/60 hover:text-midnight"
            >
              <CloseIcon className="h-4 w-4" />
            </button>
          ) : null}
          {open ? (
            <ul
              id={listId}
              role="listbox"
              aria-label={label}
              className="absolute top-full right-0 left-0 z-20 mt-1 max-h-60 overflow-auto rounded-control bg-panel p-1 shadow-lift"
            >
              {options.length === 0 ? (
                <li className="px-3 py-2 text-[0.92rem] text-midnight-soft">
                  {loading ? 'Searching…' : emptyText}
                </li>
              ) : (
                options.map((option, index) => (
                  // The combobox input handles the keys (arrows, Enter) for every option, as the ARIA
                  // combobox pattern does; an option never takes focus itself.
                  // eslint-disable-next-line jsx-a11y-x/click-events-have-key-events
                  <li
                    key={option.id}
                    id={`${listId}-${option.id}`}
                    role="option"
                    aria-selected={option.id === value}
                    onPointerDown={(event) => event.preventDefault()}
                    onClick={() => choose(option)}
                    onPointerMove={() => setActive(index)}
                    className={clsx(
                      'cursor-pointer rounded-md px-3 py-2 text-[0.93rem]',
                      index === active && 'bg-page',
                      option.id === value && 'font-semibold',
                    )}
                  >
                    {option.label}
                    {option.detail ? (
                      <span className="ml-2 text-[0.82rem] text-midnight-soft">
                        {option.detail}
                      </span>
                    ) : null}
                  </li>
                ))
              )}
              {onCreate ? (
                // Keys come from the combobox input, as for the options above.
                // eslint-disable-next-line jsx-a11y-x/click-events-have-key-events
                <li
                  role="option"
                  aria-selected={false}
                  onPointerDown={(event) => event.preventDefault()}
                  onClick={() => {
                    setOpen(false)
                    setText('')
                    onSearch('')
                    onCreate.run()
                  }}
                  className="cursor-pointer rounded-md px-3 py-2 text-[0.93rem] font-semibold text-cerulean-deep hover:bg-page"
                >
                  {onCreate.label}
                </li>
              ) : null}
            </ul>
          ) : null}
        </div>
      )}
    </Field>
  )
}
