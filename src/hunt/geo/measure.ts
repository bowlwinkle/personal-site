import { LngLat } from '../data/types'

const R = 6371008.8 // mean earth radius, meters
const rad = (d: number) => (d * Math.PI) / 180
const deg = (r: number) => (r * 180) / Math.PI

export function distance(a: LngLat, b: LngLat): number {
  const dLat = rad(b[1] - a[1])
  const dLng = rad(b[0] - a[0])
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(a[1])) * Math.cos(rad(b[1])) * Math.sin(dLng / 2) ** 2
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)))
}

export function pathLength(coords: LngLat[]): number {
  let total = 0
  for (let i = 1; i < coords.length; i++)
    total += distance(coords[i - 1], coords[i])
  return total
}

/** Initial bearing from a to b, degrees clockwise from true north. */
export function bearing(a: LngLat, b: LngLat): number {
  const y = Math.sin(rad(b[0] - a[0])) * Math.cos(rad(b[1]))
  const x =
    Math.cos(rad(a[1])) * Math.sin(rad(b[1])) -
    Math.sin(rad(a[1])) * Math.cos(rad(b[1])) * Math.cos(rad(b[0] - a[0]))
  return (deg(Math.atan2(y, x)) + 360) % 360
}

/** The point `meters` away from `from` along `bearingDeg`. */
export function destination(
  from: LngLat,
  meters: number,
  bearingDeg: number
): LngLat {
  const d = meters / R
  const b = rad(bearingDeg)
  const lat1 = rad(from[1])
  const lng1 = rad(from[0])
  const lat2 = Math.asin(
    Math.sin(lat1) * Math.cos(d) + Math.cos(lat1) * Math.sin(d) * Math.cos(b)
  )
  const lng2 =
    lng1 +
    Math.atan2(
      Math.sin(b) * Math.sin(d) * Math.cos(lat1),
      Math.cos(d) - Math.sin(lat1) * Math.sin(lat2)
    )
  return [deg(lng2), deg(lat2)]
}

/** Area of a ring on the sphere, square meters. */
export function ringArea(coords: LngLat[]): number {
  if (coords.length < 3) return 0
  let total = 0
  for (let i = 0; i < coords.length; i++) {
    const [x1, y1] = coords[i]
    const [x2, y2] = coords[(i + 1) % coords.length]
    total += rad(x2 - x1) * (2 + Math.sin(rad(y1)) + Math.sin(rad(y2)))
  }
  return Math.abs((total * R * R) / 2)
}

export function centroid(coords: LngLat[]): LngLat {
  const n = coords.length || 1
  return [
    coords.reduce((s, c) => s + c[0], 0) / n,
    coords.reduce((s, c) => s + c[1], 0) / n,
  ]
}

/** Evenly spaced points along a path, for elevation profiles. */
export function samplePath(
  coords: LngLat[],
  count: number
): { point: LngLat; at: number }[] {
  const total = pathLength(coords)
  if (coords.length < 2 || total === 0)
    return coords.map((c) => ({ point: c, at: 0 }))
  const out: { point: LngLat; at: number }[] = []
  let seg = 0
  let segStart = 0
  for (let i = 0; i < count; i++) {
    const target = (total * i) / (count - 1)
    while (
      seg < coords.length - 2 &&
      segStart + distance(coords[seg], coords[seg + 1]) < target
    ) {
      segStart += distance(coords[seg], coords[seg + 1])
      seg++
    }
    const len = distance(coords[seg], coords[seg + 1]) || 1
    const t = Math.min(1, Math.max(0, (target - segStart) / len))
    const [a, b] = [coords[seg], coords[seg + 1]]
    out.push({
      point: [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t],
      at: target,
    })
  }
  return out
}

export function compassName(degrees: number): string {
  const names = [
    'N',
    'NNE',
    'NE',
    'ENE',
    'E',
    'ESE',
    'SE',
    'SSE',
    'S',
    'SSW',
    'SW',
    'WSW',
    'W',
    'WNW',
    'NW',
    'NNW',
  ]
  return names[Math.round((((degrees % 360) + 360) % 360) / 22.5) % 16]
}

// ---------- Formatting ----------

export type Units = 'imperial' | 'metric'

export function fmtDistance(m: number, units: Units): string {
  if (units === 'metric')
    return m < 1000
      ? `${Math.round(m)} m`
      : `${(m / 1000).toFixed(m < 10000 ? 2 : 1)} km`
  const ft = m * 3.28084
  if (ft < 1000) return `${Math.round(ft)} ft`
  const mi = m / 1609.344
  return `${mi.toFixed(mi < 10 ? 2 : 1)} mi`
}

export function fmtElevation(
  m: number | null | undefined,
  units: Units
): string {
  if (m === null || m === undefined || Number.isNaN(m)) return '–'
  return units === 'metric'
    ? `${Math.round(m)} m`
    : `${Math.round(m * 3.28084).toLocaleString()} ft`
}

export function fmtArea(m2: number, units: Units): string {
  if (units === 'metric')
    return m2 < 1e6
      ? `${(m2 / 10000).toFixed(1)} ha`
      : `${(m2 / 1e6).toFixed(2)} km²`
  const acres = m2 / 4046.8564
  return acres < 640 * 5
    ? `${acres < 10 ? acres.toFixed(1) : Math.round(acres).toLocaleString()} ac`
    : `${(acres / 640).toFixed(1)} sq mi`
}

export function fmtCoord([lng, lat]: LngLat): string {
  return `${lat.toFixed(5)}, ${lng.toFixed(5)}`
}

/** Parse "44.05, -121.31" or "44.05 -121.31" (lat first). */
export function parseCoord(text: string): LngLat | null {
  const m = text.trim().match(/^(-?\d+(?:\.\d+)?)[,\s]+(-?\d+(?:\.\d+)?)$/)
  if (!m) return null
  const lat = Number(m[1])
  const lng = Number(m[2])
  if (Math.abs(lat) > 90 || Math.abs(lng) > 180) return null
  return [lng, lat]
}

export function fmtDuration(ms: number): string {
  const s = Math.floor(ms / 1000)
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  return h ? `${h}h ${m}m` : `${m}m ${s % 60}s`
}
