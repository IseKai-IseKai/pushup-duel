import type { SVGProps } from 'react'

// A small, consistent line-icon set so the UI reads clean and modern — no emoji.
// All icons inherit `currentColor` and a 1.75 stroke. Size via `size` (px).

type IconProps = SVGProps<SVGSVGElement> & { size?: number }

function base({ size = 20, strokeWidth = 1.75, ...rest }: IconProps) {
  return {
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    ...rest,
  }
}

export const FlameIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <path d="M12 3c2.5 3 1.5 5.2-.3 7C9.7 12 8.8 14.5 10 17c-2-.7-3.4-3-3-5.5C4.5 13.5 4 17 6 19.6 7.6 21.7 9.8 22 12 22c3.6 0 6.5-2.7 6.5-6.4 0-3.3-2-5.6-3.6-7.8C13.5 9 14.2 6 12 3Z" />
  </svg>
)

export const CrownIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <path d="M3 7l4 4 5-6 5 6 4-4v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Z" />
    <path d="M3 20h18" />
  </svg>
)

export const TrophyIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <path d="M7 4h10v4a5 5 0 0 1-10 0V4Z" />
    <path d="M7 6H4v1a3 3 0 0 0 3 3M17 6h3v1a3 3 0 0 1-3 3" />
    <path d="M10 14.5V18M14 14.5V18M8 21h8M9 21v-1.5a3 3 0 0 1 6 0V21" />
  </svg>
)

export const CameraIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <path d="M3 8a2 2 0 0 1 2-2h2l1.2-1.6A1 1 0 0 1 9 4h6a1 1 0 0 1 .8.4L17 6h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8Z" />
    <circle cx="12" cy="12.5" r="3.2" />
  </svg>
)

export const CheckIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <path d="M4 12.5l5 5 11-11" />
  </svg>
)

export const FlagIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <path d="M5 21V4M5 4h11l-2 3 2 3H5" />
  </svg>
)

export const BellIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <path d="M6 9a6 6 0 0 1 12 0c0 5 2 6 2 6H4s2-1 2-6Z" />
    <path d="M10 20a2 2 0 0 0 4 0" />
  </svg>
)

export const PlusIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <path d="M12 5v14M5 12h14" />
  </svg>
)

export const PlayIcon = (p: IconProps) => (
  <svg {...base({ ...p, strokeWidth: 0 })} fill="currentColor">
    <path d="M8 5.5v13a1 1 0 0 0 1.5.86l11-6.5a1 1 0 0 0 0-1.72l-11-6.5A1 1 0 0 0 8 5.5Z" />
  </svg>
)

export const ChevronRightIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <path d="M9 6l6 6-6 6" />
  </svg>
)

export const ArrowLeftIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <path d="M19 12H5M11 6l-6 6 6 6" />
  </svg>
)

export const ClockIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 7v5l3 2" />
  </svg>
)

export const ShareIosIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <path d="M12 3v12M8 7l4-4 4 4" />
    <path d="M6 12H5a2 2 0 0 0-2 2v5a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-5a2 2 0 0 0-2-2h-1" />
  </svg>
)

export const MailIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <rect x="3" y="5" width="18" height="14" rx="2" />
    <path d="M4 7l8 6 8-6" />
  </svg>
)

export const BoltIcon = (p: IconProps) => (
  <svg {...base({ ...p, strokeWidth: 0 })} fill="currentColor">
    <path d="M13 2 4 13h6l-1 9 9-12h-6l1-8Z" />
  </svg>
)

export const ImageIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <rect x="3" y="4" width="18" height="16" rx="2" />
    <circle cx="8.5" cy="9.5" r="1.5" />
    <path d="M21 16l-5-5L5 21" />
  </svg>
)

export const RetakeIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <path d="M3 12a9 9 0 1 1 3 6.7" />
    <path d="M3 20v-5h5" />
  </svg>
)

export const ChartIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />
  </svg>
)

export const ShieldIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <path d="M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6l7-3Z" />
  </svg>
)

export const ChatIcon2 = (p: IconProps) => (
  <svg {...base(p)}>
    <path d="M4 5h16a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H9l-4 4v-4H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1Z" />
  </svg>
)

export const MedalIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <circle cx="12" cy="14" r="6" />
    <path d="M9 8.5 6.5 3M15 8.5 17.5 3M12 11.5l.9 1.8 2 .3-1.45 1.4.35 2L12 16l-1.8.95.35-2L9.1 13.6l2-.3.9-1.8Z" />
  </svg>
)

export const FlipCameraIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <path d="M11 6H6a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-1.2L15.5 4h-4" />
    <path d="M16 12.5a4 4 0 0 0-7.4-1.5" />
    <path d="M8.5 8.5v2.6h2.6" />
    <path d="M8 12.5a4 4 0 0 0 7.4 1.5" />
    <path d="M15.5 16.5v-2.6h-2.6" />
  </svg>
)

export const TargetIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <circle cx="12" cy="12" r="9" />
    <circle cx="12" cy="12" r="5" />
    <circle cx="12" cy="12" r="1.2" fill="currentColor" stroke="none" />
  </svg>
)
