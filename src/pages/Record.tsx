import { useCallback, useEffect, useRef, useState } from 'react'
import type { ChangeEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { useArena } from '../hooks/useArena'
import { supabase } from '../lib/supabase'
import { buildVideoPath, deleteVideo, uploadVideo } from '../lib/storage'
import { todayStr } from '../lib/date'
// The AI module pulls in TensorFlow.js (~1.4MB) — load it lazily so it never
// weighs down the app shell, only the Record flow.
import type { ProgressInfo, RepCountResult } from '../ai/repCounter'
import { notifyOpponent } from '../lib/push'
import { feedback } from '../lib/feedback'
import { Button, Card } from '../components/ui'
import FramingGuide from '../components/FramingGuide'
import { ArrowLeftIcon, CameraIcon, CheckIcon, FlipCameraIcon, ImageIcon, RetakeIcon } from '../components/icons'

type Mode = 'camera' | 'preview' | 'processing' | 'done' | 'error'
type Facing = 'environment' | 'user'

const MAX_SECONDS = 90
const FACING_KEY = 'pd-camera-facing'

const loadFacing = (): Facing => {
  try { return localStorage.getItem(FACING_KEY) === 'user' ? 'user' : 'environment' } catch { return 'environment' }
}

export default function Record() {
  const { user, profile } = useAuth()
  const { opponent } = useArena()
  const navigate = useNavigate()

  const [mode, setMode] = useState<Mode>('camera')
  const [facing, setFacing] = useState<Facing>(() => loadFacing())
  const [recording, setRecording] = useState(false)
  const [elapsed, setElapsed] = useState(0)
  const [clip, setClip] = useState<{ blob: Blob; url: string } | null>(null)
  const [camError, setCamError] = useState<string | null>(null)
  const [progress, setProgress] = useState(0)
  const [statusText, setStatusText] = useState('')
  const [result, setResult] = useState<RepCountResult | null>(null)
  const [submitError, setSubmitError] = useState<string | null>(null)

  const liveVideoRef = useRef<HTMLVideoElement>(null)
  const previewVideoRef = useRef<HTMLVideoElement>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const recorderRef = useRef<MediaRecorder | null>(null)
  const chunksRef = useRef<Blob[]>([])
  const timerRef = useRef<number | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  // Warm up MoveNet (and download the TF.js chunk) while the user lines up.
  useEffect(() => {
    void import('../ai/repCounter').then((m) => m.preloadDetector())
  }, [])

  const stopStream = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop())
    streamRef.current = null
  }, [])

  const startCamera = useCallback(async (face: Facing) => {
    setCamError(null)
    // Stop any previous stream first — you can't hold both cameras at once.
    streamRef.current?.getTracks().forEach((t) => t.stop())
    streamRef.current = null
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: face, width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      })
      streamRef.current = stream
      if (liveVideoRef.current) {
        liveVideoRef.current.srcObject = stream
        await liveVideoRef.current.play().catch(() => {})
      }
    } catch {
      setCamError('Camera unavailable. You can still upload a clip from your library.')
    }
  }, [])

  const flipCamera = useCallback(() => {
    if (recording) return // the recorder is bound to the current stream
    const next: Facing = facing === 'environment' ? 'user' : 'environment'
    setFacing(next)
    try { localStorage.setItem(FACING_KEY, next) } catch { /* ignore */ }
    void startCamera(next)
  }, [facing, recording, startCamera])

  // Open the camera whenever we enter camera mode.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- async; state updates land after awaits
    if (mode === 'camera') void startCamera(loadFacing())
    return () => {
      if (mode !== 'camera') stopStream()
    }
  }, [mode, startCamera, stopStream])

  useEffect(() => () => stopStream(), [stopStream])

  function pickRecorderMime(): string {
    const candidates = ['video/mp4', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm']
    return candidates.find((m) => MediaRecorder.isTypeSupported?.(m)) ?? 'video/webm'
  }

  function startRecording() {
    if (!streamRef.current) return
    chunksRef.current = []
    const mime = pickRecorderMime()
    const recorder = new MediaRecorder(streamRef.current, { mimeType: mime })
    recorder.ondataavailable = (e) => e.data.size > 0 && chunksRef.current.push(e.data)
    recorder.onstop = () => {
      const blob = new Blob(chunksRef.current, { type: mime })
      setClip({ blob, url: URL.createObjectURL(blob) })
      setMode('preview')
    }
    recorder.start()
    feedback('tap', 15)
    recorderRef.current = recorder
    setRecording(true)
    setElapsed(0)
    timerRef.current = window.setInterval(() => {
      setElapsed((s) => {
        if (s + 1 >= MAX_SECONDS) stopRecording()
        return s + 1
      })
    }, 1000)
  }

  function stopRecording() {
    if (timerRef.current) window.clearInterval(timerRef.current)
    timerRef.current = null
    if (recorderRef.current && recorderRef.current.state !== 'inactive') recorderRef.current.stop()
    setRecording(false)
  }

  function retake() {
    if (clip) URL.revokeObjectURL(clip.url)
    setClip(null)
    setResult(null)
    setSubmitError(null)
    setMode('camera')
  }

  function onFilePicked(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    stopStream()
    setClip({ blob: file, url: URL.createObjectURL(file) })
    setMode('preview')
  }

  async function submit() {
    if (!clip || !user) return
    setMode('processing')
    setSubmitError(null)
    setProgress(0)

    // 1) Run the AI rep counter (best-effort; failure → manual count of 0).
    let counted: RepCountResult | null
    setStatusText('Analyzing your form with AI…')
    try {
      const { countReps } = await import('../ai/repCounter')
      counted = await countReps(clip.blob, {
        onProgress: (p: ProgressInfo) => setProgress(p.progress),
      })
    } catch {
      counted = null // pose failure — fall back to a manual count pending review
    }

    // 2) Upload the clip.
    setStatusText('Uploading your clip…')
    const path = buildVideoPath(user.id, clip.blob.type)
    try {
      await uploadVideo(path, clip.blob)
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Upload failed.')
      setMode('error')
      return
    }

    // 3) Create the pending session row.
    setStatusText('Posting to the duel…')
    const reps = counted?.reps ?? 0
    const { error } = await supabase.from('sessions').insert({
      user_id: user.id,
      session_date: todayStr(),
      video_path: path,
      rep_count_ai: reps,
      rep_count_final: null,
      status: 'pending',
      reviewed_by: null,
      reviewed_at: null,
    })
    if (error) {
      // The clip uploaded but the row didn't post — delete the orphan so it
      // doesn't linger in storage.
      void deleteVideo(path)
      setSubmitError(error.message)
      setMode('error')
      return
    }

    // 4) Nudge the opponent (best-effort).
    void notifyOpponent({
      title: 'Your move',
      body: `${profile?.display_name ?? 'Your brother'} just logged ${reps} pushups. Don’t get left behind.`,
      url: '/',
    })

    feedback('success', 25)
    setResult(counted)
    setMode('done')
  }

  // ----- Renders ------------------------------------------------------------
  if (mode === 'processing') {
    return <Processing progress={progress} statusText={statusText} />
  }

  if (mode === 'done') {
    return (
      <DoneScreen
        result={result}
        opponentName={opponent?.display_name}
        onHome={() => navigate('/')}
        onAgain={retake}
      />
    )
  }

  if (mode === 'error') {
    return (
      <div className="flex min-h-[70vh] flex-col items-center justify-center gap-4 text-center">
        <h2 className="text-xl font-bold">Something went wrong</h2>
        <p className="max-w-xs text-sm text-ink-dim">{submitError}</p>
        <div className="flex gap-3">
          <Button variant="surface" onClick={() => setMode('preview')}>
            Back
          </Button>
          <Button onClick={submit}>Try again</Button>
        </div>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <header className="flex items-center justify-between">
        <button
          onClick={() => navigate('/')}
          className="inline-flex items-center gap-1 text-sm font-semibold text-ink-dim"
        >
          <ArrowLeftIcon size={16} /> Back
        </button>
        <h1 className="text-lg font-bold">Record your set</h1>
        <div className="w-10" />
      </header>

      <div className="relative aspect-[3/4] w-full overflow-hidden rounded-3xl border border-line bg-black">
        {mode === 'camera' ? (
          <>
            <video
              ref={liveVideoRef}
              className="h-full w-full object-cover"
              style={facing === 'user' ? { transform: 'scaleX(-1)' } : undefined}
              playsInline
              muted
              autoPlay
            />
            <FramingGuide />
            {recording && (
              <div className="absolute left-3 top-3 flex items-center gap-2 rounded-full bg-black/60 px-3 py-1.5 backdrop-blur">
                <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-bad" />
                <span className="font-mono text-sm font-bold text-white">{fmt(elapsed)}</span>
              </div>
            )}
            {camError && (
              <div className="absolute inset-x-3 bottom-3 rounded-xl bg-black/70 p-3 text-center text-xs text-ink-dim backdrop-blur">
                {camError}
              </div>
            )}
          </>
        ) : (
          <video
            ref={previewVideoRef}
            src={clip?.url}
            className="h-full w-full object-contain"
            controls
            playsInline
            loop
          />
        )}
      </div>

      {mode === 'camera' ? (
        <div className="flex flex-col items-center gap-4">
          <div className="flex w-full items-center justify-around">
            <button
              onClick={() => fileInputRef.current?.click()}
              className="flex flex-col items-center gap-1 text-xs font-semibold text-ink-dim"
            >
              <span className="flex h-12 w-12 items-center justify-center rounded-full bg-surface-2 text-ink-dim">
                <ImageIcon size={20} />
              </span>
              Library
            </button>

            <button
              onClick={recording ? stopRecording : startRecording}
              aria-label={recording ? 'Stop recording' : 'Start recording'}
              className="flex h-20 w-20 items-center justify-center rounded-full border-4 border-white/80 transition active:scale-95"
            >
              <span
                className={`bg-bad transition-all ${
                  recording ? 'h-7 w-7 rounded-md' : 'h-16 w-16 rounded-full'
                }`}
              />
            </button>

            <button
              onClick={flipCamera}
              disabled={recording}
              aria-label={facing === 'environment' ? 'Switch to front camera' : 'Switch to back camera'}
              className="flex flex-col items-center gap-1 text-xs font-semibold text-ink-dim transition disabled:opacity-40"
            >
              <span className="flex h-12 w-12 items-center justify-center rounded-full bg-surface-2 text-ink-dim">
                <FlipCameraIcon size={20} />
              </span>
              Flip
            </button>
          </div>
          <p className="text-center text-xs text-ink-faint">
            Front or back camera · whole body in frame · {MAX_SECONDS}s max
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          <Card className="flex items-center gap-3 p-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-volt/15 text-volt">
              <CameraIcon size={18} />
            </span>
            <p className="text-sm text-ink-dim">
              When you submit, AI counts your reps. {opponent?.display_name ?? 'Your brother'} confirms
              the final number.
            </p>
          </Card>
          <div className="flex gap-3">
            <Button variant="surface" fullWidth onClick={retake}>
              <RetakeIcon size={18} /> Re-take
            </Button>
            <Button fullWidth onClick={submit}>
              <CheckIcon size={18} /> Submit set
            </Button>
          </div>
        </div>
      )}

      <input
        ref={fileInputRef}
        type="file"
        accept="video/*"
        className="hidden"
        onChange={onFilePicked}
      />
    </div>
  )
}

function Processing({ progress, statusText }: { progress: number; statusText: string }) {
  const pct = Math.round(progress * 100)
  return (
    <div className="flex min-h-[70vh] flex-col items-center justify-center gap-6 text-center">
      <div className="relative h-32 w-32">
        <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90">
          <circle cx="50" cy="50" r="44" fill="none" stroke="var(--color-surface-2)" strokeWidth="8" />
          <circle
            cx="50"
            cy="50"
            r="44"
            fill="none"
            stroke="var(--color-flame)"
            strokeWidth="8"
            strokeLinecap="round"
            strokeDasharray={2 * Math.PI * 44}
            strokeDashoffset={2 * Math.PI * 44 * (1 - progress)}
            className="transition-all duration-200"
          />
        </svg>
        <div className="absolute inset-0 flex items-center justify-center text-2xl font-black">{pct}%</div>
      </div>
      <div>
        <p className="text-lg font-bold">{statusText}</p>
        <p className="mt-1 text-sm text-ink-dim">Hang tight — counting frame by frame.</p>
      </div>
    </div>
  )
}

function DoneScreen({
  result,
  opponentName,
  onHome,
  onAgain,
}: {
  result: RepCountResult | null
  opponentName?: string
  onHome: () => void
  onAgain: () => void
}) {
  const reps = result?.reps ?? 0
  const failed = result == null
  return (
    <div className="flex min-h-[70vh] flex-col items-center justify-center gap-6 text-center">
      <div>
        <p className="text-xs font-semibold tracking-widest text-ink-faint uppercase">AI estimate</p>
        <div className="tnum animate-count mt-1 text-7xl font-black text-flame">{reps}</div>
        <p className="text-sm font-semibold text-ink-dim">reps</p>
      </div>
      <Card className="max-w-xs p-4">
        {failed ? (
          <p className="text-sm text-ink-dim">
            The AI couldn’t read your form this time — no worries. Your set is posted with a count of 0;
            {' '}
            {opponentName ?? 'your brother'} will watch the clip and set the real number.
          </p>
        ) : result?.lowConfidence ? (
          <p className="text-sm text-ink-dim">
            Low-confidence read (partial body in frame?). {opponentName ?? 'Your brother'} will confirm
            the real count.
          </p>
        ) : (
          <p className="text-sm text-ink-dim">
            Logged! This is an <span className="font-semibold text-ink">AI estimate</span> —{' '}
            {opponentName ?? 'your brother'} reviews the clip and confirms the official number.
          </p>
        )}
      </Card>
      <div className="flex w-full max-w-xs gap-3">
        <Button variant="surface" fullWidth onClick={onAgain}>
          Record again
        </Button>
        <Button fullWidth onClick={onHome}>
          Back to duel
        </Button>
      </div>
    </div>
  )
}

function fmt(s: number): string {
  const m = Math.floor(s / 60)
  const sec = s % 60
  return `${m}:${String(sec).padStart(2, '0')}`
}
