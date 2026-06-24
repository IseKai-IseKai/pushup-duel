import { useState } from 'react'
import type { FormEvent } from 'react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'
import Logo from '../components/Logo'
import Avatar from '../components/Avatar'
import { Button } from '../components/ui'

export default function Onboarding() {
  const { user, refreshProfile, signOut } = useAuth()
  const [name, setName] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (!user) return
    setError(null)
    setLoading(true)
    const { error } = await supabase.from('profiles').insert({
      id: user.id,
      display_name: name.trim(),
      avatar_url: null,
    })
    setLoading(false)
    if (error) {
      setError(error.message)
      return
    }
    await refreshProfile()
  }

  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-8 p-6">
      <div className="flex flex-col items-center gap-3 text-center">
        <Logo size={56} />
        <h1 className="text-2xl font-extrabold">What should we call you?</h1>
        <p className="text-sm text-ink-dim">This is the name your brother sees on the leaderboard.</p>
      </div>

      <form onSubmit={handleSubmit} className="flex flex-col items-center gap-5">
        <Avatar name={name || '?'} size={88} ring="flame" />
        <input
          autoFocus
          maxLength={20}
          required
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="e.g. Kai"
          className="w-full rounded-2xl border border-line bg-surface px-4 py-3.5 text-center text-lg font-semibold text-ink outline-none placeholder:text-ink-faint focus:border-flame"
        />
        {error && <p className="text-sm text-bad">{error}</p>}
        <Button type="submit" disabled={loading || name.trim().length < 1} fullWidth>
          {loading ? 'Saving…' : 'Enter the arena'}
        </Button>
      </form>

      <button onClick={signOut} className="text-center text-xs text-ink-faint">
        Sign out
      </button>
    </div>
  )
}
