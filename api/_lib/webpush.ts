// Server-only helpers for the Vercel functions. NEVER imported by the client
// (lives outside /src). Uses the Supabase service-role key + VAPID private key.

import webpush from 'web-push'
import { createClient } from '@supabase/supabase-js'

let configured = false

export function configureWebPush() {
  if (configured) return
  webpush.setVapidDetails(
    process.env.VAPID_SUBJECT || 'mailto:admin@example.com',
    process.env.VAPID_PUBLIC_KEY || '',
    process.env.VAPID_PRIVATE_KEY || '',
  )
  configured = true
}

/** Admin Supabase client (service role) — bypasses RLS to read subscriptions. */
export function supabaseAdmin() {
  return createClient(process.env.SUPABASE_URL || '', process.env.SUPABASE_SERVICE_ROLE_KEY || '', {
    auth: { persistSession: false },
  })
}

export interface PushSubRow {
  id: string
  endpoint: string
  p256dh: string
  auth: string
}

export interface PushPayload {
  title: string
  body: string
  url?: string
  tag?: string
}

/**
 * Send a payload to many subscriptions. Returns the endpoints that are gone
 * (HTTP 404/410) so the caller can prune them.
 */
export async function sendToSubscriptions(
  subs: PushSubRow[],
  payload: PushPayload,
): Promise<{ sent: number; deadEndpoints: string[] }> {
  configureWebPush()
  const body = JSON.stringify(payload)
  const dead: string[] = []
  let sent = 0

  await Promise.all(
    subs.map(async (s) => {
      try {
        await webpush.sendNotification(
          { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
          body,
        )
        sent += 1
      } catch (err: unknown) {
        const code = (err as { statusCode?: number }).statusCode
        if (code === 404 || code === 410) dead.push(s.endpoint)
      }
    }),
  )

  return { sent, deadEndpoints: dead }
}
