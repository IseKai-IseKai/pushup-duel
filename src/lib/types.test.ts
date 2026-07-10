import { describe, expect, it } from 'vitest'
import { effectiveReps } from './types'
import type { Session } from './types'

const session = (over: Partial<Session>): Session => ({
  id: 'id',
  user_id: 'me',
  session_date: '2026-07-01',
  video_path: 'me/1.webm',
  rep_count_ai: 0,
  rep_count_final: null,
  status: 'pending',
  reviewed_by: null,
  reviewed_at: null,
  created_at: '2026-07-01T10:00:00Z',
  ...over,
})

describe('effectiveReps', () => {
  it('uses the AI estimate while a set is pending', () => {
    expect(effectiveReps(session({ rep_count_ai: 22, status: 'pending' }))).toBe(22)
  })

  it('uses the reviewer count once approved', () => {
    expect(effectiveReps(session({ rep_count_ai: 22, rep_count_final: 20, status: 'approved' }))).toBe(20)
  })

  it('counts a disputed set as zero even if it has an AI or final number', () => {
    expect(effectiveReps(session({ rep_count_ai: 22, status: 'disputed' }))).toBe(0)
    expect(effectiveReps(session({ rep_count_ai: 22, rep_count_final: 20, status: 'disputed' }))).toBe(0)
  })

  it('prefers the final count over the AI count when both exist', () => {
    expect(effectiveReps(session({ rep_count_ai: 10, rep_count_final: 0, status: 'approved' }))).toBe(0)
  })
})
