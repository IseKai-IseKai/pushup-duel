// ============================================================================
// Rep counter tuning. Everything that affects how reps are counted lives here
// so it's easy to dial in after watching a few real clips.
//
// The counter is ANGLE-AGNOSTIC: it combines two signals so it works whether
// the phone is side-on OR right in front of you:
//   1. elbow flexion (shoulder–elbow–wrist angle) — strong from the side
//   2. vertical body travel (shoulders rising/falling, scale-normalized) —
//      strong from the front / low angle
// Each clip auto-picks whichever signal(s) actually show clean motion.
//
// The AI is a FIRST PASS, not a referee — the reviewer's manual count is the
// source of truth. Tune these to get "close enough", then iterate.
// ============================================================================

export interface RepCounterConfig {
  /** Frames per second to sample from the video. ~12 is plenty for pushups. */
  sampleFps: number

  /** Longest edge (px) we downscale frames to before pose detection. */
  maxFrameSize: number

  /** Minimum keypoint confidence (0–1) to trust a joint. */
  minKeypointScore: number

  /** Moving-average window (in samples) used to smooth the signal. */
  smoothingWindow: number

  /**
   * Hysteresis on the normalized 0–1 "down-ness" signal (0 = top of a pushup,
   * 1 = bottom). We only flip to "down" above `downLevel` and back to "up"
   * below `upLevel`. The gap rejects jitter so we don't double-count.
   */
  downLevel: number
  upLevel: number

  /**
   * Minimum time (ms) the body must stay "down" before an up-cross counts as a
   * rep. Kills twitches where the signal briefly dips and recovers.
   */
  minDownMs: number

  /**
   * Refractory period (ms) — minimum time between two counted reps. A real
   * pushup takes well over this; it blocks rapid double-counts from noise.
   */
  minRepGapMs: number

  /**
   * Amplitude gates — a signal is only trusted if its real motion exceeds the
   * gate (otherwise it's noise and we ignore it).
   *   elbow: peak-to-peak elbow angle, in degrees
   *   vertical: peak-to-peak shoulder travel, in torso-length units
   */
  minElbowSwingDeg: number
  minVerticalSwing: number

  /**
   * If fewer than this fraction of sampled frames produced a usable pose, we
   * flag the result as low-confidence so the UI nudges a manual review.
   */
  minValidFrameRatio: number
}

export const repCounterConfig: RepCounterConfig = {
  sampleFps: 12,
  maxFrameSize: 256,
  minKeypointScore: 0.3,
  smoothingWindow: 3,
  downLevel: 0.62,
  upLevel: 0.38,
  minDownMs: 200,
  minRepGapMs: 450,
  minElbowSwingDeg: 28,
  minVerticalSwing: 0.12,
  minValidFrameRatio: 0.35,
}
