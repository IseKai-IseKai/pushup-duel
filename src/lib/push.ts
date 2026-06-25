// Web Push client helpers: permission, subscribe, persist to Supabase, and
// trigger the serverless "your move" push when you log a set.

import { supabase } from './supabase'

const VAPID_PUBLIC_KEY = import.meta.env.VITE_VAPID_PUBLIC_KEY as string | undefined

export const pushSupported =
  typeof window !== 'undefined' &&
  'serviceWorker' in navigator &&
  'PushManager' in window &&
  'Notification' in window

/** iOS only allows web push when the PWA is installed to the home screen. */
export const isStandalone =
  typeof window !== 'undefined' &&
  (window.matchMedia('(display-mode: standalone)').matches ||
    // @ts-expect-error: non-standard iOS Safari flag
    window.navigator.standalone === true)

export const isIOS =
  typeof navigator !== 'undefined' && /iphone|ipad|ipod/i.test(navigator.userAgent)

function urlBase64ToUint8Array(base64: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64.length % 4)) % 4)
  const b64 = (base64 + padding).replace(/-/g, '+').replace(/_/g, '/')
  const raw = atob(b64)
  const buffer = new ArrayBuffer(raw.length)
  const out = new Uint8Array(buffer)
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i)
  return out
}

/** Ask for notification permission. Returns the resulting permission state. */
export async function requestNotificationPermission(): Promise<NotificationPermission> {
  if (!pushSupported) return 'denied'
  return Notification.requestPermission()
}

/**
 * Subscribe to push and store the subscription (+ reminder prefs) in Supabase.
 * Returns the row's endpoint on success.
 */
export async function subscribeToPush(
  userId: string,
  reminder?: { time: string | null; tz: string },
): Promise<string> {
  if (!pushSupported) throw new Error('Push not supported on this device/browser.')
  if (!VAPID_PUBLIC_KEY) throw new Error('Missing VITE_VAPID_PUBLIC_KEY — generate VAPID keys first.')

  const reg = await navigator.serviceWorker.ready
  const existing = await reg.pushManager.getSubscription()
  const sub =
    existing ??
    (await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY),
    }))

  const json = sub.toJSON()
  const endpoint = sub.endpoint
  const tz = reminder?.tz ?? Intl.DateTimeFormat().resolvedOptions().timeZone

  const { error } = await supabase.from('push_subscriptions').upsert(
    {
      user_id: userId,
      endpoint,
      p256dh: json.keys?.p256dh ?? '',
      auth: json.keys?.auth ?? '',
      reminder_time: reminder?.time ?? null,
      reminder_tz: tz,
    },
    { onConflict: 'endpoint' },
  )
  if (error) throw error
  return endpoint
}

/** Update just the reminder time/tz for this device's subscription. */
export async function updateReminderTime(time: string | null): Promise<void> {
  const reg = await navigator.serviceWorker.ready
  const sub = await reg.pushManager.getSubscription()
  if (!sub) throw new Error('Not subscribed yet.')
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone
  const { error } = await supabase
    .from('push_subscriptions')
    .update({ reminder_time: time, reminder_tz: tz })
    .eq('endpoint', sub.endpoint)
  if (error) throw error
}

/** Tear down the local subscription and remove it from the DB. */
export async function unsubscribePush(): Promise<void> {
  const reg = await navigator.serviceWorker.ready
  const sub = await reg.pushManager.getSubscription()
  if (!sub) return
  await supabase.from('push_subscriptions').delete().eq('endpoint', sub.endpoint)
  await sub.unsubscribe()
}

/**
 * Send a push to the other brother (custom title/body/url). Best-effort:
 * failures are swallowed so they never block the action that triggered it.
 */
export async function notifyOpponent(payload: {
  title: string
  body: string
  url?: string
}): Promise<void> {
  try {
    const { data } = await supabase.auth.getSession()
    const token = data.session?.access_token
    if (!token) return
    await fetch('/api/notify-opponent', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(payload),
    })
  } catch {
    // ignore — pushes are a nice-to-have, not critical to the flow
  }
}
