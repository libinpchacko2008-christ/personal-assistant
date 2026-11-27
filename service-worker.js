const cacheName = 'sonder-offline-v1'
const offlinePage = '/offline.html'
const offlineAssets = ['/styles.css', '/sonder.svg']

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(cacheName).then((cache) => cache.addAll([offlinePage, ...offlineAssets])))
})

self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys
    .filter((key) => key.startsWith('sonder-offline-') && key !== cacheName)
    .map((key) => caches.delete(key)))))
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return
  const fallback = request.mode === 'navigate' && url.pathname === '/' ? offlinePage
    : offlineAssets.includes(url.pathname) ? url.pathname : null
  if (!fallback) return
  event.respondWith(fetch(request).catch(async () => {
    const cache = await caches.open(cacheName)
    return await cache.match(fallback) ?? Response.error()
  }))
})
