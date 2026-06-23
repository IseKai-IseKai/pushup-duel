import type { Profile } from '../lib/types'

interface AvatarProps {
  profile?: Profile | null
  name?: string
  size?: number
  ring?: 'flame' | 'volt' | 'none'
}

/** Initials avatar (or photo if avatar_url is set), with an optional team ring. */
export default function Avatar({ profile, name, size = 44, ring = 'none' }: AvatarProps) {
  const label = profile?.display_name ?? name ?? '?'
  const initials = label
    .split(/\s+/)
    .map((w) => w[0])
    .slice(0, 2)
    .join('')
    .toUpperCase()

  const ringClass =
    ring === 'flame'
      ? 'ring-2 ring-flame ring-offset-2 ring-offset-bg'
      : ring === 'volt'
        ? 'ring-2 ring-volt ring-offset-2 ring-offset-bg'
        : ''

  // Deterministic hue from the name so the two players read as distinct.
  const hue = [...label].reduce((a, c) => a + c.charCodeAt(0), 0) % 360

  return (
    <div
      className={`flex shrink-0 items-center justify-center rounded-full font-bold text-white ${ringClass}`}
      style={{
        width: size,
        height: size,
        fontSize: size * 0.38,
        background: profile?.avatar_url
          ? `center/cover url(${profile.avatar_url})`
          : `linear-gradient(135deg, hsl(${hue} 70% 45%), hsl(${(hue + 40) % 360} 70% 35%))`,
      }}
      aria-label={label}
    >
      {!profile?.avatar_url && initials}
    </div>
  )
}
