interface LogoProps {
  size?: number
  withWordmark?: boolean
}

/** Crossed-flame mark for Pushup Duel. */
export default function Logo({ size = 40, withWordmark = false }: LogoProps) {
  return (
    <div className="flex items-center gap-3">
      <svg width={size} height={size} viewBox="0 0 48 48" fill="none" aria-hidden>
        <defs>
          <linearGradient id="pd-flame" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#ffc400" />
            <stop offset="0.5" stopColor="#ff5722" />
            <stop offset="1" stopColor="#e0341a" />
          </linearGradient>
          <linearGradient id="pd-volt" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#5cf0ff" />
            <stop offset="1" stopColor="#00b8d4" />
          </linearGradient>
        </defs>
        <rect x="2" y="2" width="44" height="44" rx="13" fill="#14141c" stroke="#2a2a38" />
        <path
          d="M24 8c3.5 4 2 7.5-.5 10.5C20.5 22 19 25.5 21 29c-3-1-5-4.5-4.5-8C12 24 11 30 14 34.5 17 39 22 40 24 40c6 0 10-4.2 10-10.5 0-5-3-8.5-5.5-12C26 15 27 11 24 8Z"
          fill="url(#pd-flame)"
        />
        <circle cx="33" cy="15" r="3" fill="url(#pd-volt)" />
      </svg>
      {withWordmark && (
        <span className="text-xl font-extrabold tracking-tight">
          Pushup<span className="text-flame"> Duel</span>
        </span>
      )}
    </div>
  )
}
