/// <reference lib="webworker" />
// Pushup Duel service worker (injectManifest strategy).
//  - Precaches the app shell for offline use.
//  - Receives Web Push messages and shows notifications.
//  - Focuses/opens the app when a notification is tapped.

declare const self: ServiceWorkerGlobalScope & {
  __WB_MANIFEST: Array<{ url: string; revision: string | null }>
}

const CACHE = 'pushup-duel-v1'

// vite-plugin-pwa injects the precache manifest here.
const manifest = self.__WB_MANIFEST || []
const PRECACHE_URLS = ['/', ...manifest.map((e) => e.url)]

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(PRECACHE_URLS.map((u) => new Request(u, { cache: 'reload' }))))
      .catch(() => undefined)
      .then(() => self.skipWaiting()),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  )
})

// Network-first for navigations (so updates show), falling back to the cached
// shell when offline. Cache-first for other GETs.
self.addEventListener('fetch', (event) => {
  const req = event.request
  if (req.method !== 'GET') return

  // Never cache Supabase API / storage calls.
  const url = new URL(req.url)
  if (url.hostname.endsWith('.supabase.co')) return

  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone()
          caches.open(CACHE).then((c) => c.put('/', copy)).catch(() => undefined)
          return res
        })
        .catch(() => caches.match('/').then((r) => r ?? Response.error())),
    )
    return
  }

  event.respondWith(
    caches.match(req).then((cached) => {
      if (cached) return cached
      return fetch(req)
        .then((res) => {
          if (res.ok && url.origin === self.location.origin) {
            const copy = res.clone()
            caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => undefined)
          }
          return res
        })
        .catch(() => cached ?? Response.error())
    }),
  )
})

interface PushPayload {
  title?: string
  body?: string
  url?: string
  tag?: string
  icon?: string
}

self.addEventListener('push', (event) => {
  let data: PushPayload
  try {
    data = event.data?.json() ?? {}
  } catch {
    data = { body: event.data?.text() }
  }

  const title = data.title ?? 'Pushup Duel'
  const options: NotificationOptions = {
    body: data.body ?? 'Time to drop and give me twenty.',
    icon: data.icon ?? '/icons/icon-192.png',
    badge: '/icons/badge-72.png',
    tag: data.tag ?? 'pushup-duel',
    data: { url: data.url ?? '/' },
    // @ts-expect-error vibrate is valid on Android but missing from lib types
    vibrate: [80, 40, 80],
  }
  event.waitUntil(self.registration.showNotification(title, options))
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const target = (event.notification.data?.url as string) ?? '/'
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if ('focus' in client) {
          client.navigate(target).catch(() => undefined)
          return client.focus()
        }
      }
      return self.clients.openWindow(target)
    }),
  )
})
