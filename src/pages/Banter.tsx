import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { useAuth } from '../context/AuthContext'
import { useArena } from '../hooks/useArena'
import { useBanter } from '../hooks/useBanter'
import { sendMessage } from '../lib/social'
import { feedback } from '../lib/feedback'
import Avatar from '../components/Avatar'
import { EmptyState, Spinner } from '../components/ui'

export default function Banter() {
  const { user, profile } = useAuth()
  const { profiles } = useArena()
  const { messages, loading, append } = useBanter()
  const [text, setText] = useState('')
  const [sending, setSending] = useState(false)
  const [sendError, setSendError] = useState<string | null>(null)
  const endRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages.length])

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!user || !text.trim()) return
    setSending(true)
    setSendError(null)
    const body = text
    setText('')
    const { message, error } = await sendMessage(user.id, body, { fromName: profile?.display_name })
    setSending(false)
    if (error || !message) {
      // Put the draft back so nothing is lost, and say what happened.
      setText(body)
      const offline = typeof navigator !== 'undefined' && !navigator.onLine
      setSendError(offline ? 'You’re offline — your message is still in the box.' : (error ?? 'Couldn’t send. Try again.'))
      return
    }
    feedback('tap', 8)
    append(message) // show it instantly; the realtime echo dedupes by id
  }

  const nameFor = (id: string) => profiles.find((p) => p.id === id)?.display_name ?? 'Rival'
  const profFor = (id: string) => profiles.find((p) => p.id === id) ?? null

  return (
    <div className="flex min-h-[calc(100dvh-7rem)] flex-col">
      <header className="mb-3">
        <h1 className="text-2xl font-black tracking-tight">Banter</h1>
        <p className="text-sm text-ink-dim">Talk trash. It’s a rivalry, after all.</p>
      </header>

      <div className="flex-1">
        {loading ? (
          <div className="flex h-40 items-center justify-center">
            <Spinner />
          </div>
        ) : messages.length === 0 ? (
          <EmptyState title="No messages yet" hint="Break the ice — call your shot for today." />
        ) : (
          <div className="flex flex-col gap-2.5 pb-2">
            {messages.map((m) => {
              const isMe = m.user_id === user?.id
              return (
                <div key={m.id} className={`flex items-end gap-2 ${isMe ? 'flex-row-reverse' : ''}`}>
                  {!isMe && <Avatar profile={profFor(m.user_id)} size={28} ring="volt" />}
                  <div className={`max-w-[78%] ${isMe ? 'items-end' : 'items-start'} flex flex-col`}>
                    <div
                      className={`rounded-2xl px-3.5 py-2 text-sm ${
                        isMe
                          ? 'rounded-br-md bg-flame text-white'
                          : 'glass rounded-bl-md text-ink'
                      }`}
                    >
                      {m.body}
                    </div>
                    <span className="mt-0.5 px-1 text-[10px] text-ink-faint">
                      {isMe ? 'You' : nameFor(m.user_id)} ·{' '}
                      {new Date(m.created_at).toLocaleTimeString(undefined, {
                        hour: 'numeric',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>
                </div>
              )
            })}
            <div ref={endRef} />
          </div>
        )}
      </div>

      {sendError && <p className="mb-1 px-1 text-sm text-bad">{sendError}</p>}
      <form onSubmit={submit} className="sticky bottom-24 mt-3 flex gap-2">
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Say something…"
          maxLength={300}
          className="glass flex-1 rounded-2xl px-4 py-3 text-base text-ink outline-none placeholder:text-ink-faint focus:border-flame"
        />
        <button
          type="submit"
          disabled={sending || !text.trim()}
          className="rounded-2xl bg-flame px-5 py-3 font-semibold text-white transition active:scale-95 disabled:opacity-50"
        >
          Send
        </button>
      </form>
    </div>
  )
}
