import clsx from 'clsx'
import type { ButtonHTMLAttributes, ComponentType, ReactNode, SVGProps } from 'react'
import { forwardRef } from 'react'

type Variant = 'primary' | 'secondary' | 'danger' | 'ghost' | 'strong'

const variants: Record<Variant, string> = {
  // Sea Green carries Midnight text (brand), Raspberry uses its deeper shade so white text passes AA (AMB-39).
  primary: 'bg-sea-green text-midnight hover:bg-sea-green/85 active:bg-sea-green/75',
  secondary: 'bg-page text-ink hover:bg-tint/60 active:bg-tint',
  danger: 'bg-raspberry-deep text-white hover:bg-raspberry-deep/90 active:bg-raspberry-deep/80',
  ghost: 'bg-transparent text-ink hover:bg-page active:bg-tint/60',
  // A choice already made, such as the current stage (DP1): the strong fill, with nothing to press.
  strong: 'bg-strong text-white',
}

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant
  icon?: ComponentType<SVGProps<SVGSVGElement>>
  children?: ReactNode
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'secondary', icon: ButtonIcon, className, children, type = 'button', ...props },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      className={clsx(
        'inline-flex items-center justify-center gap-2 rounded-control px-4 py-2.5 text-[0.92rem] font-medium whitespace-nowrap transition-[background-color,transform,opacity] duration-150 active:scale-[0.98]',
        'disabled:pointer-events-none disabled:opacity-50',
        variants[variant],
        className,
      )}
      {...props}
    >
      {ButtonIcon ? <ButtonIcon className="-ml-0.5 h-[18px] w-[18px]" /> : null}
      {children}
    </button>
  )
})

export type IconButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  icon: ComponentType<SVGProps<SVGSVGElement>>
  /** Names the button for screen readers, and shows as its tooltip. */
  label: string
  tone?: 'neutral' | 'danger'
}

export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(
  { icon: ButtonIcon, label, tone = 'neutral', className, type = 'button', ...props },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      aria-label={label}
      title={label}
      className={clsx(
        'grid h-9 w-9 place-items-center rounded-control text-ink-soft transition-colors duration-150',
        tone === 'danger'
          ? 'hover:bg-raspberry-deep/10 hover:text-raspberry-ink'
          : 'hover:bg-page hover:text-ink',
        className,
      )}
      {...props}
    >
      <ButtonIcon className="h-[18px] w-[18px]" />
    </button>
  )
})
