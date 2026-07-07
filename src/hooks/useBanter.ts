import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import type { Message } from '../lib/types'

/** Loads the general banter thread (session_id is null) and keeps it live. */
export function useBanter() {
  const [messages, setMessages] = useState<Message[]>([])
  const [loading, setLoading] = useState(true)

  const reload = useCallback(async () => {
    const { data } = await supabase
      .from('messages')
      .select('*')
      .is('session_id', null)
      .order('created_at')
    setMessages(data ?? [])
    setLoading(false)
  }, [])

  /** Show a just-sent message immediately (realtime echo is deduped by id). */
  const append = useCallback((m: Message) => {
    setMessages((prev) => (prev.some((x) => x.id === m.id) ? prev : [...prev, m]))
  }, [])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- async fetch
    void reload()
  }, [reload])

  // Catch up after sleep/offline gaps — realtime doesn't replay missed events.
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

  useEffect(() => {
    const channel = supabase
      .channel(`banter-${Math.random().toString(36).slice(2)}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, (payload) => {
        const row = payload.new as Message
        if (row.session_id !== null) return // only the general thread here
        setMessages((prev) => (prev.some((m) => m.id === row.id) ? prev : [...prev, row]))
      })
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') void reload()
      })
    return () => {
      void supabase.removeChannel(channel)
    }
  }, [reload])

  return { messages, loading, reload, append }
}
