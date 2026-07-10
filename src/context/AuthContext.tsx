import { createContext, useContext, useEffect, useState, useCallback } from 'react'
import type { ReactNode } from 'react'
import type { Session as AuthSession, User } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'
import type { Profile } from '../lib/types'

interface AuthState {
  loading: boolean
  session: AuthSession | null
  user: User | null
  /** Current user's profile row, or null if they still need onboarding. */
  profile: Profile | null
  refreshProfile: () => Promise<void>
  signOut: () => Promise<void>
}

const AuthContext = createContext<AuthState | undefined>(undefined)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [loading, setLoading] = useState(true)
  const [session, setSession] = useState<AuthSession | null>(null)
  const [profile, setProfile] = useState<Profile | null>(null)

  const loadProfile = useCallback(async (userId: string | undefined) => {
    if (!userId) {
      setProfile(null)
      return
    }
    try {
      const { data } = await supabase.from('profiles').select('*').eq('id', userId).maybeSingle()
      setProfile(data ?? null)
    } catch {
      // Network hiccup — keep whatever profile we had; never leave the splash stuck.
    }
  }, [])

  useEffect(() => {
    let active = true

    supabase.auth
      .getSession()
      .then(async ({ data }) => {
        if (!active) return
        setSession(data.session)
        await loadProfile(data.session?.user.id)
      })
      .catch(() => {
        // Network failure at startup must not strand the splash screen —
        // fall through to the (signed-out) app instead of hanging forever.
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    // IMPORTANT: this callback must stay synchronous and must NOT await other
    // supabase calls — the client holds an internal auth lock while it runs,
    // and a query inside it deadlocks on that same lock. That deadlock froze
    // the app on the splash screen whenever a token refresh fired during a
    // cold start (it then loaded fine on the *second* open). The profile
    // fetch is deferred out of the lock with setTimeout.
    const { data: sub } = supabase.auth.onAuthStateChange((_event, newSession) => {
      if (!active) return
      setSession(newSession)
      setTimeout(() => {
        if (!active) return
        void loadProfile(newSession?.user.id).finally(() => {
          if (active) setLoading(false)
        })
      }, 0)
    })

    return () => {
      active = false
      sub.subscription.unsubscribe()
    }
  }, [loadProfile])

  // When you come back to the app (refocus the tab / reconnect), nudge a
  // session check so an access token that expired while backgrounded gets
  // refreshed — any change flows through onAuthStateChange above. Keeps you
  // signed in on the web version without surprise logouts.
  useEffect(() => {
    const revalidate = () => {
      if (document.visibilityState === 'visible') void supabase.auth.getSession()
    }
    document.addEventListener('visibilitychange', revalidate)
    window.addEventListener('online', revalidate)
    return () => {
      document.removeEventListener('visibilitychange', revalidate)
      window.removeEventListener('online', revalidate)
    }
  }, [])

  const refreshProfile = useCallback(async () => {
    await loadProfile(session?.user.id)
  }, [loadProfile, session])

  const signOut = useCallback(async () => {
    await supabase.auth.signOut()
    setProfile(null)
  }, [])

  return (
    <AuthContext.Provider
      value={{ loading, session, user: session?.user ?? null, profile, refreshProfile, signOut }}
    >
      {children}
    </AuthContext.Provider>
  )
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth(): AuthState {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>')
  return ctx
}
