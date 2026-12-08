import { idb } from '../data/idb'
import { Overlay } from './layers'

// GeoJSON overlays are downloaded once, kept in IndexedDB, and refreshed in
// the background when they're older than the layer's refreshHours. That's
// what makes hunt units and closures show up with no signal.

type Cached = { at: number; data: GeoJSON.FeatureCollection }

const inflight = new Map<string, Promise<GeoJSON.FeatureCollection | null>>()

async function download(
  overlay: Overlay
): Promise<GeoJSON.FeatureCollection | null> {
  const res = await fetch(overlay.data!)
  if (!res.ok) throw new Error(`${overlay.label}: ${res.status}`)
  const data = (await res.json()) as GeoJSON.FeatureCollection
  if (!Array.isArray(data.features))
    throw new Error(`${overlay.label}: unexpected response`)
  await idb.set('layers', overlay.id, { at: Date.now(), data } satisfies Cached)
  return data
}

/**
 * Calls `onData` with the cached copy right away (if there is one), then again
 * with a fresh download when the cache is stale.
 */
export async function loadOverlayData(
  overlay: Overlay,
  onData: (fc: GeoJSON.FeatureCollection) => void
) {
  const cached = await idb.get<Cached>('layers', overlay.id)
  if (cached) onData(cached.data)
  const stale =
    !cached || Date.now() - cached.at > (overlay.refreshHours ?? 24) * 3600000
  if (!stale || !navigator.onLine) return

  let p = inflight.get(overlay.id)
  if (!p) {
    p = download(overlay).finally(() => inflight.delete(overlay.id))
    inflight.set(overlay.id, p)
  }
  try {
    const fresh = await p
    if (fresh) onData(fresh)
  } catch (e) {
    console.warn('Overlay download failed', e)
  }
}

/** A point inside each polygon's largest ring, for labels. */
export function labelPoints(
  fc: GeoJSON.FeatureCollection,
  field: string
): GeoJSON.FeatureCollection {
  const features: GeoJSON.Feature[] = []
  for (const f of fc.features) {
    const name = f.properties?.[field]
    if (!name || !f.geometry) continue
    const polys =
      f.geometry.type === 'Polygon'
        ? [f.geometry.coordinates]
        : f.geometry.type === 'MultiPolygon'
          ? f.geometry.coordinates
          : []
    let best: GeoJSON.Position[] | null = null
    for (const p of polys) if (!best || p[0].length > best.length) best = p[0]
    if (!best) continue
    // Bounding-box centre is good enough for unit labels
    let [w, s, e, n] = [Infinity, Infinity, -Infinity, -Infinity]
    for (const [x, y] of best) {
      w = Math.min(w, x)
      e = Math.max(e, x)
      s = Math.min(s, y)
      n = Math.max(n, y)
    }
    features.push({
      type: 'Feature',
      properties: { name: String(name) },
      geometry: { type: 'Point', coordinates: [(w + e) / 2, (s + n) / 2] },
    })
  }
  return { type: 'FeatureCollection', features }
}
