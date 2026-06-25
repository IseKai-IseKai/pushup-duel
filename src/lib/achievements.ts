// Personal records + badges, derived entirely from the sessions list.

import type { Session } from './types'
import { effectiveReps } from './types'
import { dailyTotalsMap } from './stats'
import { daysBetween } from './date'

export interface Records {
  lifetime: number
  bestSet: number
  bestDay: number
  longestStreak: number
}

export function computeRecords(sessions: Session[], userId: string): Records {
  const mine = sessions.filter((s) => s.user_id === userId)
  const lifetime = mine.reduce((a, s) => a + effectiveReps(s), 0)
  const bestSet = mine.reduce((m, s) => Math.max(m, effectiveReps(s)), 0)

  const totals = dailyTotalsMap(sessions, userId)
  const bestDay = [...totals.values()].reduce((m, v) => Math.max(m, v), 0)

  return { lifetime, bestSet, bestDay, longestStreak: longestStreak(sessions, userId) }
}

/** Longest run of consecutive days that each had an approved set (ever). */
export function longestStreak(sessions: Session[], userId: string): number {
  const days = [
    ...new Set(
      sessions.filter((s) => s.user_id === userId && s.status === 'approved').map((s) => s.session_date),
    ),
  ].sort()
  let best = 0
  let run = 0
  let prev: string | null = null
  for (const d of days) {
    run = prev && daysBetween(prev, d) === 1 ? run + 1 : 1
    best = Math.max(best, run)
    prev = d
  }
  return best
}

export interface Badge {
  id: string
  label: string
  hint: string
  earned: boolean
}

/** A fixed set of achievements, marked earned from the user's history. */
export function computeBadges(sessions: Session[], userId: string): Badge[] {
  const mine = sessions.filter((s) => s.user_id === userId)
  const rec = computeRecords(sessions, userId)
  const hourOf = (s: Session) => new Date(s.created_at).getHours()
  const earlyBird = mine.some((s) => hourOf(s) < 7)
  const nightOwl = mine.some((s) => hourOf(s) >= 22)

  const defs: Array<[string, string, string, boolean]> = [
    ['first', 'First Rep', 'Log your first set', mine.length >= 1],
    ['set50', 'Half Century', '50 reps in one set', rec.bestSet >= 50],
    ['set100', 'Centurion', '100 reps in one set', rec.bestSet >= 100],
    ['day100', 'Triple Digits', '100 reps in a day', rec.bestDay >= 100],
    ['streak7', 'On Fire', '7-day streak', rec.longestStreak >= 7],
    ['streak30', 'Unbreakable', '30-day streak', rec.longestStreak >= 30],
    ['life500', '500 Club', '500 lifetime reps', rec.lifetime >= 500],
    ['life1k', 'Iron Mile', '1,000 lifetime reps', rec.lifetime >= 1000],
    ['life5k', 'Machine', '5,000 lifetime reps', rec.lifetime >= 5000],
    ['early', 'Early Bird', 'A set before 7am', earlyBird],
    ['owl', 'Night Owl', 'A set after 10pm', nightOwl],
  ]
  return defs.map(([id, label, hint, earned]) => ({ id, label, hint, earned }))
}

/**
 * After a new set is added, return the records it just broke (for a celebration).
 * `before` = sessions excluding the new one; `after` = including it.
 */
export function newlyBroken(before: Session[], after: Session[], userId: string): string[] {
  const b = computeRecords(before, userId)
  const a = computeRecords(after, userId)
  const out: string[] = []
  if (a.bestSet > b.bestSet && a.bestSet > 0) out.push(`New best set — ${a.bestSet} reps!`)
  if (a.bestDay > b.bestDay && a.bestDay > 0) out.push(`New daily record — ${a.bestDay} reps!`)
  if (a.longestStreak > b.longestStreak && a.longestStreak >= 3)
    out.push(`Longest streak — ${a.longestStreak} days!`)
  return out
}
