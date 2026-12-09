import { useEffect, useMemo, useState } from 'react'
import { LngLat } from '../data/types'
import { compassName, fmtCoord } from '../geo/measure'
import { ScentWind } from '../map/map-view'
import {
  fmtTime,
  moonInfo,
  solunar,
  solunarRating,
  sunTimes,
} from '../conditions/sun'
import {
  forecast,
  HourlyForecast,
  hourIndex,
  pressureTrend,
} from '../conditions/weather'
import { MapPin } from 'lucide-react'
import { Credit, Sheet, Stat, Toggle, WindArrow } from './bits'

export function ConditionsPanel({
  point,
  onClose,
  onUseMapCenter,
  scent,
  onScent,
}: {
  point: LngLat
  onClose: () => void
  onUseMapCenter: () => void
  scent: ScentWind | null
  onScent: (s: ScentWind | null) => void
}) {
  const [f, setF] = useState<HourlyForecast | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [hourAt, setHourAt] = useState<number | null>(null) // selected forecast hour (epoch ms)

  useEffect(() => {
    let cancelled = false
    setF(null)
    setError(null)
    forecast([point])
      .then(([data]) => !cancelled && setF(data))
      .catch(
        (e) =>
          !cancelled &&
          setError(
            navigator.onLine
              ? e.message
              : 'Weather needs a connection. Sun and moon times below still work offline.'
          )
      )
    return () => {
      cancelled = true
    }
  }, [point])

  const now = Date.now()
  const i = f ? hourIndex(f, hourAt ?? now) : -1
  const next24 = useMemo(() => {
    if (!f) return []
    const start = hourIndex(f, now)
    return Array.from({ length: 24 }, (_, k) => start + k).filter(
      (k) => k < f.time.length
    )
  }, [f])

  // Keep scent cones in step with the chosen hour
  useEffect(() => {
    if (!f || i < 0 || !scent) return
    const next = {
      windFrom: f.windFrom[i],
      mph: f.windMph[i],
      gust: f.gustMph[i],
    }
    if (next.windFrom !== scent.windFrom || next.mph !== scent.mph)
      onScent(next)
  }, [f, i])

  const today = new Date()
  const sun = sunTimes(today, point)
  const moon = moonInfo(today, point)
  const periods = solunar(today, point)
  const trend = f && i >= 0 ? pressureTrend(f, i) : 0

  return (
    <Sheet
      title="Wind & conditions"
      subtitle={
        <button type="button" className="hLinkBtn" onClick={onUseMapCenter}>
          <MapPin size={14} /> {fmtCoord(point)} · use map center
        </button>
      }
      onClose={onClose}
    >
      {error && <p className="hNotice">{error}</p>}
      {!f && !error && <p className="hMuted">Loading forecast…</p>}

      {f && i >= 0 && (
        <>
          <div className="hNow">
            <WindArrow from={f.windFrom[i]} size={44} />
            <div>
              <div className="hBig">
                {Math.round(f.windMph[i])} mph from {compassName(f.windFrom[i])}
              </div>
              <div className="hMuted">
                gusts {Math.round(f.gustMph[i])} ·{' '}
                {hourAt
                  ? new Date(f.time[i]).toLocaleString([], {
                      weekday: 'short',
                      hour: 'numeric',
                    })
                  : 'now'}
              </div>
            </div>
          </div>
          <div className="hStats">
            <Stat label="Temp" value={`${Math.round(f.tempF[i])}°F`} />
            <Stat label="Precip" value={`${f.precipPct[i] ?? 0}%`} />
            <Stat label="Cloud" value={`${f.cloudPct[i]}%`} />
            <Stat
              label="Pressure"
              value={
                <>
                  {Math.round(f.pressureHpa[i])}{' '}
                  {trend > 1 ? '↑' : trend < -1 ? '↓' : '→'}
                </>
              }
            />
          </div>

          <Toggle
            checked={!!scent}
            onChange={(on) =>
              onScent(
                on
                  ? {
                      windFrom: f.windFrom[i],
                      mph: f.windMph[i],
                      gust: f.gustMph[i],
                    }
                  : null
              )
            }
            label="Show scent cones on my stands"
          />
          <p className="hMuted">
            Cones point downwind of every stand, blind and glassing spot. Tap an
            hour below to see how they swing through the day.
          </p>

          <div className="hHours" role="list">
            {next24.map((k) => (
              <button
                key={k}
                type="button"
                role="listitem"
                className={`hHour${k === i ? ' on' : ''}`}
                onClick={() =>
                  setHourAt(k === hourIndex(f, now) ? null : f.time[k])
                }
              >
                <small>
                  {new Date(f.time[k]).toLocaleTimeString([], {
                    hour: 'numeric',
                  })}
                </small>
                <WindArrow from={f.windFrom[k]} size={18} />
                <span>{Math.round(f.windMph[k])}</span>
              </button>
            ))}
          </div>
        </>
      )}

      <h3 className="hH3">Today's light</h3>
      <div className="hStats">
        <Stat label="Legal start" value={fmtTime(sun.legalStart)} />
        <Stat label="Sunrise" value={fmtTime(sun.sunrise)} />
        <Stat label="Sunset" value={fmtTime(sun.sunset)} />
        <Stat label="Legal end" value={fmtTime(sun.legalEnd)} />
      </div>
      <p className="hCredit">
        Legal hours shown as ½ hour before sunrise to ½ hour after sunset, the
        usual big game rule in Oregon, Idaho and Montana. Check the regulations
        for your hunt.
      </p>

      <h3 className="hH3">Moon & solunar</h3>
      <p>
        {moon.phaseName} · {Math.round(moon.illumination * 100)}% lit · rises{' '}
        {fmtTime(moon.rise)}, sets {fmtTime(moon.set)}
      </p>
      <ul className="hPeriods">
        {periods.map((p, k) => (
          <li key={k} className={p.kind}>
            <strong>{p.kind === 'major' ? 'Major' : 'Minor'}</strong>{' '}
            {fmtTime(p.start)} – {fmtTime(p.end)}{' '}
            <span className="hMuted">{p.label}</span>
          </li>
        ))}
      </ul>

      <h3 className="hH3">Next 7 days</h3>
      <WeekStrip point={point} f={f} />

      <Credit>
        Weather:{' '}
        <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">
          Open-Meteo
        </a>{' '}
        (CC BY 4.0). Sun and moon computed on your device. Solunar ratings are
        folklore: fun, not science.
      </Credit>
    </Sheet>
  )
}

function WeekStrip({ point, f }: { point: LngLat; f: HourlyForecast | null }) {
  const days = Array.from({ length: 7 }, (_, d) => {
    const day = new Date()
    day.setDate(day.getDate() + d)
    day.setHours(12, 0, 0, 0)
    return day
  })
  return (
    <div className="hWeek">
      {days.map((day) => {
        const sun = sunTimes(day, point)
        const rating = solunarRating(day, point)
        const amIdx = f ? hourIndex(f, sun.sunrise.getTime() + 3600000) : -1
        const pmIdx = f ? hourIndex(f, sun.sunset.getTime() - 3600000) : -1
        return (
          <div key={day.toISOString()} className="hDay">
            <strong>{day.toLocaleDateString([], { weekday: 'short' })}</strong>
            <span title="Solunar rating">
              {'●'.repeat(rating)}
              {'○'.repeat(4 - rating)}
            </span>
            {f && (
              <>
                <span>
                  AM <WindArrow from={f.windFrom[amIdx]} size={14} />{' '}
                  {Math.round(f.windMph[amIdx])}
                </span>
                <span>
                  PM <WindArrow from={f.windFrom[pmIdx]} size={14} />{' '}
                  {Math.round(f.windMph[pmIdx])}
                </span>
                <small>
                  {Math.round(
                    Math.min(
                      ...f.tempF.slice(Math.max(0, amIdx - 4), pmIdx + 1)
                    )
                  )}
                  –{Math.round(Math.max(...f.tempF.slice(amIdx, pmIdx + 1)))}°
                </small>
              </>
            )}
          </div>
        )
      })}
    </div>
  )
}
