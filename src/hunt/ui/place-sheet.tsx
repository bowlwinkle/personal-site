import { useEffect, useState } from 'react'
import { LngLat } from '../data/types'
import { useGps } from '../geo/gps'
import {
  bearing,
  compassName,
  distance,
  fmtCoord,
  fmtDistance,
  fmtElevation,
  Units,
} from '../geo/measure'
import { identify, PlaceInfo } from '../map/identify'
import { fmtTime, sunTimes } from '../conditions/sun'
import { Check, Copy, MapPinPlus, Navigation, Wind } from 'lucide-react'
import { Sheet } from './bits'

export function PlaceSheet({
  point,
  zoom,
  units,
  onClose,
  onAddWaypoint,
  onNavigate,
  onConditions,
}: {
  point: LngLat
  zoom: number
  units: Units
  onClose: () => void
  onAddWaypoint: (p: LngLat) => void
  onNavigate: (p: LngLat) => void
  onConditions: (p: LngLat) => void
}) {
  const [info, setInfo] = useState<PlaceInfo | null>(null)
  const [copied, setCopied] = useState(false)
  const { fix } = useGps()

  useEffect(() => {
    let cancelled = false
    setInfo(null)
    identify(point, zoom).then((i) => !cancelled && setInfo(i))
    return () => {
      cancelled = true
    }
  }, [point, zoom])

  const sun = sunTimes(new Date(), point)
  const coord = fmtCoord(point)

  return (
    <Sheet
      title={
        info?.land?.owner ??
        (info
          ? info.landError
            ? 'Land status unavailable'
            : 'Private or unknown'
          : 'Looking this up…')
      }
      subtitle={info?.land?.detail}
      onClose={onClose}
      actions={
        <>
          <button
            type="button"
            className="hBtn hPrimary"
            onClick={() => onAddWaypoint(point)}
          >
            <MapPinPlus size={16} /> Add waypoint
          </button>
          <button
            type="button"
            className="hBtn"
            onClick={() => onNavigate(point)}
          >
            <Navigation size={16} /> Go to
          </button>
          <button
            type="button"
            className="hBtn"
            onClick={() => onConditions(point)}
          >
            <Wind size={16} /> Wind here
          </button>
        </>
      }
    >
      <dl className="hFacts">
        {info?.areas.map((a, i) => (
          <div key={i}>
            <dt>{a.layer}</dt>
            <dd>{a.name}</dd>
          </div>
        ))}
        {info?.taxlot && (
          <div>
            <dt>Tax lot</dt>
            <dd>
              {info.taxlot.id}
              {info.taxlot.acres ? ` · ${info.taxlot.acres.toFixed(1)} ac` : ''}
              {info.taxlot.county ? ` · ${info.taxlot.county} Co.` : ''}
              {info.taxlot.trs && (
                <span className="hMuted"> · {info.taxlot.trs}</span>
              )}
            </dd>
          </div>
        )}
        <div>
          <dt>Elevation</dt>
          <dd>{info ? fmtElevation(info.elevation, units) : '…'}</dd>
        </div>
        <div>
          <dt>Coordinates</dt>
          <dd>
            <button
              type="button"
              className="hLinkBtn"
              onClick={() => {
                navigator.clipboard?.writeText(coord)
                setCopied(true)
                setTimeout(() => setCopied(false), 1500)
              }}
            >
              {coord}{' '}
              {copied ? (
                <>
                  <Check size={14} /> copied
                </>
              ) : (
                <Copy size={14} />
              )}
            </button>
          </dd>
        </div>
        {fix && (
          <div>
            <dt>From you</dt>
            <dd>
              {fmtDistance(distance(fix.point, point), units)}{' '}
              {compassName(bearing(fix.point, point))} (
              {Math.round(bearing(fix.point, point))}°)
            </dd>
          </div>
        )}
        <div>
          <dt>Legal light today</dt>
          <dd>
            {fmtTime(sun.legalStart)} – {fmtTime(sun.legalEnd)}
            <span className="hMuted">
              {' '}
              (sunrise {fmtTime(sun.sunrise)}, sunset {fmtTime(sun.sunset)})
            </span>
          </dd>
        </div>
      </dl>
      {info?.land && (
        <p className="hCredit">
          Land: {info.land.source}. Not a legal survey; check boundaries and
          access before you go.
        </p>
      )}
      {info && !info.land && !info.landError && (
        <p className="hCredit">
          No public land record here, so assume it's private. Get permission
          before entering.
        </p>
      )}
      {info?.taxlot && (
        <p className="hCredit">
          Tax lots: Oregon Water Resources Dept. / county assessor. Look up the
          owner on the county assessor's site.
        </p>
      )}
    </Sheet>
  )
}
