import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'
import type { Profile, Session } from '../lib/types'

export interface ArenaData {
  loading: boolean
  error: string | null
  profiles: Profile[]
  sessions: Session[]
  me: Profile | null
  opponent: Profile | null
  reload: () => Promise<void>
}

/**
 * Loads every profile + session (it's a 2-person arena, so "all" is tiny) and
 * keeps `sessions` live via Realtime. Returns convenient `me`/`opponent` refs.
 */
export function useArena(): ArenaData {
  const { user } = useAuth()
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [profiles, setProfiles] = useState<Profile[]>([])
  const [sessions, setSessions] = useState<Session[]>([])

  const reload = useCallback(async () => {
    setError(null)
    const [{ data: profs, error: pErr }, { data: sess, error: sErr }] = await Promise.all([
      supabase.from('profiles').select('*').order('created_at'),
      supabase.from('sessions').select('*').order('created_at', { ascending: false }),
    ])
    if (pErr || sErr) {
      setError((pErr ?? sErr)?.message ?? 'Failed to load.')
    } else {
      setProfiles(profs ?? [])
      setSessions(sess ?? [])
    }
    setLoading(false)
  }, [])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- async fetch; state updates land after await
    void reload()
  }, [reload])

  // Live updates: any insert/update/delete on sessions refreshes the list.
  useEffect(() => {
    const channel = supabase
      .channel('arena-sessions')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'sessions' }, (payload) => {
        setSessions((prev) => {
          if (payload.eventType === 'INSERT') {
            const row = payload.new as Session
            if (prev.some((s) => s.id === row.id)) return prev
            return [row, ...prev]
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
      .on('postgres_changes', { event: '*', schema: 'public', table: 'profiles' }, () => {
        // Profiles change rarely (name/avatar); just refetch them.
        supabase
          .from('profiles')
          .select('*')
          .order('created_at')
          .then(({ data }) => data && setProfiles(data))
      })
      .subscribe()

    return () => {
      void supabase.removeChannel(channel)
    }
  }, [])

  const me = profiles.find((p) => p.id === user?.id) ?? null
  const opponent = profiles.find((p) => p.id !== user?.id) ?? null

  return { loading, error, profiles, sessions, me, opponent, reload }
}
