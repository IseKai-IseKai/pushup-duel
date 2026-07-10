import type { VercelRequest, VercelResponse } from '@vercel/node'

// POST { title?: string, body?: string, url?: string }
// Auth: Bearer <supabase access token> of the caller.
// Sends a push to the OTHER user's devices (the only other profile).
const MAX_TITLE = 80
const MAX_BODY = 200
const clamp = (v: unknown, max: number): string | undefined =>
  typeof v === 'string' ? v.slice(0, max) : undefined

// Only allow relative in-app paths as the click target — never an external URL.
const safePath = (v: unknown): string =>
  typeof v === 'string' && /^\/[\w\-/]*$/.test(v) ? v : '/'

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' })

  const auth = req.headers.authorization
  const token = auth?.startsWith('Bearer ') ? auth.slice(7) : null
  if (!token) return res.status(401).json({ error: 'Missing token' })

  try {
    const { sendToSubscriptions, supabaseAdmin } = await import('./_lib/webpush')
    type PushSubRow = import('./_lib/webpush').PushSubRow

    const admin = supabaseAdmin()

    // Validate the caller's token. getUser(jwt) verifies the token itself, so
    // the service-role client only identifies who is calling — it grants the
    // caller nothing.
    const { data: userData, error: userErr } = await admin.auth.getUser(token)
    if (userErr || !userData.user) return res.status(401).json({ error: 'Invalid token' })
    const callerId = userData.user.id

    const body = (req.body ?? {}) as { title?: unknown; body?: unknown; url?: unknown }
    const title = clamp(body.title, MAX_TITLE) || 'Pushup Duel'
    const message = clamp(body.body, MAX_BODY) || 'Your move.'
    const url = safePath(body.url)

    // The opponent = the only other profile in this 2-person app.
    const { data: others } = await admin.from('profiles').select('id').neq('id', callerId).limit(1)
    const opponentId = others?.[0]?.id
    if (!opponentId) return res.status(200).json({ sent: 0, note: 'no opponent yet' })

    const { data: subs } = await admin
      .from('push_subscriptions')
      .select('id, endpoint, p256dh, auth')
      .eq('user_id', opponentId)

    if (!subs || subs.length === 0) return res.status(200).json({ sent: 0 })

    const { sent, deadEndpoints } = await sendToSubscriptions(subs as PushSubRow[], {
      title,
      body: message,
      url,
      tag: 'pushup-duel',
    })

    if (deadEndpoints.length) {
      await admin.from('push_subscriptions').delete().in('endpoint', deadEndpoints)
    }

    return res.status(200).json({ sent })
  } catch (e) {
    return res.status(500).json({ error: e instanceof Error ? e.message : String(e) })
  }
}
