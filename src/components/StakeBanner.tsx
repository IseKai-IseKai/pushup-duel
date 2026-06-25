import { useState } from 'react'
import type { FormEvent } from 'react'
import { setWeeklyStake } from '../lib/social'
import { weekStartStr } from '../lib/date'
import type { Stake } from '../lib/types'
import { Card } from './ui'

/** This week's wager for the crown — either brother can set/edit it. */
export default function StakeBanner({ stakes, userId }: { stakes: Stake[]; userId: string }) {
  const current = stakes.find((s) => s.week_start === weekStartStr()) ?? null
  const [editing, setEditing] = useState(false)
  const [text, setText] = useState(current?.description ?? '')
  const [saving, setSaving] = useState(false)

  async function save(e: FormEvent) {
    e.preventDefault()
    if (!text.trim()) return
    setSaving(true)
    await setWeeklyStake(userId, text)
    setSaving(false)
    setEditing(false)
  }

  return (
    <Card className="p-4">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold tracking-wider text-ink-faint uppercase">
            This week’s stake
          </p>
          {current ? (
            <p className="truncate text-sm font-semibold text-ink">{current.description}</p>
          ) : (
            <p className="text-sm text-ink-dim">No wager set — what does the loser owe?</p>
          )}
        </div>
        {!editing && (
          <button
            onClick={() => {
              setText(current?.description ?? '')
              setEditing(true)
            }}
            className="shrink-0 rounded-full bg-surface-2 px-3 py-1.5 text-xs font-semibold text-ink-dim"
          >
            {current ? 'Edit' : 'Set stake'}
          </button>
        )}
      </div>

      {editing && (
        <form onSubmit={save} className="mt-3 flex gap-2">
          <input
            autoFocus
            value={text}
            maxLength={80}
            onChange={(e) => setText(e.target.value)}
            placeholder="e.g. Loser owes 100 pushups"
            className="flex-1 rounded-xl border border-line bg-surface-2 px-3 py-2 text-sm text-ink outline-none focus:border-flame"
          />
          <button
            type="submit"
            disabled={saving || !text.trim()}
            className="rounded-xl bg-flame px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
          >
            Save
          </button>
        </form>
      )}
    </Card>
  )
}
