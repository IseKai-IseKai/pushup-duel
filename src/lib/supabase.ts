import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

/**
 * True only when both env vars are present. The app uses this to show a
 * friendly "finish your Supabase setup" screen instead of crashing when the
 * keys haven't been wired up yet.
 */
export const isSupabaseConfigured = Boolean(url && anonKey)

// Create a client even if unconfigured (with harmless placeholders) so imports
// never throw at module load; guards elsewhere prevent real calls. We keep the
// client untyped and rely on the hand-written types in lib/types.ts at the
// call sites — simpler and avoids brittle generated-schema generics.
// Use `||` (not `??`) so EMPTY-STRING env vars also fall back to placeholders —
// otherwise createClient('', '') throws "supabaseUrl is required" at load and
// white-screens the whole app before <ConfigNeeded> can render.
export const supabase = createClient(
  url || 'https://placeholder.supabase.co',
  anonKey || 'placeholder-anon-key',
  {
    auth: {
      // Keep the session in localStorage and silently refresh it, so you stay
      // signed in on each device (phone, laptop, desktop) until you sign out.
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
      storage: typeof window !== 'undefined' ? window.localStorage : undefined,
      flowType: 'pkce',
    },
  },
)
