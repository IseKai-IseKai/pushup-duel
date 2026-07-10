import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'
import type { Profile, Reaction, Session, Stake } from '../lib/types'

export interface ArenaData {
  loading: boolean
  error: string | null
  profiles: Profile[]
  sessions: Session[]
  reactions: Reaction[]
  stakes: Stake[]
  me: Profile | null
  opponent: Profile | null
  reload: () => Promise<void>
}

/**
 * Loads every profile + session + reaction + stake (it's a 2-person arena, so
 * "all" is tiny) and keeps them live via Realtime.
 */
export function useArena(): ArenaData {
  const { user } = useAuth()
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [profiles, setProfiles] = useState<Profile[]>([])
  const [sessions, setSessions] = useState<Session[]>([])
  const [reactions, setReactions] = useState<Reaction[]>([])
  const [stakes, setStakes] = useState<Stake[]>([])

  const reload = useCallback(async () => {
    setError(null)
    try {
      const [profs, sess, reacts, stks] = await Promise.all([
        supabase.from('profiles').select('*').order('created_at'),
        supabase.from('sessions').select('*').order('created_at', { ascending: false }),
        supabase.from('reactions').select('*'),
        supabase.from('stakes').select('*'),
      ])
      if (profs.error || sess.error) {
        setError((profs.error ?? sess.error)?.message ?? 'Failed to load.')
      } else {
        setProfiles(profs.data ?? [])
        setSessions(sess.data ?? [])
        setReactions(reacts.data ?? [])
        setStakes(stks.data ?? [])
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- async fetch; state updates land after await
    void reload()
  }, [reload])

  // Realtime only delivers events while the socket is up — anything that
  // happened while this phone was asleep/offline is missed forever. So on top
  // of the live events we refetch whenever the channel (re)subscribes, the
  // app becomes visible again, or the network comes back. That's what kept
  // scores stale until a full restart when one phone had been off.
  useEffect(() => {
    const onWake = () => {
      if (document.visibilityState === 'visible') void reload()
    }
    document.addEventListener('visibilitychange', onWake)
    window.addEventListener('online', onWake)
    return () => {
      document.removeEventListener('visibilitychange', onWake)
      window.removeEventListener('online', onWake)
    }
  }, [reload])

  // The mount effect above already does the first fetch, so skip the initial
  // SUBSCRIBED refetch and only reload on genuine *re*connects.
  const subscribedOnce = useRef(false)

  useEffect(() => {
    // Unique channel name per mount — duplicate topics on one client collide.
    const channel = supabase
      .channel(`arena-${Math.random().toString(36).slice(2)}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'sessions' }, (payload) => {
        setSessions((prev) => {
          if (payload.eventType === 'INSERT') {
            const row = payload.new as Session
            return prev.some((s) => s.id === row.id) ? prev : [row, ...prev]
          }
          if (payload.eventType === 'UPDATE') {
            const row = payload.new as Session
            return prev.map((s) => (s.id === row.id ? row : s))
          }
          if (payload.eventType === 'DELETE') {
            const old = payload.old as Session
            return prev.filter((s) => s.id !== old.id)
          }
          return prev
        })
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'reactions' }, (payload) => {
        setReactions((prev) => {
          if (payload.eventType === 'INSERT') {
            const row = payload.new as Reaction
            return prev.some((r) => r.id === row.id) ? prev : [...prev, row]
          }
          if (payload.eventType === 'DELETE') {
            const old = payload.old as Reaction
            return prev.filter((r) => r.id !== old.id)
          }
          return prev
        })
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'stakes' }, () => {
        supabase
          .from('stakes')
          .select('*')
          .then(({ data }) => data && setStakes(data))
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'profiles' }, () => {
        supabase
          .from('profiles')
          .select('*')
          .order('created_at')
          .then(({ data }) => data && setProfiles(data))
      })
      .subscribe((status) => {
        // Fires on the initial join AND every rejoin after a dropped socket.
        // Skip the first (the mount fetch covered it); refetch on rejoins so
        // anything missed while disconnected is picked up.
        if (status !== 'SUBSCRIBED') return
        if (subscribedOnce.current) void reload()
        else subscribedOnce.current = true
      })

    return () => {
      void supabase.removeChannel(channel)
    }
  }, [reload])

  const me = profiles.find((p) => p.id === user?.id) ?? null
  const opponent = profiles.find((p) => p.id !== user?.id) ?? null

  return { loading, error, profiles, sessions, reactions, stakes, me, opponent, reload }
}
