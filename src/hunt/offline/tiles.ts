import { newId, store } from '../data/store'
import { OfflineRegion } from '../data/types'
import { TERRARIUM_URL } from '../geo/elevation'
import { OVERLAYS, RASTER_BASEMAPS } from '../map/layers'

// Saving map tiles for an area so it works with no signal. Only sources whose
// terms allow it are offered (public-domain USGS maps, BLM land tiles, and the
// AWS open terrain data). Downloads are capped and run a few at a time.

export const TILE_CACHE = 'ridgeline-tiles'
export const MAX_TILES = 12000

export type OfflineSource = {
  id: string
  label: string
  template: string
  maxzoom: number
}

export function offlineSources(): OfflineSource[] {
  const base = RASTER_BASEMAPS.filter((b) => b.offline).map((b) => ({
    id: b.id,
    label: b.label,
    template: b.tiles[0],
    maxzoom: b.maxzoom,
  }))
  const land = OVERLAYS.find((o) => o.id === 'ownership')!
  return [
    ...base,
    {
      id: 'ownership',
      label: 'Public land',
      template: land.tiles![0],
      maxzoom: land.maxzoom ?? 14,
    },
    {
      id: 'terrain',
      label: 'Terrain (elevation, hillshade, slope)',
      template: TERRARIUM_URL,
      maxzoom: 13,
    },
  ]
}

function lngToX(lng: number, z: number) {
  return Math.floor(((lng + 180) / 360) * 2 ** z)
}
function latToY(lat: number, z: number) {
  const r = (lat * Math.PI) / 180
  return Math.floor(
    ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * 2 ** z
  )
}

export function tileUrls(
  bounds: OfflineRegion['bounds'],
  minZoom: number,
  maxZoom: number,
  sources: OfflineSource[]
): string[] {
  const [w, s, e, n] = bounds
  const urls: string[] = []
  for (const src of sources) {
    for (let z = minZoom; z <= Math.min(maxZoom, src.maxzoom); z++) {
      for (let x = lngToX(w, z); x <= lngToX(e, z); x++) {
        for (let y = latToY(n, z); y <= latToY(s, z); y++) {
          urls.push(
            src.template
              .replace('{z}', String(z))
              .replace('{x}', String(x))
              .replace('{y}', String(y))
          )
        }
      }
    }
  }
  return urls
}

export type Progress = {
  done: number
  total: number
  failed: number
  bytes: number
}

export async function downloadRegion(
  name: string,
  bounds: OfflineRegion['bounds'],
  minZoom: number,
  maxZoom: number,
  sources: OfflineSource[],
  onProgress: (p: Progress) => void,
  signal: AbortSignal
): Promise<OfflineRegion> {
  const urls = tileUrls(bounds, minZoom, maxZoom, sources)
  if (urls.length > MAX_TILES)
    throw new Error(
      `That's ${urls.length.toLocaleString()} tiles; the limit is ${MAX_TILES.toLocaleString()}. Zoom in or lower the detail.`
    )
  const cache = await caches.open(TILE_CACHE)
  const progress: Progress = {
    done: 0,
    total: urls.length,
    failed: 0,
    bytes: 0,
  }
  let next = 0

  async function worker() {
    while (next < urls.length && !signal.aborted) {
      const url = urls[next++]
      try {
        if (!(await cache.match(url, { ignoreVary: true }))) {
          const res = await fetch(url, { signal, mode: 'cors' })
          if (res.ok) {
            const blob = await res.clone().blob()
            progress.bytes += blob.size
            await cache.put(url, res)
          } else if (res.status !== 404) {
            progress.failed++
          }
        }
      } catch {
        if (!signal.aborted) progress.failed++
      }
      progress.done++
      if (progress.done % 10 === 0 || progress.done === urls.length)
        onProgress({ ...progress })
    }
  }
  await Promise.all(Array.from({ length: 6 }, worker))
  if (signal.aborted) throw new DOMException('Cancelled', 'AbortError')

  const region: OfflineRegion = {
    id: newId(),
    name,
    bounds,
    minZoom,
    maxZoom,
    sources: sources.map((s) => s.id),
    tileCount: urls.length,
    bytes: progress.bytes,
    createdAt: Date.now(),
  }
  store.setRegions([...store.getState().regions, region])
  return region
}

export async function deleteRegion(region: OfflineRegion) {
  const sourcesById = new Map(offlineSources().map((s) => [s.id, s]))
  const urlsOf = (r: OfflineRegion) =>
    tileUrls(
      r.bounds,
      r.minZoom,
      r.maxZoom,
      r.sources.map((id) => sourcesById.get(id)!).filter(Boolean)
    )
  const others = store.getState().regions.filter((r) => r.id !== region.id)
  const keep = new Set(others.flatMap(urlsOf)) // tiles shared with another region stay
  const cache = await caches.open(TILE_CACHE)
  await Promise.all(
    urlsOf(region)
      .filter((u) => !keep.has(u))
      .map((u) => cache.delete(u))
  )
  store.setRegions(others)
}

export async function storageEstimate(): Promise<{
  usage: number
  quota: number
} | null> {
  if (!navigator.storage?.estimate) return null
  const { usage = 0, quota = 0 } = await navigator.storage.estimate()
  return { usage, quota }
}

/** Ask the browser not to evict saved maps when space runs low. */
export async function requestPersistence() {
  try {
    await navigator.storage?.persist?.()
  } catch {
    // Not supported: fine
  }
}

export function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return
  navigator.serviceWorker
    .register('/ridgeline-sw.js', { scope: '/' })
    .catch((e) => console.warn('Offline support unavailable', e))
}
