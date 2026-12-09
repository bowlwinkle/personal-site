import { useState } from 'react'
import { liveRecords, useHunt } from '../data/store'
import { Search, MapPin, Crosshair } from 'lucide-react'
import { LngLat, MarkupRecord } from '../data/types'
import { WaypointBadge } from './icons'
import { parseCoord } from '../geo/measure'
import { ALL_STATES_BBOX } from '../states'

// Search your own markups, coordinates ("44.05, -121.31"), or places.
// Place search uses OpenStreetMap's Nominatim, only when you press Enter
// (their usage policy asks for no search-as-you-type).

type Result = {
  label: string
  sub?: string
  point: LngLat
  zoom?: number
  record?: MarkupRecord
}

export function SearchBox({ onPick }: { onPick: (r: Result) => void }) {
  const records = useHunt((s) => s.records)
  const [q, setQ] = useState('')
  const [places, setPlaces] = useState<Result[] | null>(null)
  const [busy, setBusy] = useState(false)
  const [open, setOpen] = useState(false)

  const text = q.trim().toLowerCase()
  const coord = parseCoord(q)
  const mine: Result[] = text
    ? liveRecords(records, 'waypoint')
        .filter((w) => w.name.toLowerCase().includes(text))
        .slice(0, 5)
        .map((w) => ({
          label: w.name,
          sub: 'Your waypoint',
          point: w.position,
          zoom: 15,
          record: w,
        }))
    : []

  const results: Result[] = [
    ...(coord
      ? [
          {
            label: `Go to ${q.trim()}`,
            sub: 'Coordinates',
            point: coord,
            zoom: 14,
          },
        ]
      : []),
    ...mine,
    ...(places ?? []),
  ]

  const searchPlaces = async () => {
    if (!text || coord) return
    setBusy(true)
    try {
      // Bias toward the states we have data for, but allow anywhere in the US
      const [w, s, e, n] = ALL_STATES_BBOX
      const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=6&countrycodes=us&viewbox=${w},${n},${e},${s}&q=${encodeURIComponent(q.trim())}`
      const res = await fetch(url, { headers: { Accept: 'application/json' } })
      const data = (await res.json()) as {
        display_name: string
        lat: string
        lon: string
        type: string
      }[]
      setPlaces(
        data.map((d) => ({
          label: d.display_name.split(',')[0],
          sub: d.display_name.split(',').slice(1, 3).join(',').trim(),
          point: [Number(d.lon), Number(d.lat)],
          zoom: 13,
        }))
      )
    } catch {
      setPlaces([])
    }
    setBusy(false)
  }

  return (
    <div className="hSearch">
      <form
        className="hSearchForm"
        onSubmit={(e) => {
          e.preventDefault()
          if (coord) {
            onPick(results[0])
            setOpen(false)
          } else searchPlaces()
        }}
      >
        <Search size={18} className="hSearchIcon" aria-hidden />
        <input
          type="search"
          placeholder="Search places, waypoints, or lat, lng"
          value={q}
          onChange={(e) => {
            setQ(e.target.value)
            setPlaces(null)
            setOpen(true)
          }}
          onFocus={() => setOpen(true)}
          aria-label="Search"
        />
      </form>
      {open && text && (
        <ul className="hSearchResults">
          {results.map((r, i) => (
            <li key={i}>
              <button
                type="button"
                onClick={() => {
                  onPick(r)
                  setOpen(false)
                }}
              >
                {r.record?.kind === 'waypoint' ? (
                  <WaypointBadge
                    icon={r.record.icon}
                    color={r.record.color}
                    size={26}
                  />
                ) : (
                  <span className="hResultIcon">
                    {r.sub === 'Coordinates' ? (
                      <Crosshair size={16} />
                    ) : (
                      <MapPin size={16} />
                    )}
                  </span>
                )}
                <span className="hResultText">
                  <span>{r.label}</span>
                  {r.sub && <small>{r.sub}</small>}
                </span>
              </button>
            </li>
          ))}
          {!coord && places === null && (
            <li className="hMuted">
              {busy ? 'Searching…' : 'Press Enter to search places'}
            </li>
          )}
          {places?.length === 0 && <li className="hMuted">No places found</li>}
          {places && places.length > 0 && (
            <li className="hCredit">Places © OpenStreetMap contributors</li>
          )}
        </ul>
      )}
    </div>
  )
}
