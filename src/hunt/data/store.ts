import { useSyncExternalStore } from 'react'
import { idb } from './idb'
import { HuntRecord, OfflineRegion } from './types'

// Local-first store. Every change lands in IndexedDB right away, so the map
// works with no signal; Drive sync (./drive-sync.ts) merges later.

export type SyncStatus =
  | { state: 'idle'; at?: number }
  | { state: 'syncing' }
  | { state: 'offline' }
  | { state: 'reconnect'; message: string }
  | { state: 'error'; message: string }

export type Settings = {
  basemap: string
  overlays: Record<string, boolean>
  overlayOpacity: Record<string, number>
  terrain3d: boolean
  view?: {
    center: [number, number]
    zoom: number
    bearing: number
    pitch: number
  }
  units: 'imperial' | 'metric'
  // 'modern' restyles overlays, adds contours and soft hill shading
  mapStyle: 'modern' | 'classic'
  // Dark basemap when the device is in dark mode (for Outdoors/Light/Dark)
  matchDevice: boolean
}

/** Whether an overlay is on. Contours default to on in the modern style. */
export function overlayOn(settings: Settings, id: string): boolean {
  const v = settings.overlays[id]
  if (id === 'contours' && v === undefined)
    return settings.mapStyle === 'modern'
  return !!v
}

export const DEFAULT_SETTINGS: Settings = {
  basemap: 'outdoors',
  overlays: { ownership: true, wmu: true },
  overlayOpacity: {},
  terrain3d: false,
  units: 'imperial',
  mapStyle: 'modern',
  matchDevice: true,
}

type State = {
  loaded: boolean
  records: Record<string, HuntRecord>
  settings: Settings
  regions: OfflineRegion[]
  sync: SyncStatus
  dirtySince: number | null // local changes not yet pushed to Drive
}

let state: State = {
  loaded: false,
  records: {},
  settings: DEFAULT_SETTINGS,
  regions: [],
  sync: { state: 'idle' },
  dirtySince: null,
}

const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())

function set(patch: Partial<State>) {
  state = { ...state, ...patch }
  emit()
}

let persistTimer: number | undefined
function persistSoon() {
  window.clearTimeout(persistTimer)
  persistTimer = window.setTimeout(() => {
    idb.set('kv', 'records', state.records)
    idb.set('kv', 'dirtySince', state.dirtySince)
  }, 300)
}

export const newId = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`

export const store = {
  getState: () => state,
  subscribe(listener: () => void) {
    listeners.add(listener)
    return () => listeners.delete(listener)
  },

  async load() {
    if (state.loaded) return
    const [records, settings, regions, dirtySince] = await Promise.all([
      idb.get<Record<string, HuntRecord>>('kv', 'records'),
      idb.get<Settings>('kv', 'settings'),
      idb.get<OfflineRegion[]>('kv', 'regions'),
      idb.get<number | null>('kv', 'dirtySince'),
    ])
    set({
      loaded: true,
      records: records ?? {},
      settings: { ...DEFAULT_SETTINGS, ...settings },
      regions: regions ?? [],
      dirtySince: dirtySince ?? null,
    })
  },

  /** Create or update a record. Pass the full record; timestamps are set here. */
  put<T extends HuntRecord>(
    record: Omit<T, 'createdAt' | 'updatedAt'> & Partial<Pick<T, 'createdAt'>>
  ): T {
    const now = Date.now()
    const prev = state.records[record.id]
    const next = {
      ...record,
      createdAt: prev?.createdAt ?? record.createdAt ?? now,
      updatedAt: now,
    } as T
    set({
      records: { ...state.records, [next.id]: next },
      dirtySince: state.dirtySince ?? now,
    })
    persistSoon()
    return next
  },

  update<T extends HuntRecord>(id: string, patch: Partial<T>) {
    const prev = state.records[id]
    if (!prev) return
    store.put({ ...prev, ...patch } as T)
  },

  remove(id: string) {
    const prev = state.records[id]
    if (!prev) return
    store.put({ ...prev, deleted: true } as HuntRecord)
  },

  /** Replace records after a sync merge. */
  replaceRecords(records: Record<string, HuntRecord>, pushedAt: number | null) {
    // Anything edited while the sync was in flight is still dirty
    const stillDirty =
      state.dirtySince !== null &&
      pushedAt !== null &&
      state.dirtySince > pushedAt
    set({ records, dirtySince: stillDirty ? state.dirtySince : null })
    persistSoon()
  },

  setSync(sync: SyncStatus) {
    set({ sync })
  },

  updateSettings(patch: Partial<Settings>) {
    const settings = { ...state.settings, ...patch }
    set({ settings })
    idb.set('kv', 'settings', settings)
  },

  setRegions(regions: OfflineRegion[]) {
    set({ regions })
    idb.set('kv', 'regions', regions)
  },
}

export function useHunt<T>(selector: (s: State) => T): T {
  return useSyncExternalStore(store.subscribe, () => selector(state))
}

/** Live (not deleted) records of one kind, newest first. */
export function liveRecords<K extends HuntRecord['kind']>(
  records: Record<string, HuntRecord>,
  kind: K
): Extract<HuntRecord, { kind: K }>[] {
  return Object.values(records)
    .filter(
      (r): r is Extract<HuntRecord, { kind: K }> =>
        r.kind === kind && !r.deleted
    )
    .sort((a, b) => b.createdAt - a.createdAt)
}
