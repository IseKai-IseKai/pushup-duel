import type { VercelRequest, VercelResponse } from '@vercel/node'
import { sendToSubscriptions, supabaseAdmin } from '../lib-server/webpush'
import type { PushSubRow } from '../lib-server/webpush'

// Cron endpoint (configured in vercel.json). Vercel sends
// `Authorization: Bearer <CRON_SECRET>` when CRON_SECRET env is set.
//
// Fires each user's daily reminder when the current time in their timezone
// lands in the window [reminder_time, reminder_time + WINDOW_MIN).
const WINDOW_MIN = 30

interface SubWithReminder extends PushSubRow {
  user_id: string
  reminder_time: string | null
  reminder_tz: string | null
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const secret = process.env.CRON_SECRET
  if (secret) {
    const auth = req.headers.authorization
    if (auth !== `Bearer ${secret}`) return res.status(401).json({ error: 'Unauthorized' })
  }

  const admin = supabaseAdmin()
  const { data: subs } = await admin
    .from('push_subscriptions')
    .select('id, endpoint, p256dh, auth, user_id, reminder_time, reminder_tz')
    .not('reminder_time', 'is', null)

  if (!subs || subs.length === 0) return res.status(200).json({ sent: 0 })

  const due = (subs as SubWithReminder[]).filter((s) => isDue(s.reminder_time!, s.reminder_tz || 'UTC'))
  if (due.length === 0) return res.status(200).json({ sent: 0, checked: subs.length })

  const { sent, deadEndpoints } = await sendToSubscriptions(due, {
    title: '💪 Pushup Duel',
    body: 'Did you do your pushups today? Your streak is on the line. 🔥',
    url: '/record',
    tag: 'daily-reminder',
  })

  if (deadEndpoints.length) {
    await admin.from('push_subscriptions').delete().in('endpoint', deadEndpoints)
  }

  return res.status(200).json({ sent, due: due.length })
}

/** Is `HH:MM:SS` (in tz) within the current cron window? */
function isDue(reminderTime: string, tz: string): boolean {
  const [rh, rm] = reminderTime.split(':').map(Number)
  const now = new Date()
  // Current local minutes-of-day in the target timezone.
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(now)
  const h = Number(parts.find((p) => p.type === 'hour')?.value ?? '0') % 24
  const m = Number(parts.find((p) => p.type === 'minute')?.value ?? '0')
  const nowMin = h * 60 + m
  const target = rh * 60 + rm
  const diff = (nowMin - target + 1440) % 1440
  return diff < WINDOW_MIN
}
