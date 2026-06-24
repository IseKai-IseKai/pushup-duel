/** On-screen guidance overlay for lining up a side-on, full-body pushup shot. */
export default function FramingGuide() {
  return (
    <div className="pointer-events-none absolute inset-0">
      {/* corner brackets */}
      <Corner className="left-3 top-3 border-l-2 border-t-2" />
      <Corner className="right-3 top-3 border-r-2 border-t-2" />
      <Corner className="left-3 bottom-3 border-l-2 border-b-2" />
      <Corner className="right-3 bottom-3 border-r-2 border-b-2" />

      {/* ghost pushup silhouette (side-on) */}
      <svg
        className="absolute left-1/2 top-1/2 h-[42%] -translate-x-1/2 -translate-y-1/2 opacity-30"
        viewBox="0 0 200 80"
        fill="none"
        stroke="white"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {/* body line */}
        <path d="M18 58 L120 40" />
        {/* head */}
        <circle cx="128" cy="38" r="9" />
        {/* arm down */}
        <path d="M70 47 L74 70" />
        {/* far arm */}
        <path d="M95 43 L99 70" />
        {/* legs */}
        <path d="M18 58 L8 72" />
      </svg>

      {/* hint pill */}
      <div className="absolute inset-x-0 top-3 flex justify-center">
        <span className="rounded-full bg-black/55 px-3 py-1.5 text-xs font-semibold text-white backdrop-blur">
          Front-on or side-on · whole body in frame
        </span>
      </div>
    </div>
  )
}

function Corner({ className }: { className: string }) {
  return <div className={`absolute h-7 w-7 rounded-sm border-flame/70 ${className}`} />
}
