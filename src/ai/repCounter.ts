// ============================================================================
// MoveNet (SinglePose Lightning) pushup rep counter — runs entirely client-side.
//
// Angle-agnostic: works whether the phone is side-on OR right in front of you.
// Pipeline:
//   1. Decode the clip frame-by-frame via a hidden <video> + <canvas>.
//   2. Sample ~sampleFps frames; run MoveNet on each.
//   3. Build two "down-ness" signals per frame:
//        a. elbow flexion (shoulder–elbow–wrist) — strong from the side
//        b. vertical body travel (shoulder height ÷ torso length) — strong head-on
//   4. Normalize + gate each signal, combine the trustworthy ones, and count a
//      rep on each full down→up cycle with hysteresis.
//
// Tuning lives in repCounter.config.ts.
// ============================================================================

import * as tf from '@tensorflow/tfjs-core'
import '@tensorflow/tfjs-backend-webgl'
import * as poseDetection from '@tensorflow-models/pose-detection'
import { repCounterConfig } from './repCounter.config'
import type { RepCounterConfig } from './repCounter.config'

export type SignalUsed = 'elbow' | 'vertical' | 'both' | 'none'

export interface RepCountResult {
  reps: number
  /** 0–1 — how much of the clip yielded a usable pose. */
  confidence: number
  /** True when too little of the clip was usable; UI should nudge manual review. */
  lowConfidence: boolean
  /** Which motion signal(s) the count was based on. */
  signalUsed: SignalUsed
  /** The combined 0–1 down-ness signal (for an optional debug sparkline). */
  signal: number[]
  framesAnalyzed: number
  durationSec: number
}

export interface ProgressInfo {
  progress: number // 0–1
  reps: number
}

let detectorPromise: Promise<poseDetection.PoseDetector> | null = null

/** Lazily create (and reuse) a single MoveNet detector. */
async function getDetector(): Promise<poseDetection.PoseDetector> {
  if (!detectorPromise) {
    detectorPromise = (async () => {
      await tf.setBackend('webgl')
      await tf.ready()
      // Thunder is notably more accurate than Lightning. We process clips
      // offline (not realtime), so the extra inference cost is worth it.
      return poseDetection.createDetector(poseDetection.SupportedModels.MoveNet, {
        modelType: poseDetection.movenet.modelType.SINGLEPOSE_THUNDER,
      })
    })()
  }
  return detectorPromise
}

/** Warm the model up ahead of time (e.g. while the user is still recording). */
export function preloadDetector(): void {
  void getDetector().catch(() => {
    detectorPromise = null
  })
}

/** Loads MoveNet and runs one inference on a blank frame — diagnostics only. */
export async function selfTest(): Promise<{ backend: string; ran: boolean }> {
  const detector = await getDetector()
  const c = document.createElement('canvas')
  c.width = 192
  c.height = 192
  await detector.estimatePoses(c, { maxPoses: 1 })
  return { backend: tf.getBackend(), ran: true }
}

/**
 * Pure rep-counting from a series of elbow angles (degrees) + sample times
 * (seconds). Exposed so the exact counting logic is testable without a video.
 */
export function countFromAngleSeries(
  angles: number[],
  times: number[],
  config: Partial<RepCounterConfig> = {},
): number {
  const cfg = { ...repCounterConfig, ...config }
  const downRaw = angles.map((a) => 180 - a) // bent = bigger = "down"
  const sig = buildSignal(downRaw, cfg.smoothingWindow, cfg.minElbowSwingDeg)
  if (!sig) return 0
  return countCycles(sig.signal, times, cfg)
}

// ---------------------------------------------------------------------------
// Pose feature extraction
// ---------------------------------------------------------------------------

interface XY {
  x: number
  y: number
  score: number
}

function kp(keypoints: poseDetection.Keypoint[], name: string): XY | null {
  const k = keypoints.find((p) => p.name === name)
  if (!k) return null
  return { x: k.x, y: k.y, score: k.score ?? 0 }
}

function avg(ns: number[]): number {
  return ns.reduce((a, b) => a + b, 0) / ns.length
}

/** Interior angle at `b` formed by points a–b–c, in degrees. */
function angleAt(a: XY, b: XY, c: XY): number {
  const v1x = a.x - b.x
  const v1y = a.y - b.y
  const v2x = c.x - b.x
  const v2y = c.y - b.y
  const dot = v1x * v2x + v1y * v2y
  const m1 = Math.hypot(v1x, v1y)
  const m2 = Math.hypot(v2x, v2y)
  if (m1 === 0 || m2 === 0) return NaN
  const cos = Math.max(-1, Math.min(1, dot / (m1 * m2)))
  return (Math.acos(cos) * 180) / Math.PI
}

/** Best available elbow angle for this pose, or null if neither side is confident. */
function elbowAngle(keypoints: poseDetection.Keypoint[], minScore: number): number | null {
  const sides: [string, string, string][] = [
    ['left_shoulder', 'left_elbow', 'left_wrist'],
    ['right_shoulder', 'right_elbow', 'right_wrist'],
  ]
  const angles: number[] = []
  for (const [s, e, w] of sides) {
    const shoulder = kp(keypoints, s)
    const elbow = kp(keypoints, e)
    const wrist = kp(keypoints, w)
    if (!shoulder || !elbow || !wrist) continue
    if (shoulder.score < minScore || elbow.score < minScore || wrist.score < minScore) continue
    const ang = angleAt(shoulder, elbow, wrist)
    if (!Number.isNaN(ang)) angles.push(ang)
  }
  if (angles.length === 0) return null
  return avg(angles)
}

/**
 * Scale-normalized vertical position of the shoulders: shoulder-height ÷ torso
 * length (shoulder→hip), falling back to shoulder width. Bigger = lower in the
 * frame = deeper into a pushup. Scale-invariant so it survives any camera
 * distance / angle. null when not enough confident keypoints.
 */
function verticalDownness(keypoints: poseDetection.Keypoint[], minScore: number): number | null {
  const ls = kp(keypoints, 'left_shoulder')
  const rs = kp(keypoints, 'right_shoulder')
  const shoulders = [ls, rs].filter((p): p is XY => !!p && p.score >= minScore)
  if (shoulders.length === 0) return null

  const shY = avg(shoulders.map((p) => p.y))
  const shX = avg(shoulders.map((p) => p.x))

  const lh = kp(keypoints, 'left_hip')
  const rh = kp(keypoints, 'right_hip')
  const hips = [lh, rh].filter((p): p is XY => !!p && p.score >= minScore)

  let scale = 0
  if (hips.length) {
    const hY = avg(hips.map((p) => p.y))
    const hX = avg(hips.map((p) => p.x))
    scale = Math.hypot(hX - shX, hY - shY) // torso length
  } else if (ls && rs && ls.score >= minScore && rs.score >= minScore) {
    scale = Math.hypot(ls.x - rs.x, ls.y - rs.y) // shoulder width
  }
  if (scale <= 1) return null
  return shY / scale
}

// ---------------------------------------------------------------------------
// Signal processing
// ---------------------------------------------------------------------------

/** Moving average smoothing over a window of samples (ignores NaNs). */
function smooth(series: (number | null)[], window: number): number[] {
  const out: number[] = []
  for (let i = 0; i < series.length; i++) {
    let sum = 0
    let n = 0
    for (let j = Math.max(0, i - window + 1); j <= i; j++) {
      const v = series[j]
      if (v != null && !Number.isNaN(v)) {
        sum += v
        n += 1
      }
    }
    out.push(n > 0 ? sum / n : NaN)
  }
  return out
}

function percentile(values: number[], p: number): number {
  if (!values.length) return NaN
  const s = [...values].sort((a, b) => a - b)
  const idx = Math.min(s.length - 1, Math.max(0, Math.round((p / 100) * (s.length - 1))))
  return s[idx]
}

/**
 * Linearly fill NaN gaps (missed/low-confidence frames) so a few dropped poses
 * don't break the rep cycle. Leading/trailing gaps clamp to the nearest value.
 */
function interpolateGaps(series: (number | null)[]): number[] {
  const out = series.map((v) => (v == null || Number.isNaN(v) ? NaN : v))
  const firstValid = out.findIndex((v) => !Number.isNaN(v))
  if (firstValid === -1) return out
  let lastValid = out.length - 1
  while (lastValid >= 0 && Number.isNaN(out[lastValid])) lastValid--
  for (let i = 0; i < firstValid; i++) out[i] = out[firstValid]
  for (let i = lastValid + 1; i < out.length; i++) out[i] = out[lastValid]
  let i = firstValid
  while (i <= lastValid) {
    if (!Number.isNaN(out[i])) {
      i++
      continue
    }
    const start = i - 1
    let end = i
    while (Number.isNaN(out[end])) end++
    const a = out[start]
    const b = out[end]
    for (let j = start + 1; j < end; j++) out[j] = a + (b - a) * ((j - start) / (end - start))
    i = end
  }
  return out
}

/** 3-tap median filter — kills single-frame keypoint jumps before smoothing. */
function median3(arr: number[]): number[] {
  const out = arr.slice()
  for (let i = 1; i < arr.length - 1; i++) {
    const a = arr[i - 1]
    const b = arr[i]
    const c = arr[i + 1]
    out[i] = Math.max(Math.min(a, b), Math.min(Math.max(a, b), c))
  }
  return out
}

/**
 * Clean a raw "down-ness" series (interpolate gaps → median → moving average),
 * gate it by amplitude (reject still/noisy clips), and normalize to 0–1.
 * Returns null if the signal is untrustworthy (too few frames / too little motion).
 */
function buildSignal(
  raw: (number | null)[],
  smoothWindow: number,
  minAmplitude: number,
): { signal: number[]; amplitude: number } | null {
  const valid = raw.filter((v) => v != null && !Number.isNaN(v))
  if (valid.length < 4) return null
  const filled = interpolateGaps(raw)
  const sm = smooth(median3(filled), smoothWindow)
  const present = sm.filter((v) => !Number.isNaN(v))
  if (present.length < 4) return null
  const lo = percentile(present, 10)
  const hi = percentile(present, 90)
  const amplitude = hi - lo
  if (amplitude < minAmplitude || amplitude <= 0) return null
  const signal = sm.map((v) => (Number.isNaN(v) ? NaN : Math.max(0, Math.min(1, (v - lo) / amplitude))))
  return { signal, amplitude }
}

/**
 * Hysteresis state machine on a 0–1 signal: count a rep per full down→up cycle,
 * requiring a minimum "down" hold AND a refractory gap since the last rep.
 */
function countCycles(signal: number[], times: number[], cfg: RepCounterConfig): number {
  let reps = 0
  let state: 'up' | 'down' = 'up'
  let downEnteredAt = 0
  let lastRepAt = -1e9
  for (let i = 0; i < signal.length; i++) {
    const v = signal[i]
    if (Number.isNaN(v)) continue
    if (state === 'up' && v > cfg.downLevel) {
      state = 'down'
      downEnteredAt = times[i] * 1000
    } else if (state === 'down' && v < cfg.upLevel) {
      const tNow = times[i] * 1000
      if (tNow - downEnteredAt >= cfg.minDownMs && tNow - lastRepAt >= cfg.minRepGapMs) {
        reps += 1
        lastRepAt = tNow
      }
      state = 'up'
    }
  }
  return reps
}

// ---------------------------------------------------------------------------
// Main entry
// ---------------------------------------------------------------------------

interface CountOptions {
  config?: Partial<RepCounterConfig>
  onProgress?: (info: ProgressInfo) => void
  signal?: AbortSignal
}

/**
 * Analyze a recorded pushup clip and return an estimated rep count.
 * Throws if the video can't be decoded; callers should fall back to a manual count.
 */
export async function countReps(source: Blob | string, opts: CountOptions = {}): Promise<RepCountResult> {
  const cfg = { ...repCounterConfig, ...opts.config }
  const detector = await getDetector()

  const url = typeof source === 'string' ? source : URL.createObjectURL(source)
  const video = document.createElement('video')
  video.muted = true
  video.playsInline = true
  video.preload = 'auto'
  video.src = url
  video.crossOrigin = 'anonymous'

  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!

  const cleanup = () => {
    if (typeof source !== 'string') URL.revokeObjectURL(url)
    video.removeAttribute('src')
    video.load()
  }

  try {
    await waitFor(video, 'loadedmetadata')
    const duration = Number.isFinite(video.duration) ? video.duration : 0
    if (!duration) throw new Error('Could not read video duration.')

    const scale = Math.min(1, cfg.maxFrameSize / Math.max(video.videoWidth, video.videoHeight))
    canvas.width = Math.round(video.videoWidth * scale)
    canvas.height = Math.round(video.videoHeight * scale)

    const step = 1 / cfg.sampleFps
    const elbowDownRaw: (number | null)[] = []
    const vertRaw: (number | null)[] = []
    const times: number[] = []

    for (let t = 0; t < duration; t += step) {
      if (opts.signal?.aborted) throw new DOMException('Aborted', 'AbortError')
      await seek(video, t)
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height)
      const poses = await detector.estimatePoses(canvas, { maxPoses: 1, flipHorizontal: false })
      const keypoints = poses[0]?.keypoints
      const angle = keypoints ? elbowAngle(keypoints, cfg.minKeypointScore) : null
      const vert = keypoints ? verticalDownness(keypoints, cfg.minKeypointScore) : null
      elbowDownRaw.push(angle == null ? null : 180 - angle)
      vertRaw.push(vert)
      times.push(t)
      opts.onProgress?.({ progress: Math.min(1, t / duration), reps: 0 })
    }

    const elbowSig = buildSignal(elbowDownRaw, cfg.smoothingWindow, cfg.minElbowSwingDeg)
    const vertSig = buildSignal(vertRaw, cfg.smoothingWindow, cfg.minVerticalSwing)

    let combined: number[] = []
    let signalUsed: SignalUsed = 'none'
    if (elbowSig && vertSig) {
      combined = elbowSig.signal.map((e, i) => {
        const v = vertSig.signal[i]
        const vals = [e, v].filter((x) => !Number.isNaN(x))
        return vals.length ? avg(vals) : NaN
      })
      signalUsed = 'both'
    } else if (elbowSig) {
      combined = elbowSig.signal
      signalUsed = 'elbow'
    } else if (vertSig) {
      combined = vertSig.signal
      signalUsed = 'vertical'
    }

    const reps = signalUsed === 'none' ? 0 : countCycles(combined, times, cfg)

    const validFrames = times.filter((_, i) => elbowDownRaw[i] != null || vertRaw[i] != null).length
    const confidence = times.length ? validFrames / times.length : 0

    opts.onProgress?.({ progress: 1, reps })

    return {
      reps,
      confidence,
      lowConfidence: signalUsed === 'none' || confidence < cfg.minValidFrameRatio,
      signalUsed,
      signal: combined,
      framesAnalyzed: times.length,
      durationSec: duration,
    }
  } finally {
    cleanup()
  }
}

function waitFor(el: HTMLMediaElement, event: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const ok = () => {
      cleanup()
      resolve()
    }
    const err = () => {
      cleanup()
      reject(new Error(`Video failed to load (${event}).`))
    }
    const cleanup = () => {
      el.removeEventListener(event, ok)
      el.removeEventListener('error', err)
    }
    el.addEventListener(event, ok, { once: true })
    el.addEventListener('error', err, { once: true })
  })
}

/** Seek to a timestamp and resolve once the frame is ready. */
function seek(video: HTMLVideoElement, time: number): Promise<void> {
  return new Promise((resolve, reject) => {
    const onSeeked = () => {
      cleanup()
      resolve()
    }
    const onError = () => {
      cleanup()
      reject(new Error('Seek failed.'))
    }
    const cleanup = () => {
      video.removeEventListener('seeked', onSeeked)
      video.removeEventListener('error', onError)
    }
    video.addEventListener('seeked', onSeeked, { once: true })
    video.addEventListener('error', onError, { once: true })
    video.currentTime = Math.min(time, (video.duration || time) - 0.001)
  })
}
