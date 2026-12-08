import { Fragment, useEffect, useMemo, useState } from 'react'
import { liveRecords, useHunt } from '../data/store'
import { Waypoint, WAYPOINT_ICONS } from '../data/types'
import { compassName } from '../geo/measure'
import { DayPlan, planStand, SitScore } from '../conditions/planner'
import { forecast, HourlyForecast } from '../conditions/weather'
import { Credit, Sheet, WindArrow } from './bits'
import { WaypointBadge } from './icons'

// Which stand to sit, morning and evening, for the next week, from the
// forecast wind at each stand and the winds you said each one hunts well on.

function Cell({ s }: { s: SitScore | null }) {
  if (!s) return <td className="hCell none">–</td>
  const grade = s.swirly
    ? 'swirl'
    : s.fit >= 0.75
      ? 'good'
      : s.fit >= 0.4
        ? 'ok'
        : 'bad'
  const title = `${Math.round(s.fit * 100)}% of hours on a good wind · avg ${Math.round(s.avgMph)} mph from ${compassName(s.dominant)} · gusts to ${Math.round(s.maxGust)}${s.swirly ? ' · light/variable: swirly' : ''}`
  return (
    <td className={`hCell ${grade}`} title={title}>
      <WindArrow from={s.dominant} size={14} />
      <small>{Math.round(s.avgMph)}</small>
    </td>
  )
}

export function PlannerPanel({
  onClose,
  onOpenStand,
}: {
  onClose: () => void
  onOpenStand: (w: Waypoint) => void
}) {
  const records = useHunt((s) => s.records)
  const stands = useMemo(
    () =>
      liveRecords(records, 'waypoint').filter(
        (w) => WAYPOINT_ICONS[w.icon]?.stand || (w.goodWinds?.length ?? 0) > 0
      ),
    [records]
  )
  const ready = stands.filter((s) => s.goodWinds?.length)
  const [forecasts, setForecasts] = useState<HourlyForecast[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const key = ready.map((s) => `${s.id}:${s.position.join(',')}`).join('|')

  useEffect(() => {
    let cancelled = false
    if (!ready.length) return
    setForecasts(null)
    setError(null)
    forecast(ready.map((s) => s.position))
      .then((f) => !cancelled && setForecasts(f))
      .catch(
        (e) =>
          !cancelled &&
          setError(
            navigator.onLine
              ? e.message
              : 'The planner needs a connection for the forecast.'
          )
      )
    return () => {
      cancelled = true
    }
  }, [key])

  const plans: DayPlan[][] = forecasts
    ? ready.map((s, i) => planStand(forecasts[i], s.position, s.goodWinds!))
    : []
  const days = plans[0]?.map((p) => p.day) ?? []

  // Best pick per sit: the highest-fit, non-swirly stand
  const best = (d: number, half: 'am' | 'pm') => {
    let pick: { stand: Waypoint; s: SitScore } | null = null
    plans.forEach((p, i) => {
      const s = p[d]?.[half]
      if (s && !s.swirly && s.fit >= 0.6 && (!pick || s.fit > pick.s.fit))
        pick = { stand: ready[i], s }
    })
    return pick as { stand: Waypoint; s: SitScore } | null
  }

  return (
    <Sheet
      title="Stand planner"
      subtitle="Morning and evening sits for the next 7 days"
      onClose={onClose}
      wide
    >
      {stands.length === 0 && (
        <p className="hNotice">
          Add a waypoint as a tree stand, ground blind or glassing spot, then
          pick the winds it hunts well on. The planner scores each sit against
          the forecast.
        </p>
      )}
      {stands.length > ready.length && (
        <div className="hNotice">
          These need their good winds set before they can be planned:{' '}
          {stands
            .filter((s) => !s.goodWinds?.length)
            .map((s) => (
              <button
                key={s.id}
                type="button"
                className="hLinkBtn"
                onClick={() => onOpenStand(s)}
              >
                {s.name}
              </button>
            ))}
        </div>
      )}
      {error && <p className="hNotice">{error}</p>}
      {ready.length > 0 && !forecasts && !error && (
        <p className="hMuted">Loading forecasts…</p>
      )}

      {forecasts && (
        <>
          <div className="hTableWrap">
            <table className="hPlan">
              <thead>
                <tr>
                  <th />
                  {days.map((d) => (
                    <th key={d.toISOString()} colSpan={2}>
                      {d.toLocaleDateString([], {
                        weekday: 'short',
                        day: 'numeric',
                      })}
                    </th>
                  ))}
                </tr>
                <tr>
                  <th />
                  {days.map((d) => (
                    <Fragment key={d.toISOString()}>
                      <th className="hHalf">AM</th>
                      <th className="hHalf">PM</th>
                    </Fragment>
                  ))}
                </tr>
              </thead>
              <tbody>
                {ready.map((s, i) => (
                  <tr key={s.id}>
                    <th>
                      <button
                        type="button"
                        className="hLinkBtn"
                        onClick={() => onOpenStand(s)}
                      >
                        <WaypointBadge
                          icon={s.icon}
                          color={s.color}
                          size={22}
                        />{' '}
                        {s.name}
                      </button>
                      <small className="hMuted">
                        {' '}
                        {s.goodWinds!.join(' ')}
                      </small>
                    </th>
                    {plans[i].map((p) => (
                      <Fragment key={p.day.toISOString()}>
                        <Cell s={p.am} />
                        <Cell s={p.pm} />
                      </Fragment>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="hLegend">
            <span>
              <i className="good" /> good wind
            </span>
            <span>
              <i className="ok" /> mixed
            </span>
            <span>
              <i className="bad" /> wrong wind
            </span>
            <span>
              <i className="swirl" /> light & variable
            </span>
          </div>

          <h3 className="hH3">Best sits</h3>
          <ul className="hBest">
            {days.map((d, k) =>
              (['am', 'pm'] as const).map((half) => {
                const b = best(k, half)
                return (
                  <li key={`${k}${half}`}>
                    <strong>
                      {d.toLocaleDateString([], { weekday: 'short' })}{' '}
                      {half.toUpperCase()}
                    </strong>{' '}
                    {b ? (
                      <>
                        {b.stand.name}{' '}
                        <span className="hMuted">
                          ({Math.round(b.s.fit * 100)}% on wind,{' '}
                          {Math.round(b.s.avgMph)} mph{' '}
                          {compassName(b.s.dominant)})
                        </span>
                      </>
                    ) : (
                      <span className="hMuted">
                        no stand fits; still-hunt or glass instead
                      </span>
                    )}
                  </li>
                )
              })
            )}
          </ul>
        </>
      )}
      <Credit>
        Morning = 1 h before sunrise to 3 h after; evening = 3 h before sunset
        to 30 min after. Forecast: Open-Meteo (CC BY 4.0). Terrain thermals can
        beat the forecast wind: mornings drift downhill, afternoons uphill.
      </Credit>
    </Sheet>
  )
}
