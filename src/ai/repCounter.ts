// ============================================================================
// MoveNet (SinglePose Lightning) pushup rep counter — runs entirely client-side.
//
// Pipeline:
//   1. Decode the clip frame-by-frame via a hidden <video> + <canvas>.
//   2. Sample ~sampleFps frames; run MoveNet on each.
//   3. Track the elbow angle (shoulder–elbow–wrist), smoothed.
//   4. Count a rep on each full down→up cycle using hysteresis thresholds.
//
// Tuning lives in repCounter.config.ts.
// ============================================================================

import * as tf from '@tensorflow/tfjs-core'
import '@tensorflow/tfjs-backend-webgl'
import * as poseDetection from '@tensorflow-models/pose-detection'
import { repCounterConfig } from './repCounter.config'
import type { RepCounterConfig } from './repCounter.config'

export interface RepCountResult {
  reps: number
  /** 0–1 — how much of the clip yielded a usable pose signal. */
  confidence: number
  /** True when too little of the clip was usable; UI should nudge manual review. */
  lowConfidence: boolean
  /** Smoothed elbow-angle samples (for an optional debug sparkline). */
  angleSeries: number[]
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
      return poseDetection.createDetector(poseDetection.SupportedModels.MoveNet, {
        modelType: poseDetection.movenet.modelType.SINGLEPOSE_LIGHTNING,
      })
    })()
  }
  return detectorPromise
}

/** Warm the model up ahead of time (e.g. while the user is still recording). */
export function preloadDetector(): void {
  void getDetector().catch(() => {
    // a failed preload just means we retry on demand
    detectorPromise = null
  })
}

/**
 * Loads MoveNet and runs one inference on a blank frame — proves the model
 * actually initializes and runs in this browser. Used for diagnostics.
 */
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
  const smoothed = smooth(angles, cfg.smoothingWindow)
  return runStateMachine(smoothed, times, cfg).reps
}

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
  return angles.reduce((a, b) => a + b, 0) / angles.length
}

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

    // Downscale frames to keep detection fast.
    const scale = Math.min(1, cfg.maxFrameSize / Math.max(video.videoWidth, video.videoHeight))
    canvas.width = Math.round(video.videoWidth * scale)
    canvas.height = Math.round(video.videoHeight * scale)

    const step = 1 / cfg.sampleFps
    const rawAngles: (number | null)[] = []
    const times: number[] = []

    for (let t = 0; t < duration; t += step) {
      if (opts.signal?.aborted) throw new DOMException('Aborted', 'AbortError')
      await seek(video, t)
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height)
      const poses = await detector.estimatePoses(canvas, { maxPoses: 1, flipHorizontal: false })
      const angle = poses[0] ? elbowAngle(poses[0].keypoints, cfg.minKeypointScore) : null
      rawAngles.push(angle)
      times.push(t)
      opts.onProgress?.({ progress: Math.min(1, t / duration), reps: 0 })
    }

    const angles = smooth(rawAngles, cfg.smoothingWindow)
    const { reps } = runStateMachine(angles, times, cfg)

    const validFrames = rawAngles.filter((a) => a != null).length
    const confidence = rawAngles.length ? validFrames / rawAngles.length : 0

    opts.onProgress?.({ progress: 1, reps })

    return {
      reps,
      confidence,
      lowConfidence: confidence < cfg.minValidFrameRatio,
      angleSeries: angles,
      framesAnalyzed: rawAngles.length,
      durationSec: duration,
    }
  } finally {
    cleanup()
  }
}

/** Hysteresis state machine: count a rep on each full down→up cycle. */
function runStateMachine(angles: number[], times: number[], cfg: RepCounterConfig): { reps: number } {
  let reps = 0
  let state: 'up' | 'down' = 'up'
  let downEnteredAt = 0

  for (let i = 0; i < angles.length; i++) {
    const a = angles[i]
    if (Number.isNaN(a)) continue
    if (state === 'up' && a < cfg.downAngle) {
      state = 'down'
      downEnteredAt = times[i] * 1000
    } else if (state === 'down' && a > cfg.upAngle) {
      const heldMs = times[i] * 1000 - downEnteredAt
      if (heldMs >= cfg.minDownMs) reps += 1
      state = 'up'
    }
  }
  return { reps }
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
