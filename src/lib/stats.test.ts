import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  currentStreak,
  dailyTotal,
  lastWeekRecap,
  pendingCount,
  weeklyTotals,
  weeklyWinner,
} from './stats'
import type { Session, SessionStatus } from './types'
import { toLocalDateStr } from './date'

let seq = 0
const session = (
  userId: string,
  date: string,
  reps: number,
  status: SessionStatus = 'approved',
): Session => ({
  id: `s${seq++}`,
  user_id: userId,
  session_date: date,
  video_path: `${userId}/${date}.webm`,
  rep_count_ai: reps,
  rep_count_final: status === 'approved' ? reps : null,
  status,
  reviewed_by: status === 'approved' ? 'other' : null,
  reviewed_at: null,
  created_at: `${date}T10:00:00Z`,
})

const daysAgo = (n: number, from = new Date()): string => {
  const d = new Date(from)
  d.setDate(d.getDate() - n)
  return toLocalDateStr(d)
}

describe('dailyTotal', () => {
  it('sums a user’s effective reps for one date only', () => {
    const s = [
      session('me', '2026-07-01', 20),
      session('me', '2026-07-01', 15),
      session('me', '2026-07-02', 30),
      session('you', '2026-07-01', 99),
    ]
    expect(dailyTotal(s, 'me', '2026-07-01')).toBe(35)
  })

  it('excludes disputed sets', () => {
    const s = [session('me', '2026-07-01', 20), session('me', '2026-07-01', 50, 'disputed')]
    expect(dailyTotal(s, 'me', '2026-07-01')).toBe(20)
  })
})

describe('currentStreak', () => {
  const today = '2026-07-08'

  it('is 0 with no approved sessions', () => {
    expect(currentStreak([session('me', today, 10, 'pending')], 'me', today)).toBe(0)
  })

  it('counts consecutive approved days ending today', () => {
    const s = [
      session('me', '2026-07-08', 10),
      session('me', '2026-07-07', 10),
      session('me', '2026-07-06', 10),
    ]
    expect(currentStreak(s, 'me', today)).toBe(3)
  })

  it('stays alive when today is still pending but yesterday was approved', () => {
    const s = [session('me', '2026-07-07', 10), session('me', '2026-07-06', 10)]
    expect(currentStreak(s, 'me', today)).toBe(2)
  })

  it('breaks the streak on a missing day', () => {
    const s = [session('me', '2026-07-08', 10), session('me', '2026-07-06', 10)] // 07-07 missing
    expect(currentStreak(s, 'me', today)).toBe(1)
  })

  it('is 0 when the most recent approved day is older than yesterday', () => {
    expect(currentStreak([session('me', '2026-07-06', 10)], 'me', today)).toBe(0)
  })

  it('ignores the other user’s sessions', () => {
    const s = [session('you', '2026-07-08', 10), session('you', '2026-07-07', 10)]
    expect(currentStreak(s, 'me', today)).toBe(0)
  })

  it('defaults `today` to the real local date', () => {
    const s = [session('me', daysAgo(0), 10), session('me', daysAgo(1), 10)]
    expect(currentStreak(s, 'me')).toBe(2)
  })
})

describe('weeklyTotals & weeklyWinner', () => {
  const ref = new Date(2026, 6, 1) // Wed, week = Mon 06-29 … Sun 07-05

  it('totals each user across the Mon–Sun week', () => {
    const s = [
      session('me', '2026-06-29', 40),
      session('me', '2026-07-05', 10),
      session('me', '2026-07-06', 100), // next week — excluded
      session('you', '2026-06-30', 20),
    ]
    const totals = weeklyTotals(s, ['me', 'you'], ref)
    expect(totals.find((t) => t.userId === 'me')?.total).toBe(50)
    expect(totals.find((t) => t.userId === 'you')?.total).toBe(20)
  })

  it('picks the higher weekly total as the winner', () => {
    const s = [session('me', '2026-06-29', 50), session('you', '2026-06-30', 20)]
    expect(weeklyWinner(s, ['me', 'you'], ref)).toBe('me')
  })

  it('returns null on a tie', () => {
    const s = [session('me', '2026-06-29', 30), session('you', '2026-06-30', 30)]
    expect(weeklyWinner(s, ['me', 'you'], ref)).toBeNull()
  })

  it('returns null when nobody has any reps', () => {
    expect(weeklyWinner([], ['me', 'you'], ref)).toBeNull()
  })

  it('a disputed set does not earn the crown', () => {
    const s = [session('me', '2026-06-29', 100, 'disputed'), session('you', '2026-06-30', 5)]
    expect(weeklyWinner(s, ['me', 'you'], ref)).toBe('you')
  })
})

describe('pendingCount', () => {
  it('counts only the user’s pending sets', () => {
    const s = [
      session('me', '2026-07-01', 10, 'pending'),
      session('me', '2026-07-01', 10, 'approved'),
      session('you', '2026-07-01', 10, 'pending'),
    ]
    expect(pendingCount(s, 'me')).toBe(1)
  })
})

describe('lastWeekRecap', () => {
  afterEach(() => vi.useRealTimers())

  it('reports last week’s totals and winner', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 6, 8)) // Wed this week; last week = Mon 06-29…Sun 07-05
    const s = [
      session('me', '2026-06-30', 60),
      session('you', '2026-07-01', 40),
      session('me', '2026-07-08', 999), // this week — excluded
    ]
    const recap = lastWeekRecap(s, 'me', 'you')
    expect(recap.myTotal).toBe(60)
    expect(recap.oppTotal).toBe(40)
    expect(recap.winnerId).toBe('me')
  })
})
