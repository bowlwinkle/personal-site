import type * as maplibregl from 'maplibre-gl'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useGoogleAuth } from '../features/google_auth_context'
import { setTokenSource, syncNow } from './data/drive-sync'
import { newId, store, useHunt } from './data/store'
import {
  Area,
  HuntRecord,
  Line,
  LngLat,
  MarkupRecord,
  Waypoint,
} from './data/types'
import { gps, useGps } from './geo/gps'
import {
  bearing,
  compassName,
  distance,
  fmtArea,
  fmtDistance,
  fmtDuration,
  pathLength,
  ringArea,
} from './geo/measure'
import {
  BookOpen,
  Circle,
  Compass,
  Layers,
  LocateFixed,
  Locate,
  MapPin,
  MapPinPlus,
  Menu,
  Mountain,
  Navigation,
  Pentagon,
  Plus,
  Route,
  Ruler,
  Square,
  SquareDashed,
  Undo2,
  Wind,
} from 'lucide-react'
import { MapHit, MapView, Mode, ScentWind } from './map/map-view'
import { TreeStand } from './ui/icons'
import { NavSheet } from './ui/nav-sheet'
import { registerServiceWorker } from './offline/tiles'
import { ConditionsPanel } from './ui/conditions-panel'
import { LayersPanel } from './ui/layers-panel'
import { LogPanel } from './ui/log-panel'
import { MarkupsPanel } from './ui/markups-panel'
import { MorePanel } from './ui/more-panel'
import { PlaceSheet } from './ui/place-sheet'
import { PlannerPanel } from './ui/planner-panel'
import { RecordSheet } from './ui/record-sheet'
import { SearchBox } from './ui/search-box'
import './hunt.scss'

// Ridgeline: a private hunting map. Full screen, local-first, synced to the
// owner's Google Drive. Loaded only after the owner signs in (see ./index.tsx).

type Panel = 'layers' | 'markups' | 'conditions' | 'planner' | 'log' | 'more'

const DRAW_MODES: Record<Exclude<Mode, 'browse'>, string> = {
  waypoint: 'Tap the map to drop a waypoint',
  line: 'Tap to add points to your route',
  area: 'Tap to outline the area',
  'measure-line': 'Tap to measure distance',
  'measure-area': 'Tap to measure an area',
}

export default function HuntApp() {
  const { authState, login, logout } = useGoogleAuth()
  const loaded = useHunt((s) => s.loaded)
  const records = useHunt((s) => s.records)
  const settings = useHunt((s) => s.settings)
  const sync = useHunt((s) => s.sync)
  const dirtySince = useHunt((s) => s.dirtySince)
  const gpsState = useGps()
  const units = settings.units

  const mapRef = useRef<maplibregl.Map | null>(null)
  const [panel, setPanel] = useState<Panel | null>(null)
  const [mode, setMode] = useState<Mode>('browse')
  const [draft, setDraft] = useState<LngLat[]>([])
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [place, setPlace] = useState<LngLat | null>(null)
  const [navTarget, setNavTarget] = useState<LngLat | null>(null)
  const [follow, setFollow] = useState(false)
  const [scent, setScent] = useState<ScentWind | null>(null)
  const [conditionsPoint, setConditionsPoint] = useState<LngLat | null>(null)
  const [addMenu, setAddMenu] = useState(false)
  const [navOpen, setNavOpen] = useState(false)
  const [now, setNow] = useState(Date.now())

  // ---------- Boot: local data, Drive sync, offline support ----------
  const tokenRef = useRef(authState.token)
  tokenRef.current = authState.token
  useEffect(() => {
    setTokenSource(() => tokenRef.current)
    store.load().then(() => syncNow())
    registerServiceWorker()
    const onOnline = () => syncNow()
    window.addEventListener('online', onOnline)
    const timer = window.setInterval(() => syncNow(), 5 * 60 * 1000)
    return () => {
      window.removeEventListener('online', onOnline)
      window.clearInterval(timer)
    }
  }, [])

  // Retry sync after a fresh sign-in (e.g. Reconnect granted Drive access)
  useEffect(() => {
    if (authState.token && loaded) syncNow()
  }, [authState.token])

  // Push local changes a few seconds after they happen
  useEffect(() => {
    if (!dirtySince) return
    const t = window.setTimeout(() => syncNow(), 4000)
    return () => window.clearTimeout(t)
  }, [dirtySince, records])

  // Tick for the recording timer
  useEffect(() => {
    if (!gpsState.recordingId) return
    const t = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(t)
  }, [gpsState.recordingId])

  const isMarkup = (r: HuntRecord | undefined): r is MarkupRecord =>
    !!r && !r.deleted && r.kind !== 'folder' && r.kind !== 'log'
  const selectedRecord = selectedId ? records[selectedId] : undefined
  const liveSelected = isMarkup(selectedRecord) ? selectedRecord : undefined

  // ---------- Map interactions ----------
  const center = (): LngLat => {
    const c = mapRef.current?.getCenter()
    return c ? [c.lng, c.lat] : [-120.6, 44]
  }

  const flyTo = useCallback((point: LngLat, zoom?: number) => {
    mapRef.current?.flyTo({
      center: point,
      zoom: Math.max(zoom ?? 14, mapRef.current.getZoom()),
      duration: 900,
    })
  }, [])

  const zoomToRecord = (r: MarkupRecord) => {
    const map = mapRef.current
    if (!map) return
    const pts: LngLat[] =
      r.kind === 'waypoint'
        ? [r.position]
        : r.kind === 'track'
          ? r.points.map((p) => [p[0], p[1]])
          : r.coords
    if (pts.length === 1) return flyTo(pts[0], 15)
    const xs = pts.map((p) => p[0])
    const ys = pts.map((p) => p[1])
    map.fitBounds(
      [
        [Math.min(...xs), Math.min(...ys)],
        [Math.max(...xs), Math.max(...ys)],
      ],
      { padding: 80, maxZoom: 16, duration: 900 }
    )
  }

  const openRecord = (r: MarkupRecord) => {
    setSelectedId(r.id)
    setPlace(null)
    zoomToRecord(r)
  }

  const addWaypoint = (point: LngLat) => {
    const count = Object.values(records).filter(
      (r) => r.kind === 'waypoint'
    ).length
    const w = store.put<Waypoint>({
      kind: 'waypoint',
      id: newId(),
      name: `Waypoint ${count + 1}`,
      position: point,
      icon: 'pin',
    })
    setSelectedId(w.id)
    setPlace(null)
    setMode('browse')
  }

  const onMapClick = (point: LngLat, hit: MapHit | null) => {
    setAddMenu(false)
    if (mode === 'waypoint') return addWaypoint(point)
    if (mode !== 'browse') return setDraft((d) => [...d, point])
    setNavOpen(hit?.type === 'nav')
    if (hit?.type === 'record') {
      setSelectedId(hit.id)
      setPlace(null)
    } else if (hit?.type === 'nav') {
      setSelectedId(null)
      setPlace(null)
    } else {
      setSelectedId(null)
      setPlace(point)
    }
  }

  const startMode = (m: Mode) => {
    setMode(m)
    setDraft([])
    setAddMenu(false)
    setPlace(null)
    setSelectedId(null)
  }

  const finishDraw = (saveAs?: 'line' | 'area') => {
    const kind =
      saveAs ?? (mode === 'line' ? 'line' : mode === 'area' ? 'area' : null)
    if (kind === 'line' && draft.length > 1) {
      const n =
        Object.values(records).filter((r) => r.kind === 'line').length + 1
      const rec = store.put<Line>({
        kind: 'line',
        id: newId(),
        name: `Route ${n}`,
        coords: draft,
        color: '#facc15',
      })
      setSelectedId(rec.id)
    } else if (kind === 'area' && draft.length > 2) {
      const n =
        Object.values(records).filter((r) => r.kind === 'area').length + 1
      const rec = store.put<Area>({
        kind: 'area',
        id: newId(),
        name: `Area ${n}`,
        coords: draft,
        color: '#16a34a',
      })
      setSelectedId(rec.id)
    }
    setMode('browse')
    setDraft([])
  }

  const draftMeasure = useMemo(() => {
    const area = mode === 'area' || mode === 'measure-area'
    if (area)
      return draft.length > 2
        ? `${fmtArea(ringArea(draft), units)} · perimeter ${fmtDistance(pathLength([...draft, draft[0]]), units)}`
        : ''
    return draft.length > 1 ? fmtDistance(pathLength(draft), units) : ''
  }, [draft, mode, units])

  // ---------- GPS ----------
  const locate = async () => {
    if (!gpsState.watching) {
      await gps.start()
      setFollow(true)
    } else if (!follow && gpsState.fix) {
      setFollow(true)
      flyTo(gpsState.fix.point, 15)
    } else {
      setFollow(false)
      gps.stop()
    }
  }

  // Fly to the first fix after turning location on
  const firstFix = useRef(false)
  useEffect(() => {
    if (gpsState.fix && follow && !firstFix.current) {
      firstFix.current = true
      flyTo(gpsState.fix.point, 15)
    }
    if (!gpsState.watching) firstFix.current = false
  }, [gpsState.fix, gpsState.watching, follow, flyTo])

  const recording = gpsState.recordingId
    ? records[gpsState.recordingId]
    : undefined
  const recStats =
    recording?.kind === 'track' && recording.points.length
      ? `${fmtDistance(pathLength(recording.points.map((p) => [p[0], p[1]])), units)} · ${fmtDuration(now - recording.createdAt)}`
      : recording
        ? `waiting for GPS… ${fmtDuration(now - recording.createdAt)}`
        : ''

  // ---------- Panels ----------
  const openPanel = (p: Panel) => {
    setNavOpen(false)
    setPanel((cur) => (cur === p ? null : p))
    setSelectedId(null)
    setPlace(null)
    if (p === 'conditions' && !conditionsPoint)
      setConditionsPoint(gpsState.fix?.point ?? center())
  }

  const closeDetail = () => {
    setSelectedId(null)
    setPlace(null)
    setNavOpen(false)
  }

  const startNav = (p: LngLat) => {
    setNavTarget(p)
    if (!gpsState.watching) gps.start()
  }

  const navInfo =
    navTarget && gpsState.fix
      ? `${fmtDistance(distance(gpsState.fix.point, navTarget), units)} · ${compassName(bearing(gpsState.fix.point, navTarget))} ${Math.round(bearing(gpsState.fix.point, navTarget))}°`
      : navTarget
        ? 'Turn on location to navigate'
        : ''

  let sheet: JSX.Element | null = null
  if (liveSelected) {
    sheet = (
      <RecordSheet
        record={liveSelected}
        units={units}
        onClose={closeDetail}
        onZoomTo={zoomToRecord}
        onNavigate={startNav}
      />
    )
  } else if (navOpen && navTarget) {
    sheet = (
      <NavSheet
        target={navTarget}
        units={units}
        onClose={closeDetail}
        onStop={() => {
          setNavTarget(null)
          setNavOpen(false)
        }}
        onZoomTo={(p) => flyTo(p, 15)}
      />
    )
  } else if (place) {
    sheet = (
      <PlaceSheet
        point={place}
        zoom={mapRef.current?.getZoom() ?? 12}
        units={units}
        onClose={closeDetail}
        onAddWaypoint={addWaypoint}
        onNavigate={startNav}
        onConditions={(p) => {
          setConditionsPoint(p)
          setPlace(null)
          setPanel('conditions')
        }}
      />
    )
  } else if (panel === 'layers')
    sheet = <LayersPanel onClose={() => setPanel(null)} />
  else if (panel === 'markups')
    sheet = (
      <MarkupsPanel
        units={units}
        onClose={() => setPanel(null)}
        onOpen={openRecord}
      />
    )
  else if (panel === 'conditions')
    sheet = (
      <ConditionsPanel
        point={conditionsPoint ?? center()}
        onClose={() => setPanel(null)}
        onUseMapCenter={() => setConditionsPoint(center())}
        scent={scent}
        onScent={setScent}
      />
    )
  else if (panel === 'planner')
    sheet = (
      <PlannerPanel onClose={() => setPanel(null)} onOpenStand={openRecord} />
    )
  else if (panel === 'log')
    sheet = (
      <LogPanel
        onClose={() => setPanel(null)}
        here={gpsState.fix?.point ?? center()}
      />
    )
  else if (panel === 'more')
    sheet = (
      <MorePanel
        onClose={() => setPanel(null)}
        email={authState.profile?.email}
        onReconnect={login}
        onSignOut={logout}
        getView={() => {
          const b = mapRef.current!.getBounds()
          return {
            bounds: [b.getWest(), b.getSouth(), b.getEast(), b.getNorth()],
            zoom: mapRef.current!.getZoom(),
          }
        }}
      />
    )

  const syncDot =
    sync.state === 'syncing'
      ? 'busy'
      : sync.state === 'reconnect' || sync.state === 'error'
        ? 'bad'
        : sync.state === 'offline' || dirtySince
          ? 'pending'
          : 'ok'

  return (
    <div className={`huntApp${sheet ? ' hasSheet' : ''}`}>
      <MapView
        mode={mode}
        draft={draft}
        selectedId={liveSelected?.id ?? null}
        navTarget={navTarget}
        scent={scent}
        follow={follow}
        onMapClick={onMapClick}
        onMoveWaypoint={(id, p) => store.update<Waypoint>(id, { position: p })}
        onFollowBreak={() => setFollow(false)}
        onReady={(m) => (mapRef.current = m)}
      />

      <header className="hTop">
        <span className="hBrand" title="Ridgeline">
          <Mountain size={22} strokeWidth={2.2} />
        </span>
        <SearchBox
          onPick={(r) => {
            flyTo(r.point, r.zoom)
            if (r.record) setSelectedId(r.record.id)
            else setPlace(r.point)
          }}
        />
        <button
          type="button"
          className={`hSync ${syncDot}`}
          onClick={() => openPanel('more')}
          title={`Sync: ${sync.state}`}
          aria-label="Sync status"
        >
          <i />
        </button>
      </header>

      {mode !== 'browse' && (
        <div className="hDrawBar" role="status">
          <span>
            {DRAW_MODES[mode]}
            {draftMeasure && <strong> · {draftMeasure}</strong>}
          </span>
          <div className="hRow">
            {mode !== 'waypoint' && draft.length > 0 && (
              <button
                type="button"
                className="hBtn"
                onClick={() => setDraft((d) => d.slice(0, -1))}
              >
                <Undo2 size={16} /> Undo
              </button>
            )}
            {(mode === 'line' || mode === 'area') && (
              <button
                type="button"
                className="hBtn hPrimary"
                disabled={draft.length < (mode === 'area' ? 3 : 2)}
                onClick={() => finishDraw()}
              >
                Save
              </button>
            )}
            {mode === 'measure-line' && draft.length > 1 && (
              <button
                type="button"
                className="hBtn"
                onClick={() => finishDraw('line')}
              >
                Save as route
              </button>
            )}
            {mode === 'measure-area' && draft.length > 2 && (
              <button
                type="button"
                className="hBtn"
                onClick={() => finishDraw('area')}
              >
                Save as area
              </button>
            )}
            <button
              type="button"
              className="hBtn"
              onClick={() => startMode('browse')}
            >
              {mode.startsWith('measure') ? 'Done' : 'Cancel'}
            </button>
          </div>
        </div>
      )}

      {(navTarget || recording) && (
        <div className="hStatusBar">
          {recording && (
            <span className="hRec">
              <i /> Recording · {recStats}
            </span>
          )}
          {navTarget && (
            <span>
              <button
                type="button"
                className="hLinkBtn hNavInfo"
                onClick={() => {
                  setNavOpen(true)
                  setSelectedId(null)
                  setPlace(null)
                }}
              >
                <Navigation size={15} /> {navInfo}
              </button>
              <button
                type="button"
                className="hLinkBtn"
                onClick={() => setNavTarget(null)}
              >
                Stop
              </button>
            </span>
          )}
        </div>
      )}

      <div className="hControls">
        <button
          type="button"
          className={`hFab${panel === 'layers' ? ' on' : ''}`}
          onClick={() => openPanel('layers')}
          title="Map layers"
          aria-label="Map layers"
        >
          <Layers size={20} />
        </button>
        <button
          type="button"
          className={`hFab${follow ? ' on' : gpsState.watching ? ' half' : ''}`}
          onClick={locate}
          title={follow ? 'Stop following' : 'Show my location'}
          aria-label="My location"
        >
          {follow ? <LocateFixed size={20} /> : <Locate size={20} />}
        </button>
        <button
          type="button"
          className="hFab"
          onClick={() => {
            const map = mapRef.current
            if (!map) return
            map.easeTo({
              bearing: 0,
              pitch: settings.terrain3d ? map.getPitch() : 0,
            })
          }}
          title="North up"
          aria-label="North up"
        >
          <Compass size={20} />
        </button>
        <button
          type="button"
          className={`hFab${settings.terrain3d ? ' on' : ''}`}
          onClick={() =>
            store.updateSettings({ terrain3d: !settings.terrain3d })
          }
          title="3D terrain"
          aria-label="3D terrain"
        >
          3D
        </button>
        <button
          type="button"
          className={`hFab rec${gpsState.recordingId ? ' on' : ''}`}
          onClick={() =>
            gpsState.recordingId ? gps.stopRecording() : gps.startRecording()
          }
          title={gpsState.recordingId ? 'Stop recording' : 'Record a track'}
          aria-label={
            gpsState.recordingId ? 'Stop recording' : 'Record a track'
          }
        >
          {gpsState.recordingId ? (
            <Square size={16} fill="currentColor" />
          ) : (
            <Circle size={16} fill="currentColor" />
          )}
        </button>
        <div className="hAddWrap">
          <button
            type="button"
            className={`hFab hAdd${addMenu ? ' on' : ''}`}
            onClick={() => setAddMenu((v) => !v)}
            aria-label="Add"
            title="Add or measure"
          >
            <Plus size={22} strokeWidth={2.4} />
          </button>
          {addMenu && (
            <div className="hAddMenu">
              <button type="button" onClick={() => startMode('waypoint')}>
                <MapPinPlus size={18} /> Waypoint
              </button>
              {gpsState.fix && (
                <button
                  type="button"
                  onClick={() => addWaypoint(gpsState.fix!.point)}
                >
                  <MapPin size={18} /> Waypoint at my location
                </button>
              )}
              <button type="button" onClick={() => startMode('line')}>
                <Route size={18} /> Route / line
              </button>
              <button type="button" onClick={() => startMode('area')}>
                <Pentagon size={18} /> Area
              </button>
              <button type="button" onClick={() => startMode('measure-line')}>
                <Ruler size={18} /> Measure distance
              </button>
              <button type="button" onClick={() => startMode('measure-area')}>
                <SquareDashed size={18} /> Measure area
              </button>
            </div>
          )}
        </div>
      </div>

      {gpsState.error && <div className="hToast">{gpsState.error}</div>}
      {sync.state === 'reconnect' && !sheet && (
        <div className="hToast">
          Drive sync paused: {sync.message}.{' '}
          <button type="button" className="hLinkBtn" onClick={login}>
            Reconnect
          </button>
        </div>
      )}

      {sheet && <div className="hSheetSlot">{sheet}</div>}

      <nav className="hNav" aria-label="Ridgeline">
        {(
          [
            ['markups', MapPin, 'Markups'],
            ['conditions', Wind, 'Wind'],
            ['planner', TreeStand, 'Planner'],
            ['log', BookOpen, 'Log'],
            ['more', Menu, 'More'],
          ] as [Panel, typeof MapPin, string][]
        ).map(([id, Glyph, label]) => (
          <button
            key={id}
            type="button"
            className={
              panel === id && !liveSelected && !place && !navOpen ? 'on' : ''
            }
            onClick={() => openPanel(id)}
          >
            <Glyph size={22} aria-hidden />
            <small>{label}</small>
          </button>
        ))}
      </nav>
    </div>
  )
}
