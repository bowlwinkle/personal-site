import { useEffect, useRef, useState } from 'react'
import { syncNow } from '../data/drive-sync'
import { store, useHunt } from '../data/store'
import { OfflineRegion } from '../data/types'
import {
  deleteRegion,
  downloadRegion,
  MAX_TILES,
  offlineSources,
  Progress,
  requestPersistence,
  storageEstimate,
  tileUrls,
} from '../offline/tiles'
import {
  ArrowLeft,
  Download,
  LogOut,
  RefreshCw,
  Scan,
  Trash2,
} from 'lucide-react'
import { Credit, Sheet } from './bits'

const mb = (bytes: number) =>
  `${(bytes / 1048576).toFixed(bytes > 1e8 ? 0 : 1)} MB`

export function MorePanel({
  onClose,
  getView,
  onReconnect,
  onSignOut,
  email,
}: {
  onClose: () => void
  getView: () => { bounds: OfflineRegion['bounds']; zoom: number }
  onReconnect: () => void
  onSignOut: () => void
  email?: string
}) {
  const sync = useHunt((s) => s.sync)
  const dirtySince = useHunt((s) => s.dirtySince)
  const regions = useHunt((s) => s.regions)
  const settings = useHunt((s) => s.settings)

  return (
    <Sheet title="More" onClose={onClose}>
      <h3 className="hH3">Sync</h3>
      <p>
        {sync.state === 'syncing' && 'Syncing with Google Drive…'}
        {sync.state === 'idle' &&
          (sync.at
            ? `Synced ${new Date(sync.at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`
            : 'Not synced yet this session.')}
        {sync.state === 'offline' &&
          'Offline. Changes are saved on this device and will sync when you have signal.'}
        {sync.state === 'reconnect' &&
          `${sync.message}. Reconnect Google to sync.`}
        {sync.state === 'error' && `Sync problem: ${sync.message}`}
        {dirtySince && sync.state !== 'syncing' && (
          <span className="hMuted"> · unsynced changes</span>
        )}
      </p>
      <div className="hRow wrap">
        <button
          type="button"
          className="hBtn"
          onClick={() => syncNow()}
          disabled={sync.state === 'syncing'}
        >
          <RefreshCw
            size={16}
            className={sync.state === 'syncing' ? 'hSpin' : ''}
          />{' '}
          Sync now
        </button>
        {(sync.state === 'reconnect' || sync.state === 'error') && (
          <button type="button" className="hBtn hPrimary" onClick={onReconnect}>
            Reconnect Google
          </button>
        )}
      </div>
      <p className="hCredit">
        Your markups and log are saved in a private app folder in your Google
        Drive{email ? ` (${email})` : ''}. Only this app can read it.
      </p>

      <OfflineSection regions={regions} getView={getView} />

      <h3 className="hH3">Settings</h3>
      <div className="hRow">
        <span>Units</span>
        {(['imperial', 'metric'] as const).map((u) => (
          <button
            key={u}
            type="button"
            className={`hChip${settings.units === u ? ' on' : ''}`}
            onClick={() => store.updateSettings({ units: u })}
          >
            {u === 'imperial' ? 'Feet / miles' : 'Meters / km'}
          </button>
        ))}
      </div>
      <div className="hRow wrap">
        <a className="hBtn" href="/me">
          <ArrowLeft size={16} /> Back to site
        </a>
        <button type="button" className="hBtn" onClick={onSignOut}>
          <LogOut size={16} /> Sign out
        </button>
      </div>

      <Credit>
        Map data: USGS The National Map; Bureau of Land Management; USDA Forest
        Service; Oregon Department of Fish and Wildlife; Oregon Department of
        Forestry; Oregon Water Resources Department and participating counties;
        Idaho Department of Fish and Game; BLM Idaho; Idaho Department of Water
        Resources and county assessors; Montana Fish, Wildlife & Parks; Montana
        State Library and Department of Revenue; National Interagency Fire
        Center; terrain from Mapzen / AWS Open Data; OpenTopoMap and ©
        OpenStreetMap contributors; weather by Open-Meteo. Search by
        OpenStreetMap Nominatim. For planning only: not a legal survey; always
        confirm boundaries, access and current regulations.
      </Credit>
    </Sheet>
  )
}

function OfflineSection({
  regions,
  getView,
}: {
  regions: OfflineRegion[]
  getView: () => { bounds: OfflineRegion['bounds']; zoom: number }
}) {
  const sources = offlineSources()
  const [picked, setPicked] = useState<string[]>([
    'usgs-topo',
    'ownership',
    'terrain',
  ])
  const [maxZoom, setMaxZoom] = useState(15)
  const [name, setName] = useState('')
  const [progress, setProgress] = useState<Progress | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [storage, setStorage] = useState<{
    usage: number
    quota: number
  } | null>(null)
  const abort = useRef<AbortController | null>(null)
  const [view, setView] = useState(getView)

  useEffect(() => {
    storageEstimate().then(setStorage)
  }, [regions])

  const chosen = sources.filter((s) => picked.includes(s.id))
  const minZoom = Math.max(6, Math.min(12, Math.floor(view.zoom) - 2))
  const count = tileUrls(view.bounds, minZoom, maxZoom, chosen).length

  const start = async () => {
    setError(null)
    abort.current = new AbortController()
    await requestPersistence()
    try {
      await downloadRegion(
        name.trim() || `Area saved ${new Date().toLocaleDateString()}`,
        view.bounds,
        minZoom,
        maxZoom,
        chosen,
        setProgress,
        abort.current.signal
      )
      setName('')
    } catch (e) {
      if ((e as Error).name !== 'AbortError') setError((e as Error).message)
    }
    setProgress(null)
    abort.current = null
  }

  return (
    <>
      <h3 className="hH3">Offline maps</h3>
      <p className="hMuted">
        Saves the area on screen so it works with no signal. Hunt units,
        closures and Access & Habitat lands are saved automatically once you've
        turned them on. Your markups always work offline.
      </p>

      {regions.length > 0 && (
        <ul className="hList">
          {regions.map((r) => (
            <li key={r.id}>
              <span className="hListText">
                <span>{r.name}</span>
                <small>
                  {r.tileCount.toLocaleString()} tiles · {mb(r.bytes)} · zoom to{' '}
                  {r.maxZoom}
                </small>
              </span>
              <button
                type="button"
                className="hIconBtn"
                aria-label={`Delete ${r.name}`}
                onClick={() =>
                  window.confirm(`Delete offline maps for "${r.name}"?`) &&
                  deleteRegion(r)
                }
              >
                <Trash2 size={18} />
              </button>
            </li>
          ))}
        </ul>
      )}

      {progress ? (
        <div className="hProgress">
          <progress max={progress.total} value={progress.done} />
          <span>
            {progress.done.toLocaleString()} / {progress.total.toLocaleString()}{' '}
            tiles · {mb(progress.bytes)}
            {progress.failed ? ` · ${progress.failed} failed` : ''}
          </span>
          <button
            type="button"
            className="hBtn"
            onClick={() => abort.current?.abort()}
          >
            Cancel
          </button>
        </div>
      ) : (
        <div className="hOffline">
          <input
            className="hInput"
            placeholder="Name, e.g. Ochoco elk camp"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <div className="hRow wrap">
            {sources.map((s) => (
              <label key={s.id} className="hCheck">
                <input
                  type="checkbox"
                  checked={picked.includes(s.id)}
                  onChange={(e) =>
                    setPicked(
                      e.target.checked
                        ? [...picked, s.id]
                        : picked.filter((p) => p !== s.id)
                    )
                  }
                />
                {s.label}
              </label>
            ))}
          </div>
          <label className="hSlider">
            <span>Detail: zoom {maxZoom}</span>
            <input
              type="range"
              min={12}
              max={16}
              value={maxZoom}
              onChange={(e) => setMaxZoom(Number(e.target.value))}
            />
          </label>
          <p className={count > MAX_TILES ? 'hNotice' : 'hMuted'}>
            {count.toLocaleString()} tiles (about {mb(count * 22000)})
            {count > MAX_TILES
              ? `: over the ${MAX_TILES.toLocaleString()} limit, zoom in or lower the detail`
              : ''}
          </p>
          <div className="hRow wrap">
            <button
              type="button"
              className="hBtn"
              onClick={() => setView(getView())}
            >
              <Scan size={16} /> Use current view
            </button>
            <button
              type="button"
              className="hBtn hPrimary"
              disabled={!chosen.length || count === 0 || count > MAX_TILES}
              onClick={start}
            >
              <Download size={16} /> Save this area
            </button>
          </div>
        </div>
      )}
      {error && <p className="hNotice">{error}</p>}
      {storage && (
        <p className="hCredit">
          Using {mb(storage.usage)} of {mb(storage.quota)} available on this
          device.
        </p>
      )}
    </>
  )
}
