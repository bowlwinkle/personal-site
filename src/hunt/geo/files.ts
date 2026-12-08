import { gpx, kml } from '@tmcw/togeojson'
import { newId } from '../data/store'
import {
  Area,
  Folder,
  HuntRecord,
  Line,
  LngLat,
  MarkupRecord,
  Track,
  TrackPoint,
  Waypoint,
  WAYPOINT_ICONS,
} from '../data/types'

// GPX / KML in and out. Import is how markups exported from any other map
// app (as a GPX or KML file) come in; export means your data is never stuck
// here.

type Draft = Omit<HuntRecord, 'createdAt' | 'updatedAt'>

const ICON_WORDS: [RegExp, string][] = [
  [/tree ?stand|stand|ladder|hang/i, 'treestand'],
  [/blind/i, 'blind'],
  [/glass/i, 'glassing'],
  [/cam/i, 'camera'],
  [/bed/i, 'bedding'],
  [/food|feed|plot|field/i, 'feeding'],
  [/water|spring|tank|creek|pond/i, 'water'],
  [/wallow/i, 'wallow'],
  [/rub/i, 'rub'],
  [/scrape/i, 'scrape'],
  [/track|sign|scat|trail(?!head)/i, 'tracks'],
  [/elk|bull/i, 'elk'],
  [/bear/i, 'bear'],
  [/turkey|grouse|quail|chukar|bird/i, 'bird'],
  [/kill|harvest|down/i, 'harvest'],
  [/blood/i, 'blood'],
  [/park|truck/i, 'parking'],
  [/camp/i, 'camp'],
  [/trailhead|th\b/i, 'trailhead'],
  [/gate/i, 'gate'],
  [/hazard|danger|cliff/i, 'hazard'],
  [/deer|buck|doe|sighting|saw/i, 'sighting'],
]

function guessIcon(...hints: (string | undefined)[]): string {
  const text = hints.filter(Boolean).join(' ')
  return ICON_WORDS.find(([re]) => re.test(text))?.[1] ?? 'pin'
}

const strip = (c: GeoJSON.Position): LngLat => [c[0], c[1]]

export type ImportResult = { records: Draft[]; counts: Record<string, number> }

export function parseGeoFile(name: string, text: string): ImportResult {
  const doc = new DOMParser().parseFromString(text, 'text/xml')
  if (doc.getElementsByTagName('parsererror').length)
    throw new Error('That file is not valid XML.')
  const isGpx =
    /\.gpx$/i.test(name) || doc.documentElement.nodeName.toLowerCase() === 'gpx'
  const fc = (isGpx ? gpx(doc) : kml(doc)) as GeoJSON.FeatureCollection

  const folder: Folder = {
    kind: 'folder',
    id: newId(),
    name: name.replace(/\.(gpx|kml)$/i, ''),
    createdAt: 0,
    updatedAt: 0,
  }
  const records: Draft[] = [folder]
  const counts: Record<string, number> = {
    waypoint: 0,
    line: 0,
    area: 0,
    track: 0,
  }
  const base = { folderId: folder.id }

  for (const f of fc.features) {
    const p = (f.properties ?? {}) as Record<string, any>
    const title = String(p.name ?? '').trim()
    const notes =
      [p.desc, p.description, p.cmt]
        .filter((v) => typeof v === 'string' && v.trim())
        .join('\n') || undefined
    const color =
      typeof p.stroke === 'string'
        ? p.stroke
        : typeof p['marker-color'] === 'string'
          ? p['marker-color']
          : undefined
    const g = f.geometry
    if (!g) continue

    if (g.type === 'Point') {
      const w: Omit<Waypoint, 'createdAt' | 'updatedAt'> = {
        ...base,
        kind: 'waypoint',
        id: newId(),
        name: title || 'Waypoint',
        notes,
        position: strip(g.coordinates),
        icon: guessIcon(p.sym, p.type, title),
      }
      records.push(w)
      counts.waypoint++
    } else if (g.type === 'LineString' || g.type === 'MultiLineString') {
      const lines = g.type === 'LineString' ? [g.coordinates] : g.coordinates
      const times: (string[] | undefined)[] =
        g.type === 'LineString'
          ? [p.coordinateProperties?.times]
          : (p.coordinateProperties?.times ?? [])
      lines.forEach((coords, li) => {
        const t = times[li]
        const isTrack = p._gpxType === 'trk' || Array.isArray(t)
        if (isTrack) {
          const points: TrackPoint[] = coords.map((c, i) => [
            c[0],
            c[1],
            c[2] ?? null,
            t?.[i] ? Date.parse(t[i]) : 0,
          ])
          const rec: Omit<Track, 'createdAt' | 'updatedAt'> = {
            ...base,
            kind: 'track',
            id: newId(),
            name: title || 'Track',
            notes,
            color,
            points,
          }
          records.push(rec)
          counts.track++
        } else {
          const rec: Omit<Line, 'createdAt' | 'updatedAt'> = {
            ...base,
            kind: 'line',
            id: newId(),
            name: title || 'Line',
            notes,
            color,
            coords: coords.map(strip),
          }
          records.push(rec)
          counts.line++
        }
      })
    } else if (g.type === 'Polygon' || g.type === 'MultiPolygon') {
      const polys = g.type === 'Polygon' ? [g.coordinates] : g.coordinates
      for (const rings of polys) {
        const ring = rings[0].map(strip)
        if (
          ring.length > 1 &&
          ring[0][0] === ring[ring.length - 1][0] &&
          ring[0][1] === ring[ring.length - 1][1]
        )
          ring.pop()
        const rec: Omit<Area, 'createdAt' | 'updatedAt'> = {
          ...base,
          kind: 'area',
          id: newId(),
          name: title || 'Area',
          notes,
          color: typeof p.fill === 'string' ? p.fill : color,
          coords: ring,
        }
        records.push(rec)
        counts.area++
      }
    }
  }
  return { records, counts }
}

// ---------- Export ----------

const esc = (s = '') =>
  s.replace(
    /[<>&'"]/g,
    (c) =>
      ({
        '<': '&lt;',
        '>': '&gt;',
        '&': '&amp;',
        "'": '&apos;',
        '"': '&quot;',
      })[c]!
  )
const iso = (t: number) => (t ? new Date(t).toISOString() : '')

export function toGpx(items: MarkupRecord[]): string {
  const parts: string[] = []
  for (const r of items) {
    if (r.kind === 'waypoint') {
      parts.push(
        `<wpt lat="${r.position[1]}" lon="${r.position[0]}"><name>${esc(r.name)}</name>` +
          `${r.notes ? `<desc>${esc(r.notes)}</desc>` : ''}<sym>${esc(WAYPOINT_ICONS[r.icon]?.label ?? 'Pin')}</sym></wpt>`
      )
    }
  }
  for (const r of items) {
    if (r.kind === 'line') {
      parts.push(
        `<rte><name>${esc(r.name)}</name>${r.coords.map(([x, y]) => `<rtept lat="${y}" lon="${x}"/>`).join('')}</rte>`
      )
    } else if (r.kind === 'track' || r.kind === 'area') {
      const pts: TrackPoint[] =
        r.kind === 'track'
          ? r.points
          : [...r.coords, r.coords[0]].map(([x, y]) => [x, y, null, 0])
      const seg = pts
        .map(
          ([x, y, e, t]) =>
            `<trkpt lat="${y}" lon="${x}">${e !== null ? `<ele>${e.toFixed(1)}</ele>` : ''}${t ? `<time>${iso(t)}</time>` : ''}</trkpt>`
        )
        .join('')
      parts.push(
        `<trk><name>${esc(r.name)}</name><trkseg>${seg}</trkseg></trk>`
      )
    }
  }
  return `<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="Ridgeline" xmlns="http://www.topografix.com/GPX/1/1">\n${parts.join('\n')}\n</gpx>\n`
}

const kmlColor = (hex = '#e8641b', alpha = 'ff') => {
  const h = hex.replace('#', '').padEnd(6, '0')
  return `${alpha}${h.slice(4, 6)}${h.slice(2, 4)}${h.slice(0, 2)}`
}

export function toKml(items: MarkupRecord[]): string {
  const coords = (c: LngLat[]) => c.map(([x, y]) => `${x},${y}`).join(' ')
  const marks = items.map((r) => {
    const head = `<name>${esc(r.name)}</name>${r.notes ? `<description>${esc(r.notes)}</description>` : ''}`
    const style = `<Style><LineStyle><color>${kmlColor(r.color)}</color><width>3</width></LineStyle><PolyStyle><color>${kmlColor(r.color, '55')}</color></PolyStyle></Style>`
    switch (r.kind) {
      case 'waypoint':
        return `<Placemark>${head}<Point><coordinates>${r.position[0]},${r.position[1]}</coordinates></Point></Placemark>`
      case 'line':
        return `<Placemark>${head}${style}<LineString><coordinates>${coords(r.coords)}</coordinates></LineString></Placemark>`
      case 'track':
        return `<Placemark>${head}${style}<LineString><coordinates>${r.points.map(([x, y, e]) => `${x},${y}${e !== null ? `,${e}` : ''}`).join(' ')}</coordinates></LineString></Placemark>`
      case 'area':
        return `<Placemark>${head}${style}<Polygon><outerBoundaryIs><LinearRing><coordinates>${coords([...r.coords, r.coords[0]])}</coordinates></LinearRing></outerBoundaryIs></Polygon></Placemark>`
    }
    return ''
  })
  return `<?xml version="1.0" encoding="UTF-8"?>\n<kml xmlns="http://www.opengis.net/kml/2.2"><Document><name>Ridgeline export</name>\n${marks.join('\n')}\n</Document></kml>\n`
}

export function downloadText(filename: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }))
  const a = Object.assign(document.createElement('a'), {
    href: url,
    download: filename,
  })
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
