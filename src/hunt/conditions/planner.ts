import { COMPASS, Compass, LngLat } from '../data/types'
import { destination } from '../geo/measure'
import { angleDiff, HourlyForecast } from './weather'
import { startOfDay, sunTimes } from './sun'

// Wind-based stand planning and scent cones.

export const compassDegrees = (c: Compass) => COMPASS.indexOf(c) * 45

/** Does a wind from `windFrom` suit a spot that hunts well on `good` winds? */
export function windFits(windFrom: number, good: Compass[]): boolean {
  return good.some((c) => angleDiff(windFrom, compassDegrees(c)) <= 30)
}

export type SitScore = {
  fit: number // 0..1 share of hours in the window with a good wind
  avgMph: number
  maxGust: number
  dominant: number // average wind-from, degrees
  swirly: boolean // light and variable: scent pools and swirls
}

export type DayPlan = { day: Date; am: SitScore | null; pm: SitScore | null }

function window(
  f: HourlyForecast,
  from: number,
  to: number,
  good: Compass[]
): SitScore | null {
  const idx: number[] = []
  for (let i = 0; i < f.time.length; i++)
    if (f.time[i] >= from && f.time[i] <= to) idx.push(i)
  if (idx.length === 0) return null
  const fit =
    idx.filter((i) => windFits(f.windFrom[i], good)).length / idx.length
  const avgMph = idx.reduce((s, i) => s + f.windMph[i], 0) / idx.length
  const maxGust = Math.max(...idx.map((i) => f.gustMph[i]))
  // Vector-average direction
  const sx = idx.reduce(
    (s, i) => s + Math.sin((f.windFrom[i] * Math.PI) / 180),
    0
  )
  const cx = idx.reduce(
    (s, i) => s + Math.cos((f.windFrom[i] * Math.PI) / 180),
    0
  )
  const dominant = ((Math.atan2(sx, cx) * 180) / Math.PI + 360) % 360
  const spread = Math.sqrt(sx * sx + cx * cx) / idx.length // 1 = steady
  return { fit, avgMph, maxGust, dominant, swirly: avgMph < 3 || spread < 0.6 }
}

/** Morning and evening sit scores for each of the next `days` days. */
export function planStand(
  f: HourlyForecast,
  position: LngLat,
  good: Compass[],
  days = 7
): DayPlan[] {
  const out: DayPlan[] = []
  const today = startOfDay(new Date())
  for (let d = 0; d < days; d++) {
    const day = new Date(today.getTime() + d * 86400000 + 12 * 3600000)
    const sun = sunTimes(day, position)
    const hr = 3600000
    out.push({
      day,
      am: window(
        f,
        sun.sunrise.getTime() - hr,
        sun.sunrise.getTime() + 3 * hr,
        good
      ),
      pm: window(
        f,
        sun.sunset.getTime() - 3 * hr,
        sun.sunset.getTime() + hr / 2,
        good
      ),
    })
  }
  return out
}

/**
 * Where your scent goes: a cone downwind of the spot. Wider when the wind is
 * light or gusty (it wanders), longer when it's stronger.
 */
export function scentCone(
  origin: LngLat,
  windFrom: number,
  mph: number,
  gust: number
): LngLat[] {
  const downwind = (windFrom + 180) % 360
  const half = Math.min(
    45,
    14 + (mph < 3 ? 20 : 0) + Math.max(0, gust - mph) * 1.2
  )
  const length = Math.min(900, 180 + mph * 45)
  const ring: LngLat[] = [origin]
  for (let a = -half; a <= half; a += half / 6)
    ring.push(destination(origin, length, downwind + a))
  ring.push(origin)
  return ring
}
