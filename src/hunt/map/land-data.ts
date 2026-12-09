import { idb } from '../data/idb'
import { STATES } from '../states'
import { HuntState } from '../states/types'
import { fetchGeoJson, loadCached } from './layer-data'
import { Bbox, bboxesTouch } from './sources'

// Public land as shapes, for the Modern style.
//
// Small statewide layers (Oregon) download once, like the hunt units. Big
// ones (Idaho, Montana) are handled in two levels:
//   overview  the larger pieces (a section and up), simplified, downloaded
//             once per state and shown when zoomed out
//   detail    everything, for the area on screen, once zoomed in to
//             DETAIL_MIN_ZOOM; fetched in 0.25° cells and saved, so places
//             you've looked at work offline
// Every shape gets `_cat` (its color group) and `_agency` (the raw value).

type FC = GeoJSON.FeatureCollection
type Feature = GeoJSON.Feature

export const DETAIL_MIN_ZOOM = 10
const CELL = 0.25
const OVERVIEW_ACRES = 600
const MAX_CELLS = 48 // per view; more than this means we're zoomed too far out
const PARALLEL = 3
const DETAIL_REFRESH = 30 * 24 * 3600000

function query(s: HuntState, params: Record<string, string>): string {
  const q = new URLSearchParams({
    where: s.publicLand.where,
    outFields: s.publicLand.agencyField,
    outSR: '4326',
    geometryPrecision: '5',
    f: 'geojson',
    ...params,
  })
  return `${s.publicLand.layer}/query?${q}`
}

/** Follows the service's paging until every feature is in. */
async function fetchAll(s: HuntState, params: Record<string, string>) {
  const features: Feature[] = []
  for (let offset = 0; offset < 50000; ) {
    const fc = (await fetchGeoJson(
      query(s, {
        ...params,
        resultOffset: String(offset),
        resultRecordCount: '2000',
      }),
      `${s.name} public land`
    )) as FC & {
      exceededTransferLimit?: boolean
      properties?: { exceededTransferLimit?: boolean }
    }
    features.push(...fc.features)
    const more =
      fc.exceededTransferLimit || fc.properties?.exceededTransferLimit
    if (!more || !fc.features.length) break
    offset += fc.features.length
  }
  return { type: 'FeatureCollection', features } as FC
}

function categorize(s: HuntState, features: Feature[], extra = {}) {
  const { agencyField, categories } = s.publicLand
  return features.map((f) => {
    const agency = String(f.properties?.[agencyField] ?? '')
    return {
      ...f,
      properties: {
        _agency: agency,
        _cat: categories[agency] ?? 'federal',
        _state: s.code,
        ...extra,
      },
    }
  })
}

/**
 * Whole states and the overviews of big ones, merged. `onData` is called as
 * each state's copy arrives (saved copy first, then any refresh).
 */
export function loadLandOverview(
  onWhole: (fc: FC) => void,
  onOverview: (fc: FC) => void
) {
  const whole = new Map<string, Feature[]>()
  const overview = new Map<string, Feature[]>()
  const merged = (m: Map<string, Feature[]>): FC => ({
    type: 'FeatureCollection',
    features: Array.from(m.values()).flat(),
  })
  for (const s of STATES) {
    const { mode, acresField } = s.publicLand
    if (mode === 'whole')
      loadCached(
        `land:${s.code}`,
        24 * 14,
        () => fetchAll(s, { maxAllowableOffset: '0.0003' }),
        (fc) => {
          whole.set(s.code, categorize(s, fc.features))
          onWhole(merged(whole))
        }
      )
    else
      loadCached(
        `land:${s.code}:overview`,
        24 * 30,
        () =>
          fetchAll(s, {
            where: `(${s.publicLand.where}) AND ${acresField} >= ${OVERVIEW_ACRES}`,
            maxAllowableOffset: '0.002',
          }),
        (fc) => {
          overview.set(s.code, categorize(s, fc.features))
          onOverview(merged(overview))
        }
      )
  }
}

type CellRecord = {
  at: number
  own: Feature[] // shapes first fetched for this cell
  refs: [string, string][] // [shape key, cell that holds it] for the rest
}

/** Full-detail public land for the area on screen, in the tiled states. */
export class LandDetail {
  private features = new Map<string, Feature>() // "<state>:<objectid>"
  private holder = new Map<string, string>() // shape key -> cell key
  private cells = new Set<string>() // started or done
  private queue: (() => Promise<void>)[] = []
  private running = 0
  private emitTimer = 0

  constructor(private onData: (fc: FC) => void) {}

  /** Call on every move; loads any cells on screen not seen yet. */
  update(view: Bbox, zoom: number) {
    if (zoom < DETAIL_MIN_ZOOM) return
    const [w, s, e, n] = view
    const x0 = Math.floor(w / CELL)
    const x1 = Math.floor(e / CELL)
    const y0 = Math.floor(s / CELL)
    const y1 = Math.floor(n / CELL)
    if ((x1 - x0 + 1) * (y1 - y0 + 1) > MAX_CELLS) return
    // Middle of the screen first
    const cx = (x0 + x1) / 2
    const cy = (y0 + y1) / 2
    const todo: [HuntState, number, number][] = []
    for (const st of STATES) {
      if (st.publicLand.mode !== 'tiled' || !bboxesTouch(st.bbox, view))
        continue
      for (let x = x0; x <= x1; x++)
        for (let y = y0; y <= y1; y++) {
          const box: Bbox = [x * CELL, y * CELL, (x + 1) * CELL, (y + 1) * CELL]
          const key = `landcell:${st.code}:${x}:${y}`
          if (!this.cells.has(key) && bboxesTouch(st.bbox, box))
            todo.push([st, x, y])
        }
    }
    todo.sort(
      (a, b) =>
        Math.hypot(a[1] - cx, a[2] - cy) - Math.hypot(b[1] - cx, b[2] - cy)
    )
    for (const [st, x, y] of todo) {
      const key = `landcell:${st.code}:${x}:${y}`
      this.cells.add(key)
      this.queue.push(() => this.loadCell(st, x, y, key))
    }
    this.pump()
  }

  private pump() {
    while (this.running < PARALLEL && this.queue.length) {
      const job = this.queue.shift()!
      this.running++
      job()
        .catch((e) => console.warn('Public land detail failed', e))
        .finally(() => {
          this.running--
          this.pump()
        })
    }
  }

  private add(key: string, f: Feature, cell: string) {
    if (this.features.has(key)) return
    this.features.set(key, f)
    this.holder.set(key, cell)
  }

  private emit() {
    window.clearTimeout(this.emitTimer)
    this.emitTimer = window.setTimeout(
      () =>
        this.onData({
          type: 'FeatureCollection',
          features: Array.from(this.features.values()),
        }),
      120
    )
  }

  private async loadCell(st: HuntState, x: number, y: number, key: string) {
    const saved = await idb.get<CellRecord>('layers', key)
    let complete = false
    if (saved) {
      for (const f of saved.own) this.add(String(f.id), f, key)
      complete = true
      for (const [fk, cell] of saved.refs) {
        if (this.features.has(fk)) continue
        const other = await idb.get<CellRecord>('layers', cell)
        const f = other?.own.find((g) => String(g.id) === fk)
        if (f) this.add(fk, f, cell)
        else complete = false
      }
      this.emit()
    }
    const fresh = saved && Date.now() - saved.at < DETAIL_REFRESH
    if ((fresh && complete) || !navigator.onLine) return
    await this.fetchCell(st, x, y, key)
  }

  private async fetchCell(st: HuntState, x: number, y: number, key: string) {
    const geometry = `${x * CELL},${y * CELL},${(x + 1) * CELL},${(y + 1) * CELL}`
    const area = {
      geometry,
      geometryType: 'esriGeometryEnvelope',
      inSR: '4326',
      spatialRel: 'esriSpatialRelIntersects',
    }
    const idsUrl = query(st, { ...area, returnIdsOnly: 'true', f: 'json' })
    const res = await fetch(idsUrl)
    if (!res.ok) throw new Error(`${st.name} public land: ${res.status}`)
    const idsJson = await res.json()
    if (idsJson.error) throw new Error(idsJson.error.message)
    const ids: number[] = idsJson.objectIds ?? []
    const shapeKey = (id: number | string) => `${st.code}:${id}`

    // Big shapes cross many cells: fetch each one only once
    const missing = ids.filter((id) => !this.features.has(shapeKey(id)))
    const own: Feature[] = []
    for (let i = 0; i < missing.length; i += 100) {
      const chunk = missing.slice(i, i + 100)
      const fc = await fetchGeoJson(
        query(st, {
          where: '1=1',
          objectIds: chunk.join(','),
          maxAllowableOffset: '0.0001',
        }),
        `${st.name} public land`
      )
      fc.features.forEach((f, j) => {
        const id = f.id ?? f.properties?.OBJECTID ?? chunk[j]
        const [g] = categorize(st, [{ ...f, id: shapeKey(id) }])
        g.id = shapeKey(id)
        own.push(g)
        this.add(shapeKey(id), g, key)
      })
      this.emit()
    }
    const ownKeys = new Set(own.map((f) => String(f.id)))
    const refs: [string, string][] = ids
      .map(shapeKey)
      .filter((k) => !ownKeys.has(k) && this.holder.has(k))
      .map((k) => [k, this.holder.get(k)!])
    await idb.set('layers', key, {
      at: Date.now(),
      own,
      refs,
    } satisfies CellRecord)
  }
}
