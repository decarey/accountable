import clsx from 'clsx'

export type FilterOption = { value: string; label: string }

/** The row of choices above a table: All, Lead, Qualified, Customer (TC2). One is always chosen. */
export function SegmentedFilter({
  label,
  options,
  value,
  onChange,
}: {
  label: string
  options: FilterOption[]
  value: string
  onChange: (value: string) => void
}) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex rounded-control bg-page p-1">
      {options.map((option) => {
        const checked = option.value === value
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={checked}
            onClick={() => onChange(option.value)}
            className={clsx(
              'rounded-[0.55rem] px-3.5 py-1.5 text-[0.9rem] font-medium transition-colors',
              checked ? 'bg-white shadow-panel' : 'text-midnight-soft hover:text-midnight',
            )}
          >
            {option.label}
          </button>
        )
      })}
    </div>
  )
}
