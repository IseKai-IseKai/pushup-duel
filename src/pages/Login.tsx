import { useState } from 'react'
import type { FormEvent } from 'react'
import { supabase } from '../lib/supabase'
import Logo from '../components/Logo'
import { Button } from '../components/ui'

export default function Login() {
  const [email, setEmail] = useState('')
  const [sent, setSent] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setLoading(true)
    const { error } = await supabase.auth.signInWithOtp({
      email: email.trim(),
      options: { emailRedirectTo: window.location.origin },
    })
    setLoading(false)
    if (error) setError(error.message)
    else setSent(true)
  }

  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-8 p-6">
      <div className="flex flex-col items-center gap-4 text-center">
        <div className="animate-pop">
          <Logo size={72} />
        </div>
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight">
            Pushup<span className="text-flame"> Duel</span>
          </h1>
          <p className="mt-1 text-sm text-ink-dim">Two brothers. One rivalry. Settle it daily. 🔥</p>
        </div>
      </div>

      {sent ? (
        <div className="animate-pop rounded-2xl border border-line bg-surface p-6 text-center">
          <div className="text-4xl">📬</div>
          <h2 className="mt-3 text-lg font-bold">Check your email</h2>
          <p className="mt-1 text-sm text-ink-dim">
            We sent a magic link to <span className="text-ink">{email}</span>. Tap it on this device to
            jump in.
          </p>
          <button
            onClick={() => setSent(false)}
            className="mt-4 text-sm font-semibold text-volt"
          >
            Use a different email
          </button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="flex flex-col gap-3">
          <label className="text-sm font-semibold text-ink-dim" htmlFor="email">
            Email
          </label>
          <input
            id="email"
            type="email"
            inputMode="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            className="rounded-2xl border border-line bg-surface px-4 py-3.5 text-base text-ink outline-none placeholder:text-ink-faint focus:border-flame"
          />
          {error && <p className="text-sm text-bad">{error}</p>}
          <Button type="submit" disabled={loading || !email} fullWidth>
            {loading ? 'Sending…' : 'Send magic link'}
          </Button>
          <p className="text-center text-xs text-ink-faint">
            No password. We email you a one-tap sign-in link.
          </p>
        </form>
      )}
    </div>
  )
}
