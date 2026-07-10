// Derived stats — totals, streaks, weekly winner. Everything is computed from
// the raw `sessions` list client-side (nothing stored redundantly).

import type { Session } from './types'
import { effectiveReps } from './types'
import { daysBetween, parseLocalDate, todayStr, toLocalDateStr, weekDates } from './date'

/** Sum of effective reps for a user on a given local date. */
export function dailyTotal(sessions: Session[], userId: string, dateStr: string): number {
  return sessions
    .filter((s) => s.user_id === userId && s.session_date === dateStr)
    .reduce((sum, s) => sum + effectiveReps(s), 0)
}

/** Map of date -> total for a user (effective reps). */
export function dailyTotalsMap(sessions: Session[], userId: string): Map<string, number> {
  const m = new Map<string, number>()
  for (const s of sessions) {
    if (s.user_id !== userId) continue
    m.set(s.session_date, (m.get(s.session_date) ?? 0) + effectiveReps(s))
  }
  return m
}

/**
 * Streak = number of consecutive days (ending today or yesterday) on which the
 * user has at least one *approved* session. We allow the streak to still be
 * "alive" if today has no approved session yet but yesterday did — today is
 * simply pending until they log. If the most recent approved day is older than
 * yesterday, the streak is 0.
 */
export function currentStreak(sessions: Session[], userId: string, today = todayStr()): number {
  const approvedDays = new Set(
    sessions
      .filter((s) => s.user_id === userId && s.status === 'approved')
      .map((s) => s.session_date),
  )
  if (approvedDays.size === 0) return 0

  // Find the most recent approved day; it must be today or yesterday to count.
  const gapToToday = (d: string) => daysBetween(d, today)
  const mostRecent = [...approvedDays].sort((a, b) => gapToToday(a) - gapToToday(b))[0]
  const startGap = gapToToday(mostRecent)
  if (startGap > 1) return 0

  // Walk backwards day by day from the most recent approved day. Derive the
  // cursor from `today` (not new Date()) so the whole function honors the param
  // and is deterministic under test.
  let streak = 0
  const cursor = parseLocalDate(today)
  cursor.setDate(cursor.getDate() - startGap)
  for (;;) {
    if (approvedDays.has(toLocalDateStr(cursor))) {
      streak += 1
      cursor.setDate(cursor.getDate() - 1)
    } else break
  }
  return streak
}

export interface WeekStanding {
  userId: string
  total: number
}

/** Totals for each user across the Mon–Sun week containing `ref`. */
export function weeklyTotals(sessions: Session[], userIds: string[], ref = new Date()): WeekStanding[] {
  const days = new Set(weekDates(ref))
  return userIds.map((userId) => ({
    userId,
    total: sessions
      .filter((s) => s.user_id === userId && days.has(s.session_date))
      .reduce((sum, s) => sum + effectiveReps(s), 0),
  }))
}

/** The winning userId for the week, or null on a tie / no reps. */
export function weeklyWinner(sessions: Session[], userIds: string[], ref = new Date()): string | null {
  const standings = weeklyTotals(sessions, userIds, ref).sort((a, b) => b.total - a.total)
  if (standings.length < 2) return standings[0]?.total ? standings[0].userId : null
  if (standings[0].total === 0) return null
  if (standings[0].total === standings[1].total) return null // tie
  return standings[0].userId
}

export interface WeekRecap {
  myTotal: number
  oppTotal: number
  winnerId: string | null
}

/** Last week's Mon-Sun result — for the Monday-morning recap card. */
export function lastWeekRecap(sessions: Session[], myId: string, oppId: string): WeekRecap {
  const ref = new Date()
  ref.setDate(ref.getDate() - 7)
  const ids = [myId, oppId]
  const totals = weeklyTotals(sessions, ids, ref)
  return {
    myTotal: totals[0]?.total ?? 0,
    oppTotal: totals[1]?.total ?? 0,
    winnerId: weeklyWinner(sessions, ids, ref),
  }
}

/** Count of the user's sessions still awaiting the other person's review. */
export function pendingCount(sessions: Session[], userId: string): number {
  return sessions.filter((s) => s.user_id === userId && s.status === 'pending').length
}
