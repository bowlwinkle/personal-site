import { useMemo, useState } from 'react'
import { liveRecords, newId, store, useHunt } from '../data/store'
import { LngLat, LogEntry, Sighting, SPECIES, Waypoint } from '../data/types'
import { compassName } from '../geo/measure'
import { forecast, hourIndex } from '../conditions/weather'
import { sunTimes } from '../conditions/sun'
import { Plus, Wind } from 'lucide-react'
import { Sheet, WindArrow } from './bits'
import { WaypointBadge } from './icons'

// A hunting journal: each sit or day out, what you saw, the weather, and
// what you took. The stats at the top show which stands and winds produce.

const PERIODS: { id: LogEntry['period']; label: string }[] = [
  { id: 'am', label: 'Morning' },
  { id: 'midday', label: 'Midday' },
  { id: 'pm', label: 'Evening' },
  { id: 'all-day', label: 'All day' },
]

const todayIso = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export function LogPanel({
  onClose,
  here,
}: {
  onClose: () => void
  here: LngLat
}) {
  const records = useHunt((s) => s.records)
  const entries = useMemo(
    () =>
      liveRecords(records, 'log').sort(
        (a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt
      ),
    [records]
  )
  const waypoints = useMemo(() => liveRecords(records, 'waypoint'), [records])
  const [editing, setEditing] = useState<LogEntry | null>(null)

  const stats = useMemo(() => {
    const byStand = new Map<
      string,
      { sits: number; seen: number; harvests: number }
    >()
    for (const e of entries) {
      const key = e.waypointId ?? ''
      const row = byStand.get(key) ?? { sits: 0, seen: 0, harvests: 0 }
      row.sits++
      row.seen += e.sightings.reduce((s, x) => s + x.count, 0)
      if (e.harvest) row.harvests++
      byStand.set(key, row)
    }
    return Array.from(byStand.entries()).sort(
      (a, b) => b[1].seen / b[1].sits - a[1].seen / a[1].sits
    )
  }, [entries])

  if (editing) {
    return (
      <LogForm
        entry={editing}
        waypoints={waypoints}
        here={here}
        onDone={() => setEditing(null)}
      />
    )
  }

  const startNew = () =>
    setEditing({
      kind: 'log',
      id: newId(),
      date: todayIso(),
      period:
        new Date().getHours() < 11
          ? 'am'
          : new Date().getHours() < 15
            ? 'midday'
            : 'pm',
      sightings: [],
      createdAt: 0,
      updatedAt: 0,
    })

  return (
    <Sheet
      title="Hunt log"
      subtitle={`${entries.length} entries · ${entries.filter((e) => e.harvest).length} harvests`}
      onClose={onClose}
      actions={
        <button type="button" className="hBtn hPrimary" onClick={startNew}>
          <Plus size={16} /> Log a sit
        </button>
      }
    >
      {stats.length > 0 && (
        <>
          <h3 className="hH3">By spot</h3>
          <table className="hStatsTable">
            <thead>
              <tr>
                <th>Spot</th>
                <th>Sits</th>
                <th>Seen / sit</th>
                <th>Harvests</th>
              </tr>
            </thead>
            <tbody>
              {stats.map(([id, s]) => (
                <tr key={id}>
                  <td>
                    {id
                      ? ((records[id] as { name?: string })?.name ??
                        'Deleted spot')
                      : 'No spot'}
                  </td>
                  <td>{s.sits}</td>
                  <td>{(s.seen / s.sits).toFixed(1)}</td>
                  <td>{s.harvests}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}

      <ul className="hList">
        {entries.map((e) => {
          const spot = e.waypointId
            ? (records[e.waypointId] as
                | { name?: string; icon?: string }
                | undefined)
            : undefined
          const seen = e.sightings.reduce((s, x) => s + x.count, 0)
          return (
            <li key={e.id}>
              <button
                type="button"
                className="hListItem"
                onClick={() => setEditing(e)}
              >
                <WaypointBadge
                  icon={e.harvest ? 'harvest' : (spot?.icon ?? 'note')}
                />
                <span className="hListText">
                  <span>
                    {new Date(`${e.date}T12:00`).toLocaleDateString([], {
                      weekday: 'short',
                      month: 'short',
                      day: 'numeric',
                    })}{' '}
                    · {PERIODS.find((p) => p.id === e.period)?.label}
                    {spot?.name ? ` · ${spot.name}` : ''}
                  </span>
                  <small>
                    {seen
                      ? `${seen} seen (${e.sightings.map((s) => `${s.count} ${s.species}`).join(', ')})`
                      : 'Nothing seen'}
                    {e.weather?.windFrom !== undefined &&
                      ` · ${Math.round(e.weather.windMph ?? 0)} mph ${compassName(e.weather.windFrom)}`}
                    {e.harvest && ` · harvested ${e.harvest.species}`}
                  </small>
                </span>
              </button>
            </li>
          )
        })}
      </ul>
      {entries.length === 0 && (
        <p className="hMuted">
          No entries yet. Log each sit and the stats will show which spots and
          winds produce.
        </p>
      )}
    </Sheet>
  )
}

function LogForm({
  entry,
  waypoints,
  here,
  onDone,
}: {
  entry: LogEntry
  waypoints: Waypoint[]
  here: LngLat
  onDone: () => void
}) {
  const [e, setE] = useState<LogEntry>(entry)
  const [weatherNote, setWeatherNote] = useState<string | null>(null)
  const isNew = entry.createdAt === 0
  const patch = (p: Partial<LogEntry>) => setE((prev) => ({ ...prev, ...p }))
  const setSighting = (k: number, p: Partial<Sighting>) =>
    patch({
      sightings: e.sightings.map((s, i) => (i === k ? { ...s, ...p } : s)),
    })

  const fillWeather = async () => {
    setWeatherNote('Fetching…')
    try {
      const spot = waypoints.find((w) => w.id === e.waypointId)
      const point = spot?.position ?? here
      const [f] = await forecast([point])
      const day = new Date(`${e.date}T12:00`)
      const sun = sunTimes(day, point)
      const at =
        e.period === 'am'
          ? sun.sunrise.getTime() + 3600000
          : e.period === 'pm'
            ? sun.sunset.getTime() - 3600000
            : day.getTime()
      if (at < f.time[0] || at > f.time[f.time.length - 1])
        throw new Error(
          'Weather is only available for the last 2 days and next week.'
        )
      const i = hourIndex(f, at)
      patch({
        weather: {
          tempF: f.tempF[i],
          windMph: f.windMph[i],
          gustMph: f.gustMph[i],
          windFrom: f.windFrom[i],
          pressureHpa: f.pressureHpa[i],
          cloudPct: f.cloudPct[i],
        },
      })
      setWeatherNote(null)
    } catch (err) {
      setWeatherNote((err as Error).message)
    }
  }

  const save = () => {
    store.put<LogEntry>({
      ...e,
      sightings: e.sightings.filter((s) => s.count > 0),
    })
    onDone()
  }

  return (
    <Sheet
      title={isNew ? 'Log a sit' : 'Edit entry'}
      onClose={onDone}
      actions={
        <>
          <button type="button" className="hBtn hPrimary" onClick={save}>
            Save
          </button>
          {!isNew && (
            <button
              type="button"
              className="hBtn hDanger"
              onClick={() => {
                if (window.confirm('Delete this entry?')) {
                  store.remove(e.id)
                  onDone()
                }
              }}
            >
              Delete
            </button>
          )}
        </>
      }
    >
      <div className="hRow">
        <label className="hField">
          <span>Date</span>
          <input
            type="date"
            value={e.date}
            onChange={(ev) => patch({ date: ev.target.value })}
          />
        </label>
        <label className="hField">
          <span>When</span>
          <select
            value={e.period}
            onChange={(ev) =>
              patch({ period: ev.target.value as LogEntry['period'] })
            }
          >
            {PERIODS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      <label className="hField">
        <span>Spot</span>
        <select
          value={e.waypointId ?? ''}
          onChange={(ev) => patch({ waypointId: ev.target.value || undefined })}
        >
          <option value="">None / roaming</option>
          {waypoints.map((w) => (
            <option key={w.id} value={w.id}>
              {w.name}
            </option>
          ))}
        </select>
      </label>

      <fieldset className="hField">
        <legend>Seen</legend>
        {e.sightings.map((s, k) => (
          <div key={k} className="hRow">
            <select
              value={s.species}
              onChange={(ev) => setSighting(k, { species: ev.target.value })}
            >
              {SPECIES.map((sp) => (
                <option key={sp}>{sp}</option>
              ))}
            </select>
            <input
              type="number"
              min={0}
              inputMode="numeric"
              className="hNum"
              value={s.count}
              onChange={(ev) =>
                setSighting(k, { count: Number(ev.target.value) })
              }
            />
            <input
              placeholder="e.g. 2 does, 1 spike"
              value={s.note ?? ''}
              onChange={(ev) => setSighting(k, { note: ev.target.value })}
            />
          </div>
        ))}
        <button
          type="button"
          className="hBtn"
          onClick={() =>
            patch({
              sightings: [
                ...e.sightings,
                {
                  species:
                    e.sightings[e.sightings.length - 1]?.species ?? SPECIES[0],
                  count: 1,
                },
              ],
            })
          }
        >
          <Plus size={16} /> Add sighting
        </button>
      </fieldset>

      <fieldset className="hField">
        <legend>Weather</legend>
        {e.weather ? (
          <p className="hRow">
            {e.weather.windFrom !== undefined && (
              <WindArrow from={e.weather.windFrom} />
            )}
            {Math.round(e.weather.windMph ?? 0)} mph{' '}
            {e.weather.windFrom !== undefined &&
              compassName(e.weather.windFrom)}{' '}
            · {Math.round(e.weather.tempF ?? 0)}°F ·{' '}
            {Math.round(e.weather.pressureHpa ?? 0)} hPa · {e.weather.cloudPct}%
            cloud
          </p>
        ) : (
          <p className="hMuted">Not recorded.</p>
        )}
        <button type="button" className="hBtn" onClick={fillWeather}>
          <Wind size={16} /> Fill from forecast
        </button>
        {weatherNote && <p className="hMuted">{weatherNote}</p>}
      </fieldset>

      <fieldset className="hField">
        <legend>Harvest</legend>
        <label className="hRow">
          <input
            type="checkbox"
            checked={!!e.harvest}
            onChange={(ev) =>
              patch({
                harvest: ev.target.checked
                  ? { species: e.sightings[0]?.species ?? SPECIES[0] }
                  : undefined,
              })
            }
          />
          <span>Took an animal</span>
        </label>
        {e.harvest && (
          <div className="hRow">
            <select
              value={e.harvest.species}
              onChange={(ev) =>
                patch({ harvest: { ...e.harvest!, species: ev.target.value } })
              }
            >
              {SPECIES.map((sp) => (
                <option key={sp}>{sp}</option>
              ))}
            </select>
            <input
              placeholder="Details (points, shot distance…)"
              value={e.harvest.note ?? ''}
              onChange={(ev) =>
                patch({ harvest: { ...e.harvest!, note: ev.target.value } })
              }
            />
          </div>
        )}
      </fieldset>

      <label className="hField">
        <span>Notes</span>
        <textarea
          rows={4}
          value={e.notes ?? ''}
          onChange={(ev) => patch({ notes: ev.target.value })}
        />
      </label>
    </Sheet>
  )
}
