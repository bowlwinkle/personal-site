import { useEffect, useMemo, useState } from 'react'
import { getPhoto, savePhoto } from '../data/drive-sync'
import { liveRecords, newId, store, useHunt } from '../data/store'
import {
  COMPASS,
  Compass,
  LngLat,
  MARKUP_COLORS,
  MarkupRecord,
  Waypoint,
  WAYPOINT_ICONS,
} from '../data/types'
import { downloadText, toGpx, toKml } from '../geo/files'
import { useGps } from '../geo/gps'
import {
  bearing,
  compassName,
  distance,
  fmtArea,
  fmtCoord,
  fmtDistance,
  fmtDuration,
  pathLength,
  ringArea,
  Units,
} from '../geo/measure'
import {
  Camera,
  Download,
  Loader2,
  Navigation,
  Trash2,
  X,
  ZoomIn,
} from 'lucide-react'
import { Sheet } from './bits'
import { waypointGlyph } from './icons'
import { ElevationProfile } from './elevation-profile'

export function RecordSheet({
  record,
  units,
  onClose,
  onNavigate,
  onZoomTo,
}: {
  record: MarkupRecord
  units: Units
  onClose: () => void
  onNavigate: (p: LngLat) => void
  onZoomTo: (r: MarkupRecord) => void
}) {
  const records = useHunt((s) => s.records)
  const folders = useMemo(() => liveRecords(records, 'folder'), [records])
  const { fix } = useGps()
  const [name, setName] = useState(record.name)
  const [notes, setNotes] = useState(record.notes ?? '')
  const [confirmDelete, setConfirmDelete] = useState(false)

  useEffect(() => {
    setName(record.name)
    setNotes(record.notes ?? '')
    setConfirmDelete(false)
  }, [record.id])

  const update = (patch: Partial<MarkupRecord>) =>
    store.update(record.id, patch)

  const coords: LngLat[] =
    record.kind === 'line' || record.kind === 'area'
      ? record.coords
      : record.kind === 'track'
        ? record.points.map((p) => [p[0], p[1]] as LngLat)
        : []
  const profileCoords = useMemo(
    () => (record.kind === 'area' ? [...coords, coords[0]] : coords),
    [record]
  )
  const target: LngLat =
    record.kind === 'waypoint' ? record.position : coords[0]
  const kindLabel = {
    waypoint: 'Waypoint',
    line: 'Line',
    area: 'Area',
    track: 'Track',
  }[record.kind]

  const exportOne = (fmt: 'gpx' | 'kml') => {
    const safe = (record.name || kindLabel).replace(/[^\w-]+/g, '_')
    if (fmt === 'gpx')
      downloadText(`${safe}.gpx`, toGpx([record]), 'application/gpx+xml')
    else
      downloadText(
        `${safe}.kml`,
        toKml([record]),
        'application/vnd.google-earth.kml+xml'
      )
  }

  return (
    <Sheet
      title={
        <input
          className="hTitleInput"
          value={name}
          onChange={(e) => setName(e.target.value)}
          onBlur={() => name !== record.name && update({ name })}
          aria-label={`${kindLabel} name`}
        />
      }
      subtitle={kindLabel}
      onClose={onClose}
      actions={
        <>
          <button
            type="button"
            className="hBtn"
            onClick={() => onZoomTo(record)}
          >
            <ZoomIn size={16} /> Zoom to
          </button>
          {target && (
            <button
              type="button"
              className="hBtn"
              onClick={() => onNavigate(target)}
            >
              <Navigation size={16} /> Go to
            </button>
          )}
          <button
            type="button"
            className="hBtn"
            onClick={() => exportOne('gpx')}
          >
            <Download size={16} /> GPX
          </button>
          <button
            type="button"
            className="hBtn"
            onClick={() => exportOne('kml')}
          >
            <Download size={16} /> KML
          </button>
          {confirmDelete ? (
            <button
              type="button"
              className="hBtn hDanger"
              onClick={() => {
                store.remove(record.id)
                onClose()
              }}
            >
              Really delete?
            </button>
          ) : (
            <button
              type="button"
              className="hBtn hDanger"
              onClick={() => setConfirmDelete(true)}
            >
              <Trash2 size={16} /> Delete
            </button>
          )}
        </>
      }
    >
      {record.kind === 'waypoint' && <WaypointFields w={record} />}

      {record.kind !== 'waypoint' && (
        <div className="hStats">
          {record.kind === 'area' ? (
            <>
              <div className="hStat">
                <span className="hStatValue">
                  {fmtArea(ringArea(coords), units)}
                </span>
                <span className="hStatLabel">Area</span>
              </div>
              <div className="hStat">
                <span className="hStatValue">
                  {fmtDistance(pathLength([...coords, coords[0]]), units)}
                </span>
                <span className="hStatLabel">Perimeter</span>
              </div>
            </>
          ) : (
            <div className="hStat">
              <span className="hStatValue">
                {fmtDistance(pathLength(coords), units)}
              </span>
              <span className="hStatLabel">Distance</span>
            </div>
          )}
          {record.kind === 'track' &&
            record.points.length > 1 &&
            record.points[0][3] > 0 && (
              <div className="hStat">
                <span className="hStatValue">
                  {fmtDuration(
                    record.points[record.points.length - 1][3] -
                      record.points[0][3]
                  )}
                </span>
                <span className="hStatLabel">Time</span>
              </div>
            )}
        </div>
      )}

      {record.kind !== 'waypoint' && record.kind !== 'area' && (
        <ElevationProfile coords={profileCoords} units={units} />
      )}

      {fix && target && (
        <p className="hMuted">
          {fmtDistance(distance(fix.point, target), units)}{' '}
          {compassName(bearing(fix.point, target))} of you
          {record.kind === 'waypoint' && <> · {fmtCoord(record.position)}</>}
        </p>
      )}

      {record.kind !== 'waypoint' && (
        <fieldset className="hField">
          <legend>Color</legend>
          <div className="hSwatches">
            {MARKUP_COLORS.map((c) => (
              <button
                key={c}
                type="button"
                className={`hSwatch${(record.color ?? '') === c ? ' on' : ''}`}
                style={{ background: c }}
                onClick={() => update({ color: c })}
                aria-label={`Color ${c}`}
              />
            ))}
          </div>
        </fieldset>
      )}

      <label className="hField">
        <span>Notes</span>
        <textarea
          rows={3}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          onBlur={() => notes !== (record.notes ?? '') && update({ notes })}
        />
      </label>

      <label className="hField">
        <span>Folder</span>
        <select
          value={record.folderId ?? ''}
          onChange={(e) => update({ folderId: e.target.value || undefined })}
        >
          <option value="">No folder</option>
          {folders.map((f) => (
            <option key={f.id} value={f.id}>
              {f.name}
            </option>
          ))}
        </select>
      </label>
    </Sheet>
  )
}

function WaypointFields({ w }: { w: Waypoint }) {
  const icon = WAYPOINT_ICONS[w.icon] ?? WAYPOINT_ICONS.pin
  const showWinds = icon.stand || (w.goodWinds?.length ?? 0) > 0
  const toggleWind = (c: Compass) => {
    const set = new Set(w.goodWinds ?? [])
    if (set.has(c)) set.delete(c)
    else set.add(c)
    store.update<Waypoint>(w.id, {
      goodWinds: COMPASS.filter((x) => set.has(x)),
    })
  }

  return (
    <>
      <fieldset className="hField">
        <legend>Type</legend>
        <div className="hIconGrid">
          {Object.entries(WAYPOINT_ICONS).map(([key, def]) => {
            const Glyph = waypointGlyph(key)
            return (
              <button
                key={key}
                type="button"
                className={`hIconChoice${w.icon === key ? ' on' : ''}`}
                onClick={() => store.update<Waypoint>(w.id, { icon: key })}
                title={def.label}
              >
                <span
                  className="hIconChoiceGlyph"
                  style={{ background: def.color }}
                  aria-hidden
                >
                  <Glyph size={18} strokeWidth={2.2} />
                </span>
                <small>{def.label}</small>
              </button>
            )
          })}
        </div>
      </fieldset>

      {showWinds && (
        <fieldset className="hField">
          <legend>Good winds for this spot</legend>
          <p className="hMuted">
            Pick the winds that blow your scent away from where animals come
            from. The planner and scent cones use these.
          </p>
          <div className="hCompassPick">
            {COMPASS.map((c) => (
              <button
                key={c}
                type="button"
                className={`hChip${w.goodWinds?.includes(c) ? ' on' : ''}`}
                onClick={() => toggleWind(c)}
              >
                {c}
              </button>
            ))}
          </div>
        </fieldset>
      )}

      <Photos w={w} />
    </>
  )
}

function Photos({ w }: { w: Waypoint }) {
  const [urls, setUrls] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const ids = w.photoIds ?? []

  useEffect(() => {
    let cancelled = false
    const made: string[] = []
    Promise.all(ids.map(async (id) => [id, await getPhoto(id)] as const)).then(
      (pairs) => {
        if (cancelled) return
        const next: Record<string, string> = {}
        for (const [id, blob] of pairs) {
          if (blob) {
            next[id] = URL.createObjectURL(blob)
            made.push(next[id])
          }
        }
        setUrls(next)
      }
    )
    return () => {
      cancelled = true
      made.forEach((u) => URL.revokeObjectURL(u))
    }
  }, [ids.join(',')])

  const add = async (files: FileList | null) => {
    if (!files?.length) return
    setBusy(true)
    const added: string[] = []
    for (const file of Array.from(files)) {
      const id = newId()
      try {
        await savePhoto(file, id)
        added.push(id)
      } catch (e) {
        console.warn('Photo failed', e)
      }
    }
    store.update<Waypoint>(w.id, { photoIds: [...ids, ...added] })
    setBusy(false)
  }

  return (
    <div className="hField">
      <span>Photos</span>
      <div className="hPhotos">
        {ids.map((id) =>
          urls[id] ? (
            <a
              key={id}
              href={urls[id]}
              target="_blank"
              rel="noreferrer"
              className="hPhoto"
            >
              <img src={urls[id]} alt="" />
              <button
                type="button"
                className="hPhotoRemove"
                aria-label="Remove photo"
                onClick={(e) => {
                  e.preventDefault()
                  store.update<Waypoint>(w.id, {
                    photoIds: ids.filter((x) => x !== id),
                  })
                }}
              >
                <X size={14} />
              </button>
            </a>
          ) : (
            <span key={id} className="hPhoto hPhotoMissing">
              …
            </span>
          )
        )}
        <label className="hPhoto hPhotoAdd">
          {busy ? (
            <Loader2 size={20} className="hSpin" />
          ) : (
            <Camera size={20} />
          )}
          <input
            type="file"
            accept="image/*"
            multiple
            hidden
            onChange={(e) => add(e.target.files)}
          />
        </label>
      </div>
    </div>
  )
}
