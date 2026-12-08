import type { SVGProps } from 'react'

type IconProps = SVGProps<SVGSVGElement>

function Icon({ children, ...props }: IconProps) {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      {children}
    </svg>
  )
}

export const DashboardIcon = (p: IconProps) => (
  <Icon {...p}>
    <rect x="3.5" y="3.5" width="7" height="9" rx="2" />
    <rect x="13.5" y="3.5" width="7" height="5" rx="2" />
    <rect x="13.5" y="11.5" width="7" height="9" rx="2" />
    <rect x="3.5" y="15.5" width="7" height="5" rx="2" />
  </Icon>
)

export const PipelineIcon = (p: IconProps) => (
  <Icon {...p}>
    <rect x="3.5" y="4" width="4.5" height="16" rx="1.5" />
    <rect x="9.75" y="4" width="4.5" height="10" rx="1.5" />
    <rect x="16" y="4" width="4.5" height="13" rx="1.5" />
  </Icon>
)

export const DealsIcon = (p: IconProps) => (
  <Icon {...p}>
    <path d="M12 3.5v17" />
    <path d="M16.5 7.5c-.6-1.2-2.1-2-4.5-2-2.5 0-4 1-4 2.6 0 3.7 9 1.6 9 5.5 0 1.7-1.7 2.9-4.5 2.9-2.4 0-4.1-.9-4.7-2.4" />
  </Icon>
)

export const ContactsIcon = (p: IconProps) => (
  <Icon {...p}>
    <circle cx="12" cy="8" r="3.75" />
    <path d="M4.5 20c.6-3.6 3.4-5.5 7.5-5.5s6.9 1.9 7.5 5.5" />
  </Icon>
)

export const OrganizationsIcon = (p: IconProps) => (
  <Icon {...p}>
    <path d="M4.5 20.5V6.5a1.5 1.5 0 0 1 1.5-1.5h7a1.5 1.5 0 0 1 1.5 1.5v14" />
    <path d="M14.5 10.5H18a1.5 1.5 0 0 1 1.5 1.5v8.5" />
    <path d="M3 20.5h18" />
    <path d="M8 9h3M8 12.5h3M8 16h3" />
  </Icon>
)

export const PlusIcon = (p: IconProps) => (
  <Icon {...p}>
    <path d="M12 5v14M5 12h14" />
  </Icon>
)

export const SearchIcon = (p: IconProps) => (
  <Icon {...p}>
    <circle cx="11" cy="11" r="6.5" />
    <path d="m20 20-4.2-4.2" />
  </Icon>
)
