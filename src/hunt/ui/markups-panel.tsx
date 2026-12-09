import { useMemo, useRef, useState } from 'react'
import { liveRecords, newId, store, useHunt } from '../data/store'
import { Folder, HuntRecord, MarkupRecord, WAYPOINT_ICONS } from '../data/types'
import { downloadText, parseGeoFile, toGpx, toKml } from '../geo/files'
import {
  fmtArea,
  fmtDistance,
  pathLength,
  ringArea,
  Units,
} from '../geo/measure'
import {
  Eye,
  EyeOff,
  Folder as FolderIcon,
  Download,
  Upload,
} from 'lucide-react'
import { Sheet } from './bits'
import { KindBadge, WaypointBadge } from './icons'

function summary(r: MarkupRecord, units: Units) {
  switch (r.kind) {
    case 'waypoint':
      return WAYPOINT_ICONS[r.icon]?.label ?? 'Waypoint'
    case 'line':
      return fmtDistance(pathLength(r.coords), units)
    case 'track':
      return fmtDistance(pathLength(r.points.map((p) => [p[0], p[1]])), units)
    case 'area':
      return fmtArea(ringArea(r.coords), units)
  }
}

export function MarkupsPanel({
  units,
  onClose,
  onOpen,
}: {
  units: Units
  onClose: () => void
  onOpen: (r: MarkupRecord) => void
}) {
  const records = useHunt((s) => s.records)
  const [query, setQuery] = useState('')
  const [message, setMessage] = useState<string | null>(null)
  const [newFolder, setNewFolder] = useState('')
  const fileInput = useRef<HTMLInputElement>(null)

  const folders = useMemo(
    () =>
      liveRecords(records, 'folder').sort((a, b) =>
        a.name.localeCompare(b.name)
      ),
    [records]
  )
  const items = useMemo(() => {
    const q = query.trim().toLowerCase()
    return (
      Object.values(records).filter(
        (r) => !r.deleted && r.kind !== 'folder' && r.kind !== 'log'
      ) as MarkupRecord[]
    )
      .filter(
        (r) =>
          !q ||
          r.name.toLowerCase().includes(q) ||
          (r.notes ?? '').toLowerCase().includes(q)
      )
      .sort((a, b) => b.createdAt - a.createdAt)
  }, [records, query])

  const groups: { folder: Folder | null; items: MarkupRecord[] }[] = [
    ...folders.map((f) => ({
      folder: f,
      items: items.filter((i) => i.folderId === f.id),
    })),
    {
      folder: null,
      items: items.filter(
        (i) => !i.folderId || !folders.some((f) => f.id === i.folderId)
      ),
    },
  ]

  const importFiles = async (files: FileList | null) => {
    if (!files?.length) return
    const notes: string[] = []
    for (const file of Array.from(files)) {
      try {
        const text = await file.text()
        if (/\.json$/i.test(file.name)) {
          const data = JSON.parse(text)
          const recs = Object.values(
            (data.records ?? {}) as Record<string, HuntRecord>
          )
          for (const r of recs)
            if (!records[r.id] || records[r.id].updatedAt < r.updatedAt)
              store.put(r)
          notes.push(`${file.name}: restored ${recs.length} records`)
          continue
        }
        const { records: recs, counts } = parseGeoFile(file.name, text)
        recs.forEach((r) => store.put(r as HuntRecord))
        notes.push(
          `${file.name}: ${
            Object.entries(counts)
              .filter(([, n]) => n)
              .map(([k, n]) => `${n} ${k}${n === 1 ? '' : 's'}`)
              .join(', ') || 'nothing found'
          }`
        )
      } catch (e) {
        notes.push(`${file.name}: ${(e as Error).message}`)
      }
    }
    setMessage(notes.join(' · '))
    if (fileInput.current) fileInput.current.value = ''
  }

  const all = items
  const stamp = new Date().toISOString().slice(0, 10)

  return (
    <Sheet title="Markups" subtitle={`${all.length} saved`} onClose={onClose}>
      <input
        className="hInput"
        type="search"
        placeholder="Search names and notes"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />

      {groups.map(({ folder, items }) =>
        folder || items.length ? (
          <div key={folder?.id ?? 'none'} className="hFolder">
            <div className="hFolderHead">
              <strong>
                {folder ? (
                  <>
                    <FolderIcon size={16} /> {folder.name}
                  </>
                ) : (
                  'Not in a folder'
                )}
              </strong>
              <span className="hMuted">{items.length}</span>
              {folder && (
                <>
                  <button
                    type="button"
                    className="hLinkBtn"
                    onClick={() =>
                      store.update<Folder>(folder.id, {
                        hidden: !folder.hidden,
                      })
                    }
                    title={folder.hidden ? 'Show on map' : 'Hide on map'}
                  >
                    {folder.hidden ? <EyeOff size={16} /> : <Eye size={16} />}
                    {folder.hidden ? 'Hidden' : 'Shown'}
                  </button>
                  <button
                    type="button"
                    className="hLinkBtn"
                    onClick={() => {
                      if (
                        window.confirm(
                          `Delete the folder "${folder.name}"? Its ${items.length} markups move to "Not in a folder".`
                        )
                      ) {
                        items.forEach((i) =>
                          store.update(i.id, { folderId: undefined })
                        )
                        store.remove(folder.id)
                      }
                    }}
                  >
                    Delete
                  </button>
                </>
              )}
            </div>
            <ul className="hList">
              {items.map((r) => (
                <li key={r.id}>
                  <button
                    type="button"
                    className={`hListItem${r.hidden ? ' dim' : ''}`}
                    onClick={() => onOpen(r)}
                  >
                    {r.kind === 'waypoint' ? (
                      <WaypointBadge icon={r.icon} color={r.color} />
                    ) : (
                      <KindBadge kind={r.kind} color={r.color} />
                    )}
                    <span className="hListText">
                      <span>{r.name}</span>
                      <small>{summary(r, units)}</small>
                    </span>
                  </button>
                  <button
                    type="button"
                    className="hIconBtn"
                    title={r.hidden ? 'Show' : 'Hide'}
                    onClick={() => store.update(r.id, { hidden: !r.hidden })}
                  >
                    {r.hidden ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ) : null
      )}

      <form
        className="hRow"
        onSubmit={(e) => {
          e.preventDefault()
          if (!newFolder.trim()) return
          store.put<Folder>({
            kind: 'folder',
            id: newId(),
            name: newFolder.trim(),
          })
          setNewFolder('')
        }}
      >
        <input
          className="hInput"
          placeholder="New folder name"
          value={newFolder}
          onChange={(e) => setNewFolder(e.target.value)}
        />
        <button type="submit" className="hBtn">
          Add folder
        </button>
      </form>

      <h3 className="hH3">Import & export</h3>
      <p className="hMuted">
        Bring in GPX or KML files from a GPS or any map app (most can export
        your waypoints, tracks and shapes in those formats). Each file becomes a
        folder.
      </p>
      <div className="hRow wrap">
        <label className="hBtn hPrimary">
          <Upload size={16} /> Import GPX / KML / backup
          <input
            ref={fileInput}
            type="file"
            accept=".gpx,.kml,.json,application/gpx+xml,application/vnd.google-earth.kml+xml"
            multiple
            hidden
            onChange={(e) => importFiles(e.target.files)}
          />
        </label>
        <button
          type="button"
          className="hBtn"
          disabled={!all.length}
          onClick={() =>
            downloadText(
              `ridgeline-${stamp}.gpx`,
              toGpx(all),
              'application/gpx+xml'
            )
          }
        >
          <Download size={16} /> All as GPX
        </button>
        <button
          type="button"
          className="hBtn"
          disabled={!all.length}
          onClick={() =>
            downloadText(
              `ridgeline-${stamp}.kml`,
              toKml(all),
              'application/vnd.google-earth.kml+xml'
            )
          }
        >
          <Download size={16} /> All as KML
        </button>
        <button
          type="button"
          className="hBtn"
          onClick={() =>
            downloadText(
              `ridgeline-backup-${stamp}.json`,
              JSON.stringify({ version: 1, records }, null, 1),
              'application/json'
            )
          }
        >
          <Download size={16} /> Full backup
        </button>
      </div>
      {message && <p className="hNotice">{message}</p>}
    </Sheet>
  )
}
