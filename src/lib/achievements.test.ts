import { describe, expect, it } from 'vitest'
import { computeBadges, computeRecords, longestStreak } from './achievements'
import type { Session, SessionStatus } from './types'

let seq = 0
const session = (
  over: Partial<Session> & { user_id: string; session_date: string; rep_count_ai: number },
): Session => ({
  id: `s${seq++}`,
  video_path: 'x',
  rep_count_final: over.status === 'approved' ? over.rep_count_ai : null,
  status: 'approved' as SessionStatus,
  reviewed_by: null,
  reviewed_at: null,
  created_at: `${over.session_date}T10:00:00Z`,
  ...over,
})

describe('longestStreak', () => {
  it('finds the longest run of consecutive approved days', () => {
    const s = [
      // run of 3
      session({ user_id: 'me', session_date: '2026-07-01', rep_count_ai: 5 }),
      session({ user_id: 'me', session_date: '2026-07-02', rep_count_ai: 5 }),
      session({ user_id: 'me', session_date: '2026-07-03', rep_count_ai: 5 }),
      // gap, then run of 2
      session({ user_id: 'me', session_date: '2026-07-06', rep_count_ai: 5 }),
      session({ user_id: 'me', session_date: '2026-07-07', rep_count_ai: 5 }),
    ]
    expect(longestStreak(s, 'me')).toBe(3)
  })

  it('collapses multiple sets on the same day into one', () => {
    const s = [
      session({ user_id: 'me', session_date: '2026-07-01', rep_count_ai: 5 }),
      session({ user_id: 'me', session_date: '2026-07-01', rep_count_ai: 5 }),
    ]
    expect(longestStreak(s, 'me')).toBe(1)
  })

  it('ignores pending/disputed days', () => {
    const s = [
      session({ user_id: 'me', session_date: '2026-07-01', rep_count_ai: 5 }),
      session({ user_id: 'me', session_date: '2026-07-02', rep_count_ai: 5, status: 'pending' }),
    ]
    expect(longestStreak(s, 'me')).toBe(1)
  })

  it('is 0 with no approved days', () => {
    expect(longestStreak([], 'me')).toBe(0)
  })
})

describe('computeRecords', () => {
  it('derives lifetime, best set, and best day', () => {
    const s = [
      session({ user_id: 'me', session_date: '2026-07-01', rep_count_ai: 20 }),
      session({ user_id: 'me', session_date: '2026-07-01', rep_count_ai: 30 }), // same day → best day 50
      session({ user_id: 'me', session_date: '2026-07-02', rep_count_ai: 40 }), // best set 40
      session({ user_id: 'you', session_date: '2026-07-01', rep_count_ai: 99 }), // other user
    ]
    const rec = computeRecords(s, 'me')
    expect(rec.lifetime).toBe(90)
    expect(rec.bestSet).toBe(40)
    expect(rec.bestDay).toBe(50)
  })

  it('excludes disputed sets from every record', () => {
    const s = [
      session({ user_id: 'me', session_date: '2026-07-01', rep_count_ai: 20 }),
      session({ user_id: 'me', session_date: '2026-07-02', rep_count_ai: 500, status: 'disputed' }),
    ]
    const rec = computeRecords(s, 'me')
    expect(rec.lifetime).toBe(20)
    expect(rec.bestSet).toBe(20)
    expect(rec.bestDay).toBe(20)
  })
})

describe('computeBadges', () => {
  it('marks earned badges from history and leaves the rest unearned', () => {
    const s = [session({ user_id: 'me', session_date: '2026-07-01', rep_count_ai: 60 })]
    const badges = computeBadges(s, 'me')
    const by = (id: string) => badges.find((b) => b.id === id)?.earned
    expect(by('first')).toBe(true) // logged a set
    expect(by('set50')).toBe(true) // 60 >= 50
    expect(by('set100')).toBe(false) // 60 < 100
    expect(by('life1k')).toBe(false)
  })

  it('detects the early-bird badge from the set’s local hour', () => {
    const s = [
      { ...session({ user_id: 'me', session_date: '2026-07-01', rep_count_ai: 10 }), created_at: new Date(2026, 6, 1, 6, 30).toISOString() },
    ]
    expect(computeBadges(s, 'me').find((b) => b.id === 'early')?.earned).toBe(true)
  })
})
