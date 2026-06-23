import type { ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { useArena } from '../hooks/useArena'
import { useAuth } from '../context/AuthContext'
import {
  currentStreak,
  dailyTotal,
  pendingCount,
  weeklyTotals,
  weeklyWinner,
} from '../lib/stats'
import { todayStr, friendlyDate } from '../lib/date'
import { effectiveReps } from '../lib/types'
import type { Profile, Session } from '../lib/types'
import Avatar from '../components/Avatar'
import { Button, Card, EmptyState, Pill, Spinner } from '../components/ui'

export default function Home() {
  const { user } = useAuth()
  const { loading, error, me, opponent, sessions } = useArena()
  const navigate = useNavigate()

  if (loading) {
    return (
      <div className="flex h-[60vh] items-center justify-center">
        <Spinner size={32} />
      </div>
    )
  }
  if (error) {
    return <EmptyState emoji="⚠️" title="Couldn’t load the arena" hint={error} />
  }
  if (!me) return null

  const today = todayStr()
  const myToday = dailyTotal(sessions, me.id, today)
  const oppToday = opponent ? dailyTotal(sessions, opponent.id, today) : 0
  const myStreak = currentStreak(sessions, me.id)
  const oppStreak = opponent ? currentStreak(sessions, opponent.id) : 0

  const ids = [me.id, opponent?.id].filter(Boolean) as string[]
  const week = weeklyTotals(sessions, ids)
  const weekLeader = weeklyWinner(sessions, ids)

  // Clips the OTHER person submitted that I still need to review.
  const toReview = opponent
    ? sessions.filter((s) => s.user_id === opponent.id && s.status === 'pending')
    : []
  // My own clips awaiting his review.
  const myPending = pendingCount(sessions, me.id)

  return (
    <div className="flex flex-col gap-5">
      {/* Header */}
      <header className="flex items-center justify-between">
        <div>
          <p className="text-xs font-semibold tracking-wider text-ink-faint uppercase">
            {new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' })}
          </p>
          <h1 className="text-2xl font-extrabold">Today’s Duel</h1>
        </div>
        <Avatar profile={me} size={42} ring="flame" />
      </header>

      {/* Weekly crown banner */}
      <WeekBanner me={me} opponent={opponent} leaderId={weekLeader} week={week} />

      {/* Head-to-head */}
      {opponent ? (
        <VersusCard
          me={me}
          opponent={opponent}
          myToday={myToday}
          oppToday={oppToday}
          myStreak={myStreak}
          oppStreak={oppStreak}
        />
      ) : (
        <Card className="p-5">
          <EmptyState
            emoji="🤜"
            title="Waiting for your rival"
            hint="Your brother hasn’t joined yet. Once he signs in and picks a name, the duel begins."
          />
        </Card>
      )}

      {/* Primary CTA */}
      <Button variant={myToday > 0 ? 'surface' : 'primary'} fullWidth onClick={() => navigate('/record')}>
        {myToday > 0 ? '➕ Log another set' : '🎥 Record today’s set'}
      </Button>

      {/* Needs your review */}
      {toReview.length > 0 && (
        <section className="flex flex-col gap-2">
          <SectionTitle>
            🔍 Needs your review
            <Pill tone="win">{toReview.length}</Pill>
          </SectionTitle>
          {toReview.map((s) => (
            <ReviewRow key={s.id} session={s} opponent={opponent!} onClick={() => navigate(`/review/${s.id}`)} />
          ))}
        </section>
      )}

      {/* Your pending */}
      {myPending > 0 && (
        <Card className="flex items-center gap-3 p-4">
          <span className="text-2xl">⏳</span>
          <p className="text-sm text-ink-dim">
            {myPending} of your {myPending === 1 ? 'set is' : 'sets are'} waiting on{' '}
            {opponent?.display_name ?? 'your brother'} to confirm.
          </p>
        </Card>
      )}

      {/* Today's sets recap */}
      <TodaySets sessions={sessions} me={me} opponent={opponent} myId={user?.id} />
    </div>
  )
}

function SectionTitle({ children }: { children: ReactNode }) {
  return (
    <h2 className="flex items-center gap-2 text-sm font-bold tracking-wide text-ink-dim uppercase">
      {children}
    </h2>
  )
}

function WeekBanner({
  me,
  opponent,
  leaderId,
  week,
}: {
  me: Profile
  opponent: Profile | null
  leaderId: string | null
  week: { userId: string; total: number }[]
}) {
  const myTotal = week.find((w) => w.userId === me.id)?.total ?? 0
  const oppTotal = opponent ? (week.find((w) => w.userId === opponent.id)?.total ?? 0) : 0
  const leaderName =
    leaderId === me.id ? 'You’re' : leaderId === opponent?.id ? `${opponent?.display_name} is` : null

  return (
    <Card className="overflow-hidden">
      <div className="flex items-center justify-between bg-gradient-to-r from-win/15 to-transparent px-4 py-3">
        <div className="flex items-center gap-2">
          <span className="text-xl">👑</span>
          <div>
            <p className="text-xs font-semibold tracking-wide text-ink-faint uppercase">This week</p>
            <p className="text-sm font-bold">
              {leaderName ? `${leaderName} on top` : 'All square — go win it'}
            </p>
          </div>
        </div>
        <div className="text-right text-xs text-ink-dim">
          <span className="font-bold text-flame">{myTotal}</span>
          <span className="mx-1">vs</span>
          <span className="font-bold text-volt">{oppTotal}</span>
        </div>
      </div>
    </Card>
  )
}

function VersusCard({
  me,
  opponent,
  myToday,
  oppToday,
  myStreak,
  oppStreak,
}: {
  me: Profile
  opponent: Profile
  myToday: number
  oppToday: number
  myStreak: number
  oppStreak: number
}) {
  const leading = myToday === oppToday ? 'tie' : myToday > oppToday ? 'me' : 'opp'
  return (
    <Card className="relative overflow-hidden p-5">
      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3">
        <Player profile={me} reps={myToday} streak={myStreak} team="flame" leading={leading === 'me'} />
        <div className="flex flex-col items-center">
          <span className="text-xs font-black tracking-widest text-ink-faint">VS</span>
          {leading === 'tie' ? (
            <span className="mt-1 text-xs font-semibold text-ink-dim">Even</span>
          ) : (
            <span className="mt-1 text-lg">{leading === 'me' ? '🔥' : '😤'}</span>
          )}
        </div>
        <Player
          profile={opponent}
          reps={oppToday}
          streak={oppStreak}
          team="volt"
          leading={leading === 'opp'}
        />
      </div>
      <p className="mt-4 text-center text-xs text-ink-dim">
        {leading === 'tie'
          ? myToday === 0
            ? 'Nobody’s moved yet. First one to drop and give 20. 💪'
            : 'Dead even. One more set breaks the tie.'
          : leading === 'me'
            ? `You’re up by ${myToday - oppToday}. Keep the pressure on.`
            : `${opponent.display_name} leads by ${oppToday - myToday}. Your move.`}
      </p>
    </Card>
  )
}

function Player({
  profile,
  reps,
  streak,
  team,
  leading,
}: {
  profile: Profile
  reps: number
  streak: number
  team: 'flame' | 'volt'
  leading: boolean
}) {
  return (
    <div className="flex flex-col items-center gap-2 text-center">
      <Avatar profile={profile} size={56} ring={team} />
      <p className="max-w-[8rem] truncate text-sm font-semibold">{profile.display_name}</p>
      <div className={`animate-count text-5xl font-black ${team === 'flame' ? 'text-flame' : 'text-volt'}`}>
        {reps}
      </div>
      <p className="text-[10px] tracking-wide text-ink-faint uppercase">reps {leading ? '· leading' : ''}</p>
      {streak > 0 && (
        <span className="inline-flex items-center gap-1 rounded-full bg-surface-2 px-2 py-0.5 text-xs font-bold text-fire">
          <span className="animate-flame">🔥</span>
          {streak}
        </span>
      )}
    </div>
  )
}

function ReviewRow({
  session,
  opponent,
  onClick,
}: {
  session: Session
  opponent: Profile
  onClick: () => void
}) {
  return (
    <button
      onClick={onClick}
      className="flex w-full items-center gap-3 rounded-2xl border border-win/30 bg-win/5 p-3 text-left transition active:scale-[0.99]"
    >
      <Avatar profile={opponent} size={40} />
      <div className="flex-1">
        <p className="text-sm font-semibold">{opponent.display_name} logged a set</p>
        <p className="text-xs text-ink-dim">
          AI counted <span className="font-bold text-ink">{session.rep_count_ai}</span> · {friendlyDate(session.session_date)}
        </p>
      </div>
      <span className="rounded-full bg-win px-3 py-1.5 text-xs font-bold text-bg">Review →</span>
    </button>
  )
}

function TodaySets({
  sessions,
  me,
  opponent,
  myId,
}: {
  sessions: Session[]
  me: Profile
  opponent: Profile | null
  myId?: string
}) {
  const today = todayStr()
  const todays = sessions
    .filter((s) => s.session_date === today)
    .sort((a, b) => +new Date(b.created_at) - +new Date(a.created_at))

  if (todays.length === 0) return null

  const nameFor = (id: string) =>
    id === me.id ? me.display_name : (opponent?.display_name ?? 'Rival')

  return (
    <section className="flex flex-col gap-2">
      <SectionTitle>📋 Today’s sets</SectionTitle>
      {todays.map((s) => (
        <div key={s.id} className="flex items-center gap-3 rounded-2xl border border-line bg-surface p-3">
          <div className="text-xl">{s.user_id === myId ? '🟠' : '🔵'}</div>
          <div className="flex-1">
            <p className="text-sm font-semibold">{nameFor(s.user_id)}</p>
            <p className="text-xs text-ink-dim">
              {new Date(s.created_at).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}
            </p>
          </div>
          <div className="text-right">
            <p className="text-lg font-black">{effectiveReps(s)}</p>
            <StatusPill status={s.status} reviewed={s.rep_count_final != null} />
          </div>
        </div>
      ))}
    </section>
  )
}

function StatusPill({ status, reviewed }: { status: Session['status']; reviewed: boolean }) {
  if (status === 'approved') return <Pill tone="good">✓ confirmed</Pill>
  if (status === 'disputed') return <Pill tone="bad">disputed</Pill>
  return <Pill tone="neutral">{reviewed ? 'reviewed' : 'AI · pending'}</Pill>
}
