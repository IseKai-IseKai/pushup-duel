import { describe, expect, it } from 'vitest'
import { countFromAngleSeries } from './repCounter'

const FPS = 12

/**
 * Build a clean pushup elbow-angle series: `reps` full cosine cycles at ~1s
 * each (170° extended at the top, ~70° bent at the bottom), sampled at 12 fps,
 * with a short tail so the final up-stroke is captured but no extra rep starts.
 */
function pushups(reps: number, periodSec = 1): { angles: number[]; times: number[] } {
  const duration = reps * periodSec + 0.3
  const angles: number[] = []
  const times: number[] = []
  for (let t = 0; t < duration; t += 1 / FPS) {
    angles.push(120 + 50 * Math.cos((2 * Math.PI * t) / periodSec)) // 70°..170°
    times.push(t)
  }
  return { angles, times }
}

describe('countFromAngleSeries', () => {
  it.each([1, 3, 5, 10])('counts %i clean reps', (n) => {
    const { angles, times } = pushups(n)
    expect(countFromAngleSeries(angles, times)).toBe(n)
  })

  it('counts reps at a faster cadence', () => {
    const { angles, times } = pushups(6, 0.7)
    expect(countFromAngleSeries(angles, times)).toBe(6)
  })

  it('returns 0 for a still clip (no motion, below the amplitude gate)', () => {
    const times = Array.from({ length: 24 }, (_, i) => i / FPS)
    const angles = times.map(() => 175) // holding the top — not a rep
    expect(countFromAngleSeries(angles, times)).toBe(0)
  })

  it('returns 0 for tiny jitter below the swing gate', () => {
    const times = Array.from({ length: 36 }, (_, i) => i / FPS)
    const angles = times.map((t) => 170 + 5 * Math.sin(2 * Math.PI * t)) // ±5° wobble
    expect(countFromAngleSeries(angles, times)).toBe(0)
  })

  it('returns 0 when there are too few frames to trust', () => {
    expect(countFromAngleSeries([170, 90], [0, 0.1])).toBe(0)
  })

  it('does not double-count a single dip (refractory + min-down guards)', () => {
    const { angles, times } = pushups(1)
    expect(countFromAngleSeries(angles, times)).toBe(1)
  })
})
