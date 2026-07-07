// Hand-written DB types. Mirrors supabase/schema.sql. If the schema changes,
// update these too (or generate with `supabase gen types typescript`).

export type SessionStatus = 'pending' | 'approved' | 'disputed'

export interface Profile {
  id: string
  display_name: string
  avatar_url: string | null
  created_at: string
}

export interface Session {
  id: string
  user_id: string
  session_date: string // YYYY-MM-DD (local date at submit time)
  video_path: string
  rep_count_ai: number
  rep_count_final: number | null
  status: SessionStatus
  reviewed_by: string | null
  reviewed_at: string | null
  created_at: string
}

export interface Reaction {
  id: string
  session_id: string
  user_id: string
  emoji: string
  created_at: string
}

export interface Message {
  id: string
  user_id: string
  session_id: string | null
  body: string
  created_at: string
}

export interface Stake {
  week_start: string // YYYY-MM-DD (Monday)
  description: string
  created_by: string | null
  created_at: string
  updated_at: string
}

export interface PushSubscriptionRow {
  id: string
  user_id: string
  endpoint: string
  p256dh: string
  auth: string
  reminder_time: string | null
  reminder_tz: string | null
  created_at: string
}

/**
 * The official rep count for a session: reviewed number, else the AI estimate
 * while pending. A DISPUTED set counts for nothing — the reviewer rejected it
 * (previously it silently fell back to the AI count, so disputing a set never
 * changed the score).
 */
export function effectiveReps(s: Pick<Session, 'rep_count_ai' | 'rep_count_final' | 'status'>): number {
  if (s.status === 'disputed') return 0
  return s.rep_count_final ?? s.rep_count_ai
}

// Minimal Database shape for the typed Supabase client.
export interface Database {
  public: {
    Tables: {
      profiles: {
        Row: Profile
        Insert: Omit<Profile, 'created_at'> & { created_at?: string }
        Update: Partial<Profile>
      }
      sessions: {
        Row: Session
        Insert: Omit<Session, 'id' | 'created_at'> & { id?: string; created_at?: string }
        Update: Partial<Session>
      }
      push_subscriptions: {
        Row: PushSubscriptionRow
        Insert: Omit<PushSubscriptionRow, 'id' | 'created_at'> & { id?: string; created_at?: string }
        Update: Partial<PushSubscriptionRow>
      }
    }
    Views: {
      daily_totals: {
        Row: {
          user_id: string
          session_date: string
          total_reps: number
          set_count: number
          has_approved: boolean
        }
      }
    }
    Functions: Record<string, never>
  }
}
