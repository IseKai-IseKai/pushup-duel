import { useEffect, useMemo, useState } from 'react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { useArena } from '../hooks/useArena'
import { dailyTotalsMap, weeklyTotals } from '../lib/stats'
import { lastNDates, weekdayShort, friendlyDate, shortLabel } from '../lib/date'
import { effectiveReps } from '../lib/types'
import type { Profile, Session } from '../lib/types'
import Avatar from '../components/Avatar'
import VideoPlayer from '../components/VideoPlayer'
import { Card, EmptyState, Pill, Spinner } from '../components/ui'
import { CheckIcon, ChartIcon, FlagIcon, PlayIcon } from '../components/icons'

const RANGE = 14

export default function History() {
  const { loading, me, opponent, sessions } = useArena()
  const [replay, setReplay] = useState<Session | null>(null)

  const chartData = useMemo(() => {
    if (!me) return []
    const myMap = dailyTotalsMap(sessions, me.id)
    const oppMap = opponent ? dailyTotalsMap(sessions, opponent.id) : new Map<string, number>()
    return lastNDates(RANGE).map((d) => ({
      date: d,
      label: weekdayShort(d)[0],
      me: myMap.get(d) ?? 0,
      opp: oppMap.get(d) ?? 0,
    }))
  }, [sessions, me, opponent])

  if (loading) {
    return (
      <div className="flex h-[60vh] items-center justify-center">
        <Spinner size={32} />
      </div>
    )
  }
  if (!me) return null

  const ids = [me.id, opponent?.id].filter(Boolean) as string[]
  const week = weeklyTotals(sessions, ids)
  const myWeek = week.find((w) => w.userId === me.id)?.total ?? 0
  const oppWeek = opponent ? (week.find((w) => w.userId === opponent.id)?.total ?? 0) : 0

  const myTotal = sessions.filter((s) => s.user_id === me.id).reduce((a, s) => a + effectiveReps(s), 0)
  const oppTotal = opponent
    ? sessions.filter((s) => s.user_id === opponent.id).reduce((a, s) => a + effectiveReps(s), 0)
    : 0

  const recent = [...sessions]
    .sort((a, b) => +new Date(b.created_at) - +new Date(a.created_at))
    .slice(0, 40)

  return (
    <div className="flex flex-col gap-5">
      <header>
        <h1 className="text-2xl font-extrabold">History</h1>
        <p className="text-sm text-ink-dim">Last {RANGE} days, head to head.</p>
      </header>

      {/* Lifetime + week tallies */}
      <div className="grid grid-cols-2 gap-3">
        <TotalCard name={me.display_name} team="flame" week={myWeek} lifetime={myTotal} />
        <TotalCard
          name={opponent?.display_name ?? 'Rival'}
          team="volt"
          week={oppWeek}
          lifetime={oppTotal}
          dim={!opponent}
        />
      </div>

      {/* Chart */}
      <Card className="p-4">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-bold tracking-wide text-ink-dim uppercase">Daily reps</h2>
          <div className="flex items-center gap-3 text-xs">
            <Legend color="var(--color-flame)" label={me.display_name} />
            {opponent && <Legend color="var(--color-volt)" label={opponent.display_name} />}
          </div>
        </div>
        {sessions.length === 0 ? (
          <EmptyState
            icon={<ChartIcon size={22} />}
            title="No data yet"
            hint="Record your first set to start the chart."
          />
        ) : (
          <ResponsiveContainer width="100%" height={200}>
            <BarChart data={chartData} barGap={2} barCategoryGap="20%">
              <CartesianGrid vertical={false} stroke="var(--color-line)" strokeDasharray="3 3" />
              <XAxis
                dataKey="label"
                tick={{ fill: 'var(--color-ink-faint)', fontSize: 11 }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                tick={{ fill: 'var(--color-ink-faint)', fontSize: 11 }}
                axisLine={false}
                tickLine={false}
                width={24}
              />
              <Tooltip
                cursor={{ fill: 'rgba(255,255,255,0.04)' }}
                contentStyle={{
                  background: 'var(--color-surface-2)',
                  border: '1px solid var(--color-line)',
                  borderRadius: 12,
                  color: 'var(--color-ink)',
                }}
                labelFormatter={(_, payload) => {
                  const d = payload?.[0]?.payload?.date as string | undefined
                  return d ? shortLabel(d) : ''
                }}
                formatter={(value, key) => [
                  value as number,
                  key === 'me' ? me.display_name : (opponent?.display_name ?? 'Rival'),
                ]}
              />
              <Bar dataKey="me" radius={[4, 4, 0, 0]} fill="var(--color-flame)">
                {chartData.map((_, i) => (
                  <Cell key={i} />
                ))}
              </Bar>
              {opponent && <Bar dataKey="opp" radius={[4, 4, 0, 0]} fill="var(--color-volt)" />}
            </BarChart>
          </ResponsiveContainer>
        )}
      </Card>

      {/* Session list */}
      <section className="flex flex-col gap-2">
        <h2 className="text-sm font-bold tracking-wide text-ink-dim uppercase">All sets</h2>
        {recent.length === 0 ? (
          <EmptyState icon={<PlayIcon size={20} />} title="No sets logged yet" />
        ) : (
          recent.map((s) => (
            <SessionRow
              key={s.id}
              session={s}
              author={s.user_id === me.id ? me : opponent}
              isMe={s.user_id === me.id}
              onReplay={() => setReplay(s)}
            />
          ))
        )}
      </section>

      {replay && <ReplayModal session={replay} onClose={() => setReplay(null)} />}
    </div>
  )
}

function Legend({ color, label }: { color: string; label: string }) {
  return (
    <span className="flex items-center gap-1.5 text-ink-dim">
      <span className="h-2.5 w-2.5 rounded-full" style={{ background: color }} />
      {label}
    </span>
  )
}

function TotalCard({
  name,
  team,
  week,
  lifetime,
  dim,
}: {
  name: string
  team: 'flame' | 'volt'
  week: number
  lifetime: number
  dim?: boolean
}) {
  return (
    <Card className={`p-4 ${dim ? 'opacity-50' : ''}`}>
      <p className="truncate text-sm font-semibold">{name}</p>
      <p className={`mt-1 text-3xl font-black ${team === 'flame' ? 'text-flame' : 'text-volt'}`}>{week}</p>
      <p className="text-xs text-ink-faint">this week</p>
      <p className="mt-2 text-xs text-ink-dim">{lifetime.toLocaleString()} all-time</p>
    </Card>
  )
}

function SessionRow({
  session,
  author,
  isMe,
  onReplay,
}: {
  session: Session
  author: Profile | null
  isMe: boolean
  onReplay: () => void
}) {
  return (
    <button
      onClick={onReplay}
      className="glass flex items-center gap-3 rounded-2xl p-3 text-left transition active:scale-[0.99]"
    >
      <Avatar profile={author} size={38} ring={isMe ? 'flame' : 'volt'} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold">{author?.display_name ?? 'Rival'}</p>
        <p className="text-xs text-ink-dim">{friendlyDate(session.session_date)}</p>
      </div>
      <StatusPill status={session.status} reviewed={session.rep_count_final != null} />
      <div className="ml-1 text-right">
        <p className="tnum text-xl font-black">{effectiveReps(session)}</p>
      </div>
      <span className="ml-1 text-ink-faint">
        <PlayIcon size={16} />
      </span>
    </button>
  )
}

function StatusPill({ status, reviewed }: { status: Session['status']; reviewed: boolean }) {
  if (status === 'approved')
    return (
      <Pill tone="good">
        <CheckIcon size={12} />
      </Pill>
    )
  if (status === 'disputed')
    return (
      <Pill tone="bad">
        <FlagIcon size={12} />
      </Pill>
    )
  return <Pill tone="neutral">{reviewed ? 'edited' : 'AI'}</Pill>
}

function ReplayModal({ session, onClose }: { session: Session; onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Set replay"
    >
      <div
        className="w-full max-w-md overflow-hidden rounded-3xl border border-line bg-surface"
        onClick={(e) => e.stopPropagation()}
      >
        <VideoPlayer path={session.video_path} className="aspect-[3/4] w-full bg-black object-contain" controls autoPlay />
        <div className="flex items-center justify-between p-4">
          <div>
            <p className="text-sm text-ink-dim">{friendlyDate(session.session_date)}</p>
            <p className="text-2xl font-black">
              {effectiveReps(session)} <span className="text-sm font-normal text-ink-dim">reps</span>
            </p>
          </div>
          <button onClick={onClose} className="rounded-full bg-surface-2 px-4 py-2 text-sm font-semibold">
            Close
          </button>
        </div>
      </div>
    </div>
  )
}
