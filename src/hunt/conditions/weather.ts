import { LngLat } from '../data/types'

// Hourly forecast from Open-Meteo (free, no key, CC BY 4.0: credited in the
// Conditions panel). Times come back as unix seconds.

export type HourlyForecast = {
  time: number[] // epoch ms
  tempF: number[]
  windMph: number[]
  gustMph: number[]
  windFrom: number[] // degrees, direction the wind blows FROM
  precipPct: number[]
  pressureHpa: number[]
  cloudPct: number[]
  utcOffsetSeconds: number
}

const HOURLY =
  'temperature_2m,wind_speed_10m,wind_gusts_10m,wind_direction_10m,precipitation_probability,pressure_msl,cloud_cover'

const cache = new Map<string, { at: number; data: Promise<HourlyForecast[]> }>()
const TTL = 20 * 60 * 1000

function parse(raw: any): HourlyForecast {
  const h = raw.hourly
  return {
    time: h.time.map((t: number) => t * 1000),
    tempF: h.temperature_2m,
    windMph: h.wind_speed_10m,
    gustMph: h.wind_gusts_10m,
    windFrom: h.wind_direction_10m,
    precipPct: h.precipitation_probability,
    pressureHpa: h.pressure_msl,
    cloudPct: h.cloud_cover,
    utcOffsetSeconds: raw.utc_offset_seconds ?? 0,
  }
}

/** Forecasts for several points in one request (past 2 days + next 7). */
export function forecast(points: LngLat[]): Promise<HourlyForecast[]> {
  if (points.length === 0) return Promise.resolve([])
  // Round so nearby requests share the cache (~1 km)
  const lat = points.map((p) => p[1].toFixed(2)).join(',')
  const lng = points.map((p) => p[0].toFixed(2)).join(',')
  const key = `${lat}|${lng}`
  const hit = cache.get(key)
  if (hit && Date.now() - hit.at < TTL) return hit.data

  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}` +
    `&hourly=${HOURLY}&wind_speed_unit=mph&temperature_unit=fahrenheit` +
    `&timeformat=unixtime&timezone=auto&past_days=2&forecast_days=7`
  const data = fetch(url)
    .then((r) =>
      r.ok
        ? r.json()
        : Promise.reject(new Error(`Weather unavailable (${r.status})`))
    )
    .then((raw) => (Array.isArray(raw) ? raw : [raw]).map(parse))
  data.catch(() => cache.delete(key))
  cache.set(key, { at: Date.now(), data })
  return data
}

/** Index of the forecast hour nearest to `when`. */
export function hourIndex(f: HourlyForecast, when: number): number {
  let best = 0
  for (let i = 0; i < f.time.length; i++) {
    if (Math.abs(f.time[i] - when) < Math.abs(f.time[best] - when)) best = i
  }
  return best
}

/** Pressure trend over the 3 hours before `i`, hPa. */
export function pressureTrend(f: HourlyForecast, i: number): number {
  const j = Math.max(0, i - 3)
  return f.pressureHpa[i] - f.pressureHpa[j]
}

/** Smallest angle between two compass directions, degrees. */
export function angleDiff(a: number, b: number): number {
  const d = Math.abs((((a - b) % 360) + 360) % 360)
  return d > 180 ? 360 - d : d
}
