/* Ridgeline (the private /hunt map) offline service worker.
 *
 * It deliberately does very little, so it can't get in the way of the rest
 * of the site:
 *   - Map tiles: served from the "ridgeline-tiles" cache when they were saved
 *     for offline use (the app saves them there); otherwise straight to the
 *     network.
 *   - Opening /hunt with no signal: serves the cached app shell.
 *   - The site's own /static/ files: network first, cached copy as fallback.
 * Everything else is left alone.
 */

const SHELL = 'ridgeline-shell-v2'
const TILES = 'ridgeline-tiles'

const VENDOR = [
  '/vendor/maplibre-gl/maplibre-gl.mjs',
  '/vendor/maplibre-gl/maplibre-gl-worker.mjs',
  '/vendor/maplibre-gl/maplibre-gl.css',
  '/vendor/maplibre-contour/index.mjs',
]

const TILE_HOSTS = [
  'basemap.nationalmap.gov',
  'gis.blm.gov',
  's3.amazonaws.com', // terrain tiles (elevation-tiles-prod)
]

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(SHELL)
      await cache.add(new Request('/', { cache: 'reload' })).catch(() => {})
      // MapLibre and maplibre-contour are served from /vendor (see
      // scripts/copy-maplibre.js)
      await Promise.all(
        VENDOR.map((f) =>
          cache.add(new Request(f, { cache: 'reload' })).catch(() => {})
        )
      )
      try {
        const manifest = await (
          await fetch('/asset-manifest.json', { cache: 'reload' })
        ).json()
        const files = Object.values(manifest.files || {}).filter(
          (f) => typeof f === 'string' && !f.endsWith('.map')
        )
        await Promise.all(
          files.map((f) =>
            cache.add(new Request(f, { cache: 'reload' })).catch(() => {})
          )
        )
      } catch (e) {
        // No manifest (dev server): the shell fills in as pages are visited
      }
      self.skipWaiting()
    })()
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys()
      await Promise.all(
        keys
          .filter((k) => k.startsWith('ridgeline-shell') && k !== SHELL)
          .map((k) => caches.delete(k))
      )
      await self.clients.claim()
    })()
  )
})

async function networkFirst(request, fallbackKey) {
  const cache = await caches.open(SHELL)
  try {
    const response = await fetch(request)
    if (response.ok) cache.put(fallbackKey || request, response.clone())
    return response
  } catch (e) {
    const hit = await cache.match(fallbackKey || request)
    if (hit) return hit
    throw e
  }
}

self.addEventListener('fetch', (event) => {
  const request = event.request
  if (request.method !== 'GET') return
  const url = new URL(request.url)

  if (TILE_HOSTS.includes(url.hostname)) {
    if (
      url.hostname === 's3.amazonaws.com' &&
      !url.pathname.startsWith('/elevation-tiles-prod/')
    )
      return
    event.respondWith(
      (async () => {
        const cache = await caches.open(TILES)
        const hit = await cache.match(request.url, { ignoreVary: true })
        return hit || fetch(request)
      })()
    )
    return
  }

  if (url.origin !== self.location.origin) return

  if (request.mode === 'navigate' && url.pathname.startsWith('/hunt')) {
    // Online, GitHub Pages answers /hunt with its SPA redirect page; offline,
    // hand back the cached index.html and the router takes it from there.
    event.respondWith(
      fetch(request).catch(async () => (await caches.open(SHELL)).match('/'))
    )
    return
  }

  if (url.pathname.startsWith('/vendor/')) {
    // Requests carry ?v=<version>; offline, fall back to the cached copy
    event.respondWith(
      fetch(request).catch(async () => {
        const hit = await (
          await caches.open(SHELL)
        ).match(request, { ignoreSearch: true })
        if (hit) return hit
        throw new Error('offline')
      })
    )
    return
  }

  if (url.pathname.startsWith('/static/')) {
    event.respondWith(networkFirst(request))
  }
})
