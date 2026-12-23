// Only for when there is no connection: then the installed app says so, instead of the browser.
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
