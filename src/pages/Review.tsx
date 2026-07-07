import { useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'
import type { Profile, Session } from '../lib/types'
import { friendlyDate } from '../lib/date'
import VideoPlayer from '../components/VideoPlayer'
import type { VideoPlayerHandle } from '../components/VideoPlayer'
import { feedback } from '../lib/feedback'
import Avatar from '../components/Avatar'
import { Button, Card, Spinner } from '../components/ui'
import { ArrowLeftIcon, CheckIcon, FlagIcon } from '../components/icons'

export default function Review() {
  const { sessionId } = useParams<{ sessionId: string }>()
  const { user } = useAuth()
  const navigate = useNavigate()

  const [session, setSession] = useState<Session | null>(null)
  const [author, setAuthor] = useState<Profile | null>(null)
  const [count, setCount] = useState(0)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState<'approve' | 'dispute' | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [slowMo, setSlowMo] = useState(false)
  const playerRef = useRef<VideoPlayerHandle>(null)

  const step = (delta: number) => {
    const el = playerRef.current?.el
    if (el) el.currentTime = Math.max(0, el.currentTime + delta)
  }
  const toggleSlowMo = () => {
    const el = playerRef.current?.el
    if (!el) return
    const next = !slowMo
    el.playbackRate = next ? 0.5 : 1
    setSlowMo(next)
  }

  useEffect(() => {
    let active = true
    ;(async () => {
      if (!sessionId) return
      const { data: s, error: sErr } = await supabase
        .from('sessions')
        .select('*')
        .eq('id', sessionId)
        .maybeSingle()
      if (!active) return
      if (sErr || !s) {
        setError('Clip not found.')
        setLoading(false)
        return
      }
      setSession(s)
      setCount(s.rep_count_final ?? s.rep_count_ai)
      const { data: p } = await supabase.from('profiles').select('*').eq('id', s.user_id).maybeSingle()
      if (active) {
        setAuthor(p ?? null)
        setLoading(false)
      }
    })()
    return () => {
      active = false
    }
  }, [sessionId])

  const isOwnClip = session && user && session.user_id === user.id

  async function approve() {
    if (!session || !user) return
    setSaving('approve')
    setError(null)
    const { error } = await supabase
      .from('sessions')
      .update({
        rep_count_final: count,
        status: 'approved',
        reviewed_by: user.id,
        reviewed_at: new Date().toISOString(),
      })
      .eq('id', session.id)
    setSaving(null)
    if (error) setError(error.message)
    else {
      feedback('win', 25)
      navigate('/')
    }
  }

  async function dispute() {
    if (!session || !user) return
    setSaving('dispute')
    setError(null)
    const { error } = await supabase
      .from('sessions')
      .update({
        rep_count_final: null,
        status: 'disputed',
        reviewed_by: user.id,
        reviewed_at: new Date().toISOString(),
      })
      .eq('id', session.id)
    setSaving(null)
    if (error) setError(error.message)
    else navigate('/')
  }

  if (loading) {
    return (
      <div className="flex min-h-dvh items-center justify-center">
        <Spinner size={32} />
      </div>
    )
  }

  if (!session) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-4 p-6 text-center">
        <p className="font-semibold">{error ?? 'Clip not found.'}</p>
        <Button variant="surface" onClick={() => navigate('/')}>
          Back home
        </Button>
      </div>
    )
  }

  const edited = count !== session.rep_count_ai

  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col">
      <header className="safe-top flex items-center justify-between px-4 py-3">
        <button
          onClick={() => navigate('/')}
          className="inline-flex items-center gap-1 text-sm font-semibold text-ink-dim"
        >
          <ArrowLeftIcon size={16} /> Close
        </button>
        <h1 className="text-base font-bold">Review the set</h1>
        <div className="w-12" />
      </header>

      <div className="flex flex-1 flex-col gap-4 px-4 pb-6">
        {/* Author */}
        <div className="flex items-center gap-3">
          <Avatar profile={author} size={40} ring="volt" />
          <div>
            <p className="font-semibold">{author?.display_name ?? 'Rival'}’s set</p>
            <p className="text-xs text-ink-dim">{friendlyDate(session.session_date)}</p>
          </div>
        </div>

        {/* Scrubbable clip + slow-mo / frame stepping for accurate counting */}
        <div className="overflow-hidden rounded-2xl border border-line bg-black">
          <VideoPlayer ref={playerRef} path={session.video_path} className="aspect-[3/4] w-full object-contain" controls />
        </div>
        <div className="-mt-1 flex items-center justify-center gap-2">
          <PlaybackBtn onClick={() => step(-0.5)} label="Step back half a second">−0.5s</PlaybackBtn>
          <button
            onClick={toggleSlowMo}
            aria-pressed={slowMo}
            className={`rounded-full px-4 py-2 text-sm font-bold transition active:scale-95 ${
              slowMo ? 'bg-volt text-bg' : 'bg-surface-2 text-ink-dim hover:text-ink'
            }`}
          >
            {slowMo ? '0.5× slow-mo' : '1× speed'}
          </button>
          <PlaybackBtn onClick={() => step(0.5)} label="Step forward half a second">+0.5s</PlaybackBtn>
        </div>

        {/* AI estimate + manual override */}
        <Card className="p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold tracking-wide text-ink-faint uppercase">AI estimate</p>
              <p className="text-sm text-ink-dim">Scrub the clip and set the real count.</p>
            </div>
            <span className="tnum rounded-full bg-surface-2 px-3 py-1 text-sm font-bold text-ink-dim">
              AI {session.rep_count_ai}
            </span>
          </div>

          <div className="mt-4 flex items-center justify-center gap-5">
            <StepBtn label="−" onClick={() => setCount((c) => Math.max(0, c - 1))} />
            <div className="flex flex-col items-center">
              <input
                type="number"
                inputMode="numeric"
                value={count}
                onChange={(e) => setCount(Math.max(0, Math.min(999, Number(e.target.value) || 0)))}
                className="tnum w-28 bg-transparent text-center text-6xl font-black text-ink outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"
              />
              <span className="text-xs tracking-wide text-ink-faint uppercase">
                official reps {edited && '· edited'}
              </span>
            </div>
            <StepBtn label="+" onClick={() => setCount((c) => Math.min(999, c + 1))} />
          </div>
        </Card>

        {error && <p className="text-center text-sm text-bad">{error}</p>}

        {isOwnClip ? (
          <Card className="p-4 text-center text-sm text-ink-dim">
            This is your own set — your brother confirms it. You can’t review your own clips.
          </Card>
        ) : (
          <div className="mt-auto flex flex-col gap-3">
            <Button variant="volt" fullWidth disabled={saving !== null} onClick={approve}>
              <CheckIcon size={18} />
              {saving === 'approve' ? 'Saving…' : edited ? `Approve ${count} reps` : 'Approve — looks right'}
            </Button>
            <Button variant="danger" fullWidth disabled={saving !== null} onClick={dispute}>
              <FlagIcon size={18} />
              {saving === 'dispute' ? 'Saving…' : 'Dispute — make him re-record'}
            </Button>
            <p className="text-center text-xs text-ink-faint">
              Disputing clears the count and asks {author?.display_name ?? 'him'} to record a cleaner set.
            </p>
          </div>
        )}
      </div>
    </div>
  )
}

function PlaybackBtn({
  children,
  label,
  onClick,
}: {
  children: string
  label: string
  onClick: () => void
}) {
  return (
    <button
      onClick={onClick}
      aria-label={label}
      className="tnum rounded-full bg-surface-2 px-3.5 py-2 text-sm font-semibold text-ink-dim transition hover:text-ink active:scale-95"
    >
      {children}
    </button>
  )
}

function StepBtn({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className="flex h-14 w-14 items-center justify-center rounded-full border border-line bg-surface-2 text-3xl font-bold text-ink transition active:scale-90"
    >
      {label}
    </button>
  )
}
