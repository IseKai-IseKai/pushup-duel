import { REACTION_EMOJI, toggleReaction } from '../lib/social'
import type { Profile, Reaction } from '../lib/types'

interface Props {
  sessionId: string
  reactions: Reaction[]
  me: Profile
  /** When true, shows the full tappable palette; else just existing reactions. */
  compact?: boolean
}

/** Emoji reaction bar for a clip. Tap to add/remove your reaction. */
export default function Reactions({ sessionId, reactions, me, compact }: Props) {
  const forSession = reactions.filter((r) => r.session_id === sessionId)
  const counts = new Map<string, number>()
  const mine = new Set<string>()
  for (const r of forSession) {
    counts.set(r.emoji, (counts.get(r.emoji) ?? 0) + 1)
    if (r.user_id === me.id) mine.add(r.emoji)
  }

  // Compact: only show emoji that have at least one reaction.
  const palette = compact ? REACTION_EMOJI.filter((e) => counts.has(e)) : REACTION_EMOJI
  if (compact && palette.length === 0) return null

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {palette.map((emoji) => {
        const n = counts.get(emoji) ?? 0
        const reacted = mine.has(emoji)
        return (
          <button
            key={emoji}
            onClick={(e) => {
              e.stopPropagation()
              void toggleReaction(sessionId, me.id, emoji, reactions, { fromName: me.display_name })
            }}
            className={`inline-flex items-center gap-1 rounded-full border px-2 py-1 text-sm transition active:scale-90 ${
              reacted ? 'border-flame/50 bg-flame/15' : 'border-line bg-surface-2'
            }`}
          >
            <span>{emoji}</span>
            {n > 0 && <span className="tnum text-xs font-bold text-ink-dim">{n}</span>}
          </button>
        )
      })}
    </div>
  )
}
