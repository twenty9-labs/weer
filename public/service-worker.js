// When there is no connection, the installed app says so instead of the browser.
// Without .html: Cloudflare redirects that, and a browser refuses a page that was redirected.
const OFFLINE = '/offline'

addEventListener('install', (event) => {
  event.waitUntil(caches.open('offline').then((cache) => cache.add(OFFLINE)))
  skipWaiting()
})

addEventListener('fetch', (event) => {
  if (event.request.mode === 'navigate')
    event.respondWith(fetch(event.request).catch(() => caches.match(OFFLINE)))
})

// See dry-notices.ts. With the same tag a second one replaces the first, and `renotify` lets it be
// heard: without that Android replaces an old notice in silence.
addEventListener('push', (event) => {
  const { title, body, tag } = event.data.json()
  event.waitUntil(
    registration.showNotification(title, {
      body,
      icon: '/icon-192.png',
      tag: tag ?? 'dry',
      renotify: true,
    }),
  )
})

addEventListener('notificationclick', (event) => {
  event.notification.close()
  event.waitUntil(
    clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then(([open]) => (open ? open.focus() : clients.openWindow('/'))),
  )
})
