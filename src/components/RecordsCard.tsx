import { useState } from 'react'
import { computeBadges, computeRecords } from '../lib/achievements'
import type { Session } from '../lib/types'
import { Card } from './ui'
import { MedalIcon } from './icons'

/** Personal records + earned badges for the current user. */
export default function RecordsCard({ sessions, userId }: { sessions: Session[]; userId: string }) {
  const [open, setOpen] = useState(false)
  const rec = computeRecords(sessions, userId)
  const badges = computeBadges(sessions, userId)
  const earned = badges.filter((b) => b.earned)

  if (rec.lifetime === 0) return null

  const stats: [string, number, string][] = [
    ['Best set', rec.bestSet, 'reps'],
    ['Best day', rec.bestDay, 'reps'],
    ['Best streak', rec.longestStreak, 'days'],
    ['Lifetime', rec.lifetime, 'reps'],
  ]

  return (
    <Card className="overflow-hidden">
      <button
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="flex w-full items-center justify-between px-4 py-3"
      >
        <span className="flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-win/15 text-win">
            <MedalIcon size={17} />
          </span>
          <span className="text-sm font-bold">Your records</span>
        </span>
        <span className="text-xs font-semibold text-ink-faint">
          {earned.length}/{badges.length} badges {open ? '▴' : '▾'}
        </span>
      </button>

      <div className="grid grid-cols-4 gap-px bg-line">
        {stats.map(([label, val, unit]) => (
          <div key={label} className="bg-surface px-2 py-3 text-center">
            <p className="tnum text-xl font-black text-ink">{val.toLocaleString()}</p>
            <p className="text-[10px] tracking-wide text-ink-faint uppercase">{label}</p>
            <p className="text-[9px] text-ink-faint">{unit}</p>
          </div>
        ))}
      </div>

      {open && (
        <div className="flex flex-wrap gap-2 p-4">
          {badges.map((b) => (
            <span
              key={b.id}
              title={b.hint}
              className={`rounded-full border px-2.5 py-1 text-xs font-semibold ${
                b.earned
                  ? 'border-win/40 bg-win/15 text-win'
                  : 'border-line bg-surface-2 text-ink-faint opacity-60'
              }`}
            >
              {b.label}
            </span>
          ))}
        </div>
      )}
    </Card>
  )
}
