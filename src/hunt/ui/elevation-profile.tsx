import { useEffect, useState } from 'react'
import {
  Area,
  AreaChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { LngLat } from '../data/types'
import { elevations, gainLoss } from '../geo/elevation'
import { fmtDistance, fmtElevation, samplePath, Units } from '../geo/measure'
import { Stat } from './bits'

/** Elevation along a path from terrain data, with total climb and descent. */
export function ElevationProfile({
  coords,
  units,
}: {
  coords: LngLat[]
  units: Units
}) {
  const [rows, setRows] = useState<{ at: number; elev: number }[] | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let cancelled = false
    setRows(null)
    setFailed(false)
    if (coords.length < 2) return
    const samples = samplePath(coords, 80)
    elevations(samples.map((s) => s.point)).then((elev) => {
      if (cancelled) return
      const out = samples.flatMap((s, i) =>
        elev[i] === null ? [] : [{ at: s.at, elev: elev[i] as number }]
      )
      if (out.length < 2) setFailed(true)
      else setRows(out)
    })
    return () => {
      cancelled = true
    }
  }, [coords])

  if (coords.length < 2) return null
  if (failed)
    return (
      <p className="hMuted">Elevation unavailable offline for this area.</p>
    )
  if (!rows) return <p className="hMuted">Loading elevation…</p>

  const { gain, loss } = gainLoss(rows.map((r) => r.elev))
  const factor = units === 'metric' ? 1 : 3.28084
  const data = rows.map((r) => ({
    at: r.at,
    elev: Math.round(r.elev * factor),
  }))
  const min = Math.min(...rows.map((r) => r.elev))
  const max = Math.max(...rows.map((r) => r.elev))

  return (
    <div className="hProfile">
      <div className="hStats">
        <Stat label="Climb" value={fmtElevation(gain, units)} />
        <Stat label="Descent" value={fmtElevation(loss, units)} />
        <Stat label="Low" value={fmtElevation(min, units)} />
        <Stat label="High" value={fmtElevation(max, units)} />
      </div>
      <div className="hChart">
        <ResponsiveContainer width="100%" height={120}>
          <AreaChart
            data={data}
            margin={{ top: 6, right: 6, bottom: 0, left: 0 }}
          >
            <XAxis
              dataKey="at"
              type="number"
              domain={['dataMin', 'dataMax']}
              tickFormatter={(v) => fmtDistance(v, units)}
              tick={{ fontSize: 11 }}
              minTickGap={40}
            />
            <YAxis
              dataKey="elev"
              width={48}
              domain={['dataMin - 20', 'dataMax + 20']}
              tick={{ fontSize: 11 }}
              tickFormatter={(v) => Number(v).toLocaleString()}
            />
            <Tooltip
              formatter={(v) => [
                `${Number(v).toLocaleString()} ${units === 'metric' ? 'm' : 'ft'}`,
                'Elevation',
              ]}
              labelFormatter={(v) => fmtDistance(Number(v), units)}
            />
            <Area
              dataKey="elev"
              type="monotone"
              stroke="#2f5d46"
              fill="#2f5d46"
              fillOpacity={0.25}
              strokeWidth={2}
              isAnimationActive={false}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  )
}
