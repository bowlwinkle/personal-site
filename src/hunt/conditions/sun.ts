import * as SunCalc from 'suncalc'
import { LngLat } from '../data/types'

// Sun, moon and solunar times, all computed on the device (works offline).
//
// Solunar periods follow the usual convention: major periods are about two
// hours centred on the moon passing overhead or underfoot; minor periods are
// about an hour centred on moonrise and moonset.

export type SunTimes = {
  dawn: Date // civil dawn
  sunrise: Date
  sunset: Date
  dusk: Date
  legalStart: Date // 30 min before sunrise
  legalEnd: Date // 30 min after sunset
  solarNoon: Date
}

export type Period = {
  kind: 'major' | 'minor'
  start: Date
  end: Date
  label: string
}

export type MoonInfo = {
  phase: number // 0 new, 0.5 full
  illumination: number // 0..1
  phaseName: string
  rise?: Date
  set?: Date
}

const MIN = 60 * 1000

export function sunTimes(day: Date, [lng, lat]: LngLat): SunTimes {
  const t = SunCalc.getTimes(noon(day), lat, lng)
  // Null only near the poles; fall back to fixed hours so nothing crashes
  const at = (d: Date | null, hour: number) =>
    d ?? new Date(new Date(day).setHours(hour, 0, 0, 0))
  const sunrise = at(t.sunrise, 7)
  const sunset = at(t.sunset, 17)
  return {
    dawn: at(t.dawn, 6),
    sunrise,
    sunset,
    dusk: at(t.dusk, 18),
    legalStart: new Date(sunrise.getTime() - 30 * MIN),
    legalEnd: new Date(sunset.getTime() + 30 * MIN),
    solarNoon: at(t.solarNoon, 12),
  }
}

export function moonInfo(day: Date, [lng, lat]: LngLat): MoonInfo {
  const ill = SunCalc.getMoonIllumination(noon(day))
  const times = SunCalc.getMoonTimes(startOfDay(day), lat, lng)
  return {
    phase: ill.phase,
    illumination: ill.fraction,
    phaseName: phaseName(ill.phase),
    rise: times.rise,
    set: times.set,
  }
}

export function solunar(day: Date, [lng, lat]: LngLat): Period[] {
  const start = startOfDay(day).getTime()
  const periods: Period[] = []

  // Moon transits: local maxima (overhead) and minima (underfoot) of altitude
  const step = 5 * MIN
  let prev = SunCalc.getMoonPosition(new Date(start - step), lat, lng).altitude
  let cur = SunCalc.getMoonPosition(new Date(start), lat, lng).altitude
  for (let t = start; t < start + 24 * 60 * MIN; t += step) {
    const next = SunCalc.getMoonPosition(new Date(t + step), lat, lng).altitude
    if (cur > prev && cur >= next)
      periods.push(around('major', t, 60, 'Moon overhead'))
    if (cur < prev && cur <= next)
      periods.push(around('major', t, 60, 'Moon underfoot'))
    prev = cur
    cur = next
  }

  const times = SunCalc.getMoonTimes(new Date(start), lat, lng)
  if (times.rise)
    periods.push(around('minor', times.rise.getTime(), 30, 'Moonrise'))
  if (times.set)
    periods.push(around('minor', times.set.getTime(), 30, 'Moonset'))
  return periods.sort((a, b) => a.start.getTime() - b.start.getTime())
}

/**
 * A rough 1–4 day rating: better near new and full moon, and when a solunar
 * period lines up with sunrise or sunset. Folk wisdom, shown as such.
 */
export function solunarRating(day: Date, point: LngLat): number {
  const { phase } = moonInfo(day, point)
  const nearNewOrFull = Math.min(phase, Math.abs(phase - 0.5), 1 - phase) < 0.07
  const sun = sunTimes(day, point)
  const overlaps = solunar(day, point).filter((p) =>
    [sun.sunrise, sun.sunset].some(
      (s) =>
        Math.abs(s.getTime() - (p.start.getTime() + p.end.getTime()) / 2) <
        90 * MIN
    )
  ).length
  return Math.min(4, 1 + (nearNewOrFull ? 1 : 0) + Math.min(2, overlaps))
}

function around(
  kind: Period['kind'],
  t: number,
  halfMinutes: number,
  label: string
): Period {
  return {
    kind,
    start: new Date(t - halfMinutes * MIN),
    end: new Date(t + halfMinutes * MIN),
    label,
  }
}

function phaseName(p: number): string {
  if (p < 0.03 || p > 0.97) return 'New moon'
  if (p < 0.22) return 'Waxing crescent'
  if (p < 0.28) return 'First quarter'
  if (p < 0.47) return 'Waxing gibbous'
  if (p < 0.53) return 'Full moon'
  if (p < 0.72) return 'Waning gibbous'
  if (p < 0.78) return 'Last quarter'
  return 'Waning crescent'
}

export function startOfDay(d: Date): Date {
  const x = new Date(d)
  x.setHours(0, 0, 0, 0)
  return x
}

function noon(d: Date): Date {
  const x = new Date(d)
  x.setHours(12, 0, 0, 0)
  return x
}

export const fmtTime = (d?: Date) =>
  d && !Number.isNaN(d.getTime())
    ? d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
    : '–'
