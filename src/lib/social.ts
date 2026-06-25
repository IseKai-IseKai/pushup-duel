// Write-actions for the social features: reactions, banter messages, stakes.
// Reads happen via useArena / useBanter; these are the mutations.

import { supabase } from './supabase'
import { weekStartStr } from './date'
import { notifyOpponent } from './push'
import type { Reaction } from './types'

/** The quick-react emoji palette. */
export const REACTION_EMOJI = ['🔥', '💪', '😤', '😂', '👏', '🐐'] as const

/** Toggle an emoji reaction on a clip (add if absent, remove if present). */
export async function toggleReaction(
  sessionId: string,
  userId: string,
  emoji: string,
  existing: Reaction[],
  opts?: { fromName?: string },
): Promise<void> {
  const mine = existing.find(
    (r) => r.session_id === sessionId && r.user_id === userId && r.emoji === emoji,
  )
  if (mine) {
    await supabase.from('reactions').delete().eq('id', mine.id)
    return
  }
  const { error } = await supabase
    .from('reactions')
    .insert({ session_id: sessionId, user_id: userId, emoji })
  if (!error) {
    void notifyOpponent({
      title: `${opts?.fromName ?? 'Your brother'} reacted ${emoji}`,
      body: 'They reacted to a set. Fire back.',
      url: '/',
    })
  }
}

/** Post a banter message (general thread when sessionId omitted). */
export async function sendMessage(
  userId: string,
  body: string,
  opts?: { sessionId?: string; fromName?: string },
): Promise<void> {
  const text = body.trim()
  if (!text) return
  const { error } = await supabase
    .from('messages')
    .insert({ user_id: userId, session_id: opts?.sessionId ?? null, body: text })
  if (!error) {
    void notifyOpponent({
      title: opts?.fromName ?? 'New message',
      body: text.slice(0, 120),
      url: '/banter',
    })
  }
}

/** Set / update this week's stake (the wager for the weekly crown). */
export async function setWeeklyStake(userId: string, description: string): Promise<void> {
  const text = description.trim()
  if (!text) return
  await supabase.from('stakes').upsert(
    {
      week_start: weekStartStr(),
      description: text,
      created_by: userId,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'week_start' },
  )
}
