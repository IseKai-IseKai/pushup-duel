import { useState } from 'react'
import type { FormEvent } from 'react'
import { supabase } from '../lib/supabase'
import Logo from '../components/Logo'
import { Button } from '../components/ui'
import { MailIcon } from '../components/icons'

type Phase = 'email' | 'code'

export default function Login() {
  const [phase, setPhase] = useState<Phase>('email')
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function sendLink(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setLoading(true)
    const { error } = await supabase.auth.signInWithOtp({
      email: email.trim(),
      options: { emailRedirectTo: window.location.origin },
    })
    setLoading(false)
    if (error) setError(error.message)
    else setPhase('code')
  }

  async function verifyCode(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setLoading(true)
    const { error } = await supabase.auth.verifyOtp({
      email: email.trim(),
      token: code.trim(),
      type: 'email',
    })
    setLoading(false)
    if (error) setError(error.message)
  }

  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-9 p-6">
      <div className="flex flex-col items-center gap-5 text-center">
        <div className="animate-pop">
          <Logo size={76} />
        </div>
        <div>
          <h1 className="text-4xl font-black tracking-tight">
            Pushup<span className="text-flame"> Duel</span>
          </h1>
          <p className="mt-2 text-sm text-ink-dim">Two brothers. One rivalry. Settled every day.</p>
        </div>
      </div>

      {phase === 'email' ? (
        <form onSubmit={sendLink} className="flex flex-col gap-3">
          <label className="text-xs font-semibold tracking-wide text-ink-dim uppercase" htmlFor="email">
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
            className="glass rounded-2xl px-4 py-3.5 text-base text-ink outline-none placeholder:text-ink-faint focus:border-flame"
          />
          {error && <p className="text-sm text-bad">{error}</p>}
          <Button type="submit" disabled={loading || !email} fullWidth>
            {loading ? 'Sending…' : 'Send my sign-in code'}
          </Button>
          <p className="text-center text-xs text-ink-faint">
            No password. We email you a 6-digit code and a one-tap link.
          </p>
        </form>
      ) : (
        <form onSubmit={verifyCode} className="animate-pop flex flex-col gap-3">
          <div className="glass flex flex-col items-center gap-2 rounded-2xl p-5 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-volt/15 text-volt">
              <MailIcon size={24} />
            </div>
            <h2 className="text-lg font-bold">Check your email</h2>
            <p className="text-sm text-ink-dim">
              We sent a 6-digit code to <span className="text-ink">{email}</span>. Enter it below — or
              tap the link in the email on this device.
            </p>
          </div>
          <input
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9]*"
            maxLength={6}
            required
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
            placeholder="000000"
            className="glass tnum rounded-2xl px-4 py-4 text-center text-3xl font-bold tracking-[0.5em] text-ink outline-none placeholder:text-ink-faint focus:border-flame"
          />
          {error && <p className="text-sm text-bad">{error}</p>}
          <Button type="submit" disabled={loading || code.length < 6} fullWidth>
            {loading ? 'Verifying…' : 'Enter the arena'}
          </Button>
          <button
            type="button"
            onClick={() => {
              setPhase('email')
              setCode('')
              setError(null)
            }}
            className="text-center text-sm font-semibold text-volt"
          >
            Use a different email
          </button>
        </form>
      )}
    </div>
  )
}
