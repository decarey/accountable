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

export const MoonIcon = (p: IconProps) => (
  <Icon {...p}>
    <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z" />
  </Icon>
)

export const SearchIcon = (p: IconProps) => (
  <Icon {...p}>
    <circle cx="11" cy="11" r="6.5" />
    <path d="m20 20-4.2-4.2" />
  </Icon>
)

export const EditIcon = (p: IconProps) => (
  <Icon {...p}>
    <path d="M4 20h4L19.5 8.5a2.1 2.1 0 0 0-3-3L5 17v3Z" />
    <path d="m14.5 7.5 3 3" />
  </Icon>
)

export const TrashIcon = (p: IconProps) => (
  <Icon {...p}>
    <path d="M4.5 7h15" />
    <path d="M9.5 7V4.8c0-.4.3-.8.8-.8h3.4c.5 0 .8.4.8.8V7" />
    <path d="M6.5 7l.8 12c0 .6.5 1 1.1 1h7.2c.6 0 1.1-.4 1.1-1l.8-12" />
    <path d="M10 11v5M14 11v5" />
  </Icon>
)

export const CloseIcon = (p: IconProps) => (
  <Icon {...p}>
    <path d="M6 6l12 12M18 6 6 18" />
  </Icon>
)

export const ChevronLeftIcon = (p: IconProps) => (
  <Icon {...p}>
    <path d="m14.5 6-6 6 6 6" />
  </Icon>
)

export const ChevronRightIcon = (p: IconProps) => (
  <Icon {...p}>
    <path d="m9.5 6 6 6-6 6" />
  </Icon>
)

export const ChevronsLeftIcon = (p: IconProps) => (
  <Icon {...p}>
    <path d="m12.5 6-6 6 6 6M18 6l-6 6 6 6" />
  </Icon>
)

export const ChevronsRightIcon = (p: IconProps) => (
  <Icon {...p}>
    <path d="m11.5 6 6 6-6 6M6 6l6 6-6 6" />
  </Icon>
)

export const ArrowUpIcon = (p: IconProps) => (
  <Icon {...p}>
    <path d="M12 19V5M6 11l6-6 6 6" />
  </Icon>
)

export const ArrowDownIcon = (p: IconProps) => (
  <Icon {...p}>
    <path d="M12 5v14M6 13l6 6 6-6" />
  </Icon>
)

export const AlertIcon = (p: IconProps) => (
  <Icon {...p}>
    <circle cx="12" cy="12" r="8.5" />
    <path d="M12 8v5M12 16.2v.1" />
  </Icon>
)

export const CheckIcon = (p: IconProps) => (
  <Icon {...p}>
    <path d="m5 12.5 4.5 4.5L19 7.5" />
  </Icon>
)

export const ExternalLinkIcon = (p: IconProps) => (
  <Icon {...p}>
    <path d="M14 5h5v5M19 5l-8 8" />
    <path d="M17 14v4a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 5 18V9a1.5 1.5 0 0 1 1.5-1.5H10" />
  </Icon>
)

export const NoteIcon = (p: IconProps) => (
  <Icon {...p}>
    <path d="M6 4.5h9l3.5 3.5v11a1 1 0 0 1-1 1h-11.5a1 1 0 0 1-1-1v-13.5a1 1 0 0 1 1-1Z" />
    <path d="M9 12h6M9 15.5h4" />
  </Icon>
)

export const PhoneIcon = (p: IconProps) => (
  <Icon {...p}>
    <path d="M6.5 4h2.6l1.4 3.7-1.8 1.2a10 10 0 0 0 4.4 4.4l1.2-1.8 3.7 1.4v2.6a1.8 1.8 0 0 1-2 1.8A13.6 13.6 0 0 1 4.7 6a1.8 1.8 0 0 1 1.8-2Z" />
  </Icon>
)

export const MailIcon = (p: IconProps) => (
  <Icon {...p}>
    <rect x="4" y="6" width="16" height="12" rx="1.8" />
    <path d="m4.5 7.5 7.5 5.5 7.5-5.5" />
  </Icon>
)

export const ArrowRightIcon = (p: IconProps) => (
  <Icon {...p}>
    <path d="M5 12h13M13 6.5 18.5 12 13 17.5" />
  </Icon>
)
