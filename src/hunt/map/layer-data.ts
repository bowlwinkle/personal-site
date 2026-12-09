import { idb } from '../data/idb'
import { Overlay } from './layers'

// GeoJSON overlays are downloaded once, kept in IndexedDB, and refreshed in
// the background when they're older than the layer's refreshHours. That's
// what makes hunt units and closures show up with no signal.
//
// A layer that spans states downloads each state's piece separately (cached
// as "<layer>:<state>") and the map shows them merged. Every feature gets its
// name copied to `_label`, whatever the publisher called that field.

type FC = GeoJSON.FeatureCollection
type Cached = { at: number; data: FC }

const inflight = new Map<string, Promise<FC>>()

export async function fetchGeoJson(url: string, what: string): Promise<FC> {
  const res = await fetch(url)
  if (!res.ok) throw new Error(`${what}: ${res.status}`)
  const data = (await res.json()) as FC & { error?: { message: string } }
  if (data.error) throw new Error(`${what}: ${data.error.message}`)
  if (!Array.isArray(data.features))
    throw new Error(`${what}: unexpected response`)
  return data
}

/**
 * Calls `onData` with the cached copy under `key` right away (if there is
 * one), then again with a fresh download when the cache is stale.
 */
export async function loadCached(
  key: string,
  refreshHours: number,
  download: () => Promise<FC>,
  onData: (fc: FC) => void
) {
  const cached = await idb.get<Cached>('layers', key)
  if (cached) onData(cached.data)
  const stale = !cached || Date.now() - cached.at > refreshHours * 3600000
  if (!stale || !navigator.onLine) return

  let p = inflight.get(key)
  if (!p) {
    p = download()
      .then(async (data) => {
        await idb.set('layers', key, { at: Date.now(), data } satisfies Cached)
        return data
      })
      .finally(() => inflight.delete(key))
    inflight.set(key, p)
  }
  try {
    onData(await p)
  } catch (e) {
    console.warn('Layer download failed', e)
  }
}

type Piece = { key: string; url: string; labelField?: string }

function pieces(o: Overlay): Piece[] {
  if (o.parts)
    return o.parts.flatMap((p) =>
      p.data
        ? [{ key: `${o.id}:${p.state}`, url: p.data, labelField: p.labelField }]
        : []
    )
  return o.data ? [{ key: o.id, url: o.data, labelField: o.labelField }] : []
}

function withLabels(fc: FC, field?: string): GeoJSON.Feature[] {
  if (!field) return fc.features
  return fc.features.map((f) => ({
    ...f,
    properties: { ...f.properties, _label: f.properties?.[field] ?? '' },
  }))
}

const merge = (byPiece: Map<string, GeoJSON.Feature[]>): FC => ({
  type: 'FeatureCollection',
  features: Array.from(byPiece.values()).flat(),
})

/** Loads every piece of an overlay; `onData` gets them merged, as they arrive. */
export async function loadOverlayData(
  overlay: Overlay,
  onData: (fc: FC) => void
) {
  const byPiece = new Map<string, GeoJSON.Feature[]>()
  await Promise.all(
    pieces(overlay).map((p) =>
      loadCached(
        p.key,
        overlay.refreshHours ?? 24,
        () => fetchGeoJson(p.url, overlay.label),
        (fc) => {
          byPiece.set(p.key, withLabels(fc, p.labelField))
          onData(merge(byPiece))
        }
      )
    )
  )
}

/** The saved copy of an overlay (all states), for offline lookups. */
export async function savedOverlayData(overlay: Overlay): Promise<FC> {
  const byPiece = new Map<string, GeoJSON.Feature[]>()
  for (const p of pieces(overlay)) {
    const cached = await idb.get<Cached>('layers', p.key)
    if (cached) byPiece.set(p.key, withLabels(cached.data, p.labelField))
  }
  return merge(byPiece)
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
