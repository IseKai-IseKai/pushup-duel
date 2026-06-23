// ============================================================================
// Rep counter tuning. Everything that affects how reps are counted lives here
// so it's easy to dial in after watching a few real clips.
//
// The AI is a FIRST PASS, not a referee — the reviewer's manual count is the
// source of truth. Tune these to get "close enough", then iterate.
// ============================================================================

export interface RepCounterConfig {
  /** Frames per second to sample from the video. ~12 is plenty for pushups. */
  sampleFps: number

  /** Longest edge (px) we downscale frames to before pose detection. */
  maxFrameSize: number

  /** Minimum keypoint confidence (0–1) to trust a shoulder/elbow/wrist point. */
  minKeypointScore: number

  /**
   * Elbow-angle hysteresis (degrees). Arms straight ≈ 180°, deep pushup ≈ 70–90°.
   * We only flip to "down" below `downAngle` and back to "up" above `upAngle`.
   * The gap between them rejects jitter so we don't double-count.
   */
  downAngle: number
  upAngle: number

  /** Moving-average window (in samples) used to smooth the angle signal. */
  smoothingWindow: number

  /**
   * Minimum time (ms) the body must stay "down" before an up-cross counts as a
   * rep. Kills twitches where the angle briefly dips and recovers.
   */
  minDownMs: number

  /**
   * If fewer than this fraction of sampled frames produced a usable angle, we
   * flag the result as low-confidence so the UI nudges a manual review.
   */
  minValidFrameRatio: number
}

export const repCounterConfig: RepCounterConfig = {
  sampleFps: 12,
  maxFrameSize: 256,
  minKeypointScore: 0.3,
  downAngle: 95,
  upAngle: 150,
  smoothingWindow: 3,
  minDownMs: 250,
  minValidFrameRatio: 0.35,
}
