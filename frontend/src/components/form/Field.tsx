import clsx from 'clsx'
import {
  forwardRef,
  type InputHTMLAttributes,
  type ReactNode,
  type TextareaHTMLAttributes,
  useId,
} from 'react'

type FieldShellProps = {
  label: string
  required?: boolean
  hint?: string
  /** Shows the hint as a soft warning that does not block saving (F-DEAL7). */
  hintTone?: 'warning'
  /** A message, or an element when it holds a link (a duplicate). */
  error?: ReactNode
  /** Right-aligned text beside the label, such as a character count. */
  aside?: ReactNode
  children: (ids: { id: string; describedBy: string | undefined; invalid: boolean }) => ReactNode
}

/** F-GEN1: the label above, the message beside (below) the field, and the field marked invalid. */
export function Field({
  label,
  required,
  hint,
  hintTone,
  error,
  aside,
  children,
}: FieldShellProps) {
  const id = useId()
  const messageId = `${id}-message`
  const hasMessage = Boolean(error) || Boolean(hint)
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={id} className="text-[0.88rem] font-semibold">
          {label}
          {required ? (
            <span aria-hidden="true" className="text-raspberry-deep">
              {' '}
              *
            </span>
          ) : (
            <span className="font-normal text-midnight-soft"> (optional)</span>
          )}
        </label>
        {aside ? <span className="text-[0.8rem] text-midnight-soft">{aside}</span> : null}
      </div>
      {children({ id, describedBy: hasMessage ? messageId : undefined, invalid: Boolean(error) })}
      {hasMessage ? (
        <p
          id={messageId}
          role={error ? 'alert' : undefined}
          className={clsx(
            'text-[0.85rem]',
            error
              ? 'text-raspberry-deep'
              : hintTone === 'warning'
                ? 'text-marigold-ink'
                : 'text-midnight-soft',
          )}
        >
          {error || hint}
        </p>
      ) : null}
    </div>
  )
}

const control =
  'w-full rounded-control bg-page px-3.5 py-2.5 text-[0.95rem] text-midnight transition-shadow placeholder:text-midnight-soft/70 focus:bg-white focus:shadow-[0_0_0_2px_var(--color-cerulean)] focus:outline-none'
const invalidControl = 'bg-raspberry-deep/8 shadow-[0_0_0_2px_var(--color-raspberry-deep)]'

type TextFieldProps = InputHTMLAttributes<HTMLInputElement> & {
  label: string
  required?: boolean
  hint?: string
  hintTone?: 'warning'
  error?: ReactNode
  aside?: ReactNode
}

export const TextField = forwardRef<HTMLInputElement, TextFieldProps>(function TextField(
  { label, required, hint, hintTone, error, aside, className, ...input },
  ref,
) {
  return (
    <Field
      label={label}
      required={required}
      hint={hint}
      hintTone={hintTone}
      error={error}
      aside={aside}
    >
      {({ id, describedBy, invalid }) => (
        <input
          ref={ref}
          id={id}
          aria-invalid={invalid || undefined}
          aria-describedby={describedBy}
          aria-required={required || undefined}
          className={clsx(control, invalid && invalidControl, className)}
          {...input}
        />
      )}
    </Field>
  )
})

type TextAreaFieldProps = TextareaHTMLAttributes<HTMLTextAreaElement> & {
  label: string
  required?: boolean
  hint?: string
  error?: ReactNode
  aside?: ReactNode
}

export const TextAreaField = forwardRef<HTMLTextAreaElement, TextAreaFieldProps>(
  function TextAreaField({ label, required, hint, error, aside, className, ...input }, ref) {
    return (
      <Field label={label} required={required} hint={hint} error={error} aside={aside}>
        {({ id, describedBy, invalid }) => (
          <textarea
            ref={ref}
            id={id}
            aria-invalid={invalid || undefined}
            aria-describedby={describedBy}
            aria-required={required || undefined}
            className={clsx(control, 'min-h-28 resize-y', invalid && invalidControl, className)}
            {...input}
          />
        )}
      </Field>
    )
  },
)
