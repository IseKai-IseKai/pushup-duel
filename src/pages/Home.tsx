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
import Reactions from '../components/Reactions'
import StakeBanner from '../components/StakeBanner'
import RecordsCard from '../components/RecordsCard'
import { computeRecords } from '../lib/achievements'
import type { Reaction } from '../lib/types'
import {
  CameraIcon,
  CheckIcon,
  ChevronRightIcon,
  ClockIcon,
  CrownIcon,
  FlameIcon,
  PlusIcon,
} from '../components/icons'

export default function Home() {
  const { user } = useAuth()
  const { loading, error, me, opponent, sessions, reactions, stakes } = useArena()
  const navigate = useNavigate()

  if (loading) {
    return (
      <div className="flex h-[60vh] items-center justify-center">
        <Spinner size={32} />
      </div>
    )
  }
  if (error) {
    return <EmptyState title="Couldn’t load the arena" hint={error} />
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

  const toReview = opponent
    ? sessions.filter((s) => s.user_id === opponent.id && s.status === 'pending')
    : []
  const myPending = pendingCount(sessions, me.id)

  // Records that today's effort just set/tied (records include today's sets).
  const rec = computeRecords(sessions, me.id)
  const myTodaySets = sessions.filter((s) => s.user_id === me.id && s.session_date === today)
  const todayBestSet = myTodaySets.reduce((m, s) => Math.max(m, effectiveReps(s)), 0)
  const milestones: string[] = []
  if (todayBestSet > 0 && todayBestSet >= rec.bestSet) milestones.push(`Best set ever — ${todayBestSet} reps`)
  if (myToday > 0 && myToday >= rec.bestDay && myToday !== todayBestSet)
    milestones.push(`Biggest day ever — ${myToday} reps`)

  return (
    <div className="flex flex-col gap-5">
      <header className="flex items-center justify-between">
        <div>
          <p className="text-xs font-semibold tracking-wider text-ink-faint uppercase">
            {new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' })}
          </p>
          <h1 className="text-2xl font-black tracking-tight">Today’s Duel</h1>
        </div>
        <Avatar profile={me} size={42} ring="flame" />
      </header>

      {milestones.length > 0 && (
        <Card className="border-win/40 bg-win/10 p-4">
          <p className="flex items-center gap-2 text-sm font-bold text-win">
            <CrownIcon size={18} /> New record today!
          </p>
          <p className="mt-1 text-sm text-ink">{milestones.join(' · ')}</p>
        </Card>
      )}

      <WeekBanner me={me} opponent={opponent} leaderId={weekLeader} week={week} />

      <StakeBanner stakes={stakes} userId={me.id} />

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
            title="Waiting for your rival"
            hint="Your brother hasn’t joined yet. Once he signs in and picks a name, the duel begins."
          />
        </Card>
      )}

      <Button variant={myToday > 0 ? 'surface' : 'primary'} fullWidth onClick={() => navigate('/record')}>
        {myToday > 0 ? <PlusIcon size={18} /> : <CameraIcon size={18} />}
        {myToday > 0 ? 'Log another set' : 'Record today’s set'}
      </Button>

      <RecordsCard sessions={sessions} userId={me.id} />

      {toReview.length > 0 && (
        <section className="flex flex-col gap-2">
          <SectionTitle>
            Needs your review
            <Pill tone="win">{toReview.length}</Pill>
          </SectionTitle>
          {toReview.map((s) => (
            <ReviewRow key={s.id} session={s} opponent={opponent!} onClick={() => navigate(`/review/${s.id}`)} />
          ))}
        </section>
      )}

      {myPending > 0 && (
        <Card className="flex items-center gap-3 p-4">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-surface-2 text-ink-dim">
            <ClockIcon size={18} />
          </span>
          <p className="text-sm text-ink-dim">
            {myPending} of your {myPending === 1 ? 'set is' : 'sets are'} waiting on{' '}
            {opponent?.display_name ?? 'your brother'} to confirm.
          </p>
        </Card>
      )}

      <TodaySets sessions={sessions} me={me} opponent={opponent} reactions={reactions} myId={user?.id} />
    </div>
  )
}

function SectionTitle({ children }: { children: ReactNode }) {
  return (
    <h2 className="flex items-center gap-2 text-xs font-bold tracking-widest text-ink-dim uppercase">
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
      <div className="flex items-center justify-between px-4 py-3">
        <div className="flex items-center gap-3">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-win/15 text-win">
            <CrownIcon size={18} />
          </span>
          <div>
            <p className="text-[11px] font-semibold tracking-wider text-ink-faint uppercase">This week</p>
            <p className="text-sm font-bold">
              {leaderName ? `${leaderName} in front` : 'All square — go win it'}
            </p>
          </div>
        </div>
        <div className="tnum text-right text-xs text-ink-dim">
          <span className="font-bold text-flame">{myTotal}</span>
          <span className="mx-1 text-ink-faint">/</span>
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
        <div className="flex flex-col items-center gap-1">
          <span className="text-[11px] font-black tracking-[0.2em] text-ink-faint">VS</span>
          <span className="h-10 w-px bg-line" />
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
            ? 'Nobody’s moved yet. First one to drop and give twenty.'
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
  const accent = team === 'flame' ? 'text-flame' : 'text-volt'
  return (
    <div className="flex flex-col items-center gap-2 text-center">
      <Avatar profile={profile} size={56} ring={team} />
      <p className="max-w-[8rem] truncate text-sm font-semibold">{profile.display_name}</p>
      <div className={`tnum animate-count text-5xl font-black ${accent}`}>{reps}</div>
      <p className="text-[10px] tracking-wider text-ink-faint uppercase">
        reps{leading ? ' · leading' : ''}
      </p>
      {streak > 0 && (
        <span className="inline-flex items-center gap-1 rounded-full bg-surface-2 px-2 py-0.5 text-xs font-bold text-fire">
          <FlameIcon size={13} />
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
      className="glass flex w-full items-center gap-3 rounded-2xl border-win/25 p-3 text-left transition active:scale-[0.99]"
    >
      <Avatar profile={opponent} size={40} />
      <div className="flex-1">
        <p className="text-sm font-semibold">{opponent.display_name} logged a set</p>
        <p className="text-xs text-ink-dim">
          AI counted <span className="tnum font-bold text-ink">{session.rep_count_ai}</span> ·{' '}
          {friendlyDate(session.session_date)}
        </p>
      </div>
      <span className="inline-flex items-center gap-1 rounded-full bg-win px-3 py-1.5 text-xs font-bold text-bg">
        Review <ChevronRightIcon size={14} />
      </span>
    </button>
  )
}

function TodaySets({
  sessions,
  me,
  opponent,
  reactions,
  myId,
}: {
  sessions: Session[]
  me: Profile
  opponent: Profile | null
  reactions: Reaction[]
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
      <SectionTitle>Today’s sets</SectionTitle>
      {todays.map((s) => (
        <Card key={s.id} className="flex flex-col gap-2.5 p-3">
          <div className="flex items-center gap-3">
            <span
              className="h-2.5 w-2.5 shrink-0 rounded-full"
              style={{ background: s.user_id === myId ? 'var(--color-flame)' : 'var(--color-volt)' }}
            />
            <div className="flex-1">
              <p className="text-sm font-semibold">{nameFor(s.user_id)}</p>
              <p className="text-xs text-ink-dim">
                {new Date(s.created_at).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}
              </p>
            </div>
            <div className="text-right">
              <p className="tnum text-lg font-black">{effectiveReps(s)}</p>
              <StatusPill status={s.status} reviewed={s.rep_count_final != null} />
            </div>
          </div>
          <Reactions sessionId={s.id} reactions={reactions} me={me} />
        </Card>
      ))}
    </section>
  )
}

function StatusPill({ status, reviewed }: { status: Session['status']; reviewed: boolean }) {
  if (status === 'approved')
    return (
      <Pill tone="good">
        <CheckIcon size={12} /> confirmed
      </Pill>
    )
  if (status === 'disputed') return <Pill tone="bad">disputed</Pill>
  return <Pill tone="neutral">{reviewed ? 'reviewed' : 'AI · pending'}</Pill>
}
