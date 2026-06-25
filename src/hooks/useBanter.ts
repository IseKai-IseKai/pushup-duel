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

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- async fetch
    void reload()
  }, [reload])

  useEffect(() => {
    const channel = supabase
      .channel('banter')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, (payload) => {
        const row = payload.new as Message
        if (row.session_id !== null) return // only the general thread here
        setMessages((prev) => (prev.some((m) => m.id === row.id) ? prev : [...prev, row]))
      })
      .subscribe()
    return () => {
      void supabase.removeChannel(channel)
    }
  }, [])

  return { messages, loading, reload }
}
