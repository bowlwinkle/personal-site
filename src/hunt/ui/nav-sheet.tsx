import { Crosshair, Navigation, Square } from 'lucide-react'
import { LngLat } from '../data/types'
import { useGps } from '../geo/gps'
import {
  bearing,
  compassName,
  distance,
  fmtCoord,
  fmtDistance,
  Units,
} from '../geo/measure'
import { Sheet, Stat } from './bits'

/** Opened by tapping the go-to line or its target. */
export function NavSheet({
  target,
  units,
  onClose,
  onStop,
  onZoomTo,
}: {
  target: LngLat
  units: Units
  onClose: () => void
  onStop: () => void
  onZoomTo: (p: LngLat) => void
}) {
  const { fix } = useGps()
  const d = fix ? distance(fix.point, target) : null
  const b = fix ? bearing(fix.point, target) : null
  // Rough walking time over hunting terrain: ~1.6 mph
  const minutes = d !== null ? Math.round(d / 43) : null

  return (
    <Sheet
      title="Going to"
      subtitle={fmtCoord(target)}
      onClose={onClose}
      actions={
        <>
          <button
            type="button"
            className="hBtn"
            onClick={() => onZoomTo(target)}
          >
            <Crosshair size={16} /> Show target
          </button>
          <button type="button" className="hBtn hDanger" onClick={onStop}>
            <Square size={14} /> Stop
          </button>
        </>
      }
    >
      {fix && d !== null && b !== null ? (
        <>
          <div className="hNavDial" aria-hidden>
            <Navigation
              size={44}
              style={{
                transform: `rotate(${b - (fix.heading ?? 0) - 45}deg)`,
              }}
            />
          </div>
          <div className="hStats">
            <Stat label="Distance" value={fmtDistance(d, units)} />
            <Stat
              label="Bearing"
              value={`${compassName(b)} ${Math.round(b)}°`}
            />
            <Stat
              label="Walk"
              value={
                minutes! < 60
                  ? `${minutes} min`
                  : `${Math.floor(minutes! / 60)} h ${minutes! % 60} m`
              }
            />
          </div>
          <p className="hMuted">
            {fix.heading !== null
              ? 'The arrow points the way to go, relative to where you face.'
              : 'Arrow is relative to north (no compass on this device).'}
          </p>
        </>
      ) : (
        <p className="hMuted">
          Turn on your location to see distance and direction.
        </p>
      )}
    </Sheet>
  )
}
