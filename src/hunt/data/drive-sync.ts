import { idb } from './idb'
import { store } from './store'
import { HuntRecord } from './types'

// Sync to the hidden app-data folder in the owner's Google Drive
// (scope: drive.appdata). Only this app can see those files; they don't show
// up in the Drive UI. One JSON file holds every record; photos are separate
// files named photo-<id>.jpg.
//
// Merge rule: per record, the newer updatedAt wins. Deletes are tombstones,
// so they win too when they're newer.

const DATA_FILE = 'hunt-data.json'
const API = 'https://www.googleapis.com/drive/v3'
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3'

class SyncError extends Error {
  constructor(
    message: string,
    readonly kind: 'auth' | 'offline' | 'other'
  ) {
    super(message)
  }
}

let getToken: () => string | null = () => null
export function setTokenSource(fn: () => string | null) {
  getToken = fn
}

async function drive(url: string, init: RequestInit = {}): Promise<Response> {
  const token = getToken()
  if (!token) throw new SyncError('Not signed in', 'auth')
  let res: Response
  try {
    res = await fetch(url, {
      ...init,
      headers: { ...init.headers, Authorization: `Bearer ${token}` },
    })
  } catch {
    throw new SyncError('No connection', 'offline')
  }
  if (res.status === 401) throw new SyncError('Google sign-in expired', 'auth')
  if (res.status === 403) {
    const text = await res.text()
    if (/insufficient|scope|PERMISSION/i.test(text)) {
      throw new SyncError('Drive access not granted yet', 'auth')
    }
    throw new SyncError(`Drive refused: ${text.slice(0, 120)}`, 'other')
  }
  if (!res.ok) throw new SyncError(`Drive error ${res.status}`, 'other')
  return res
}

async function findFile(name: string): Promise<string | null> {
  const q = encodeURIComponent(`name='${name}'`)
  const res = await drive(
    `${API}/files?spaces=appDataFolder&q=${q}&fields=files(id,name)&pageSize=10`
  )
  const data = await res.json()
  return data.files?.[0]?.id ?? null
}

async function upload(
  name: string,
  body: Blob,
  fileId: string | null
): Promise<string> {
  if (fileId) {
    await drive(`${UPLOAD}/files/${fileId}?uploadType=media`, {
      method: 'PATCH',
      body,
    })
    return fileId
  }
  const form = new FormData()
  form.append(
    'metadata',
    new Blob([JSON.stringify({ name, parents: ['appDataFolder'] })], {
      type: 'application/json',
    })
  )
  form.append('file', body)
  const res = await drive(`${UPLOAD}/files?uploadType=multipart&fields=id`, {
    method: 'POST',
    body: form,
  })
  return (await res.json()).id
}

export function mergeRecords(
  a: Record<string, HuntRecord>,
  b: Record<string, HuntRecord>
) {
  const out: Record<string, HuntRecord> = { ...a }
  for (const [id, rec] of Object.entries(b)) {
    const mine = out[id]
    if (!mine || rec.updatedAt > mine.updatedAt) out[id] = rec
  }
  return out
}

let running: Promise<void> | null = null

// Local development without a Google client ID: no Drive, data stays in this
// browser. Set by ../index.tsx; never true in a production build.
let localOnly = false
export function setLocalOnly(on: boolean) {
  localOnly = on
}

export function syncNow(): Promise<void> {
  if (!running) running = doSync().finally(() => (running = null))
  return running
}

async function doSync() {
  if (localOnly) {
    store.setSync({
      state: 'error',
      message:
        'Local dev mode (no Google client ID): sync is off, data stays in this browser',
    })
    return
  }
  if (!navigator.onLine) {
    store.setSync({ state: 'offline' })
    return
  }
  store.setSync({ state: 'syncing' })
  try {
    const startedAt = Date.now()
    let fileId = (await idb.get<string>('kv', 'driveFileId')) ?? null
    if (!fileId) fileId = await findFile(DATA_FILE)

    let remote: Record<string, HuntRecord> = {}
    if (fileId) {
      try {
        const res = await drive(`${API}/files/${fileId}?alt=media`)
        remote = (await res.json()).records ?? {}
      } catch (e) {
        // File removed elsewhere: start over with a fresh one
        if (e instanceof SyncError && e.kind === 'other') fileId = null
        else throw e
      }
    }

    const local = store.getState().records
    const merged = mergeRecords(local, remote)
    const remoteStale = Object.keys(merged).some(
      (id) => merged[id].updatedAt !== remote[id]?.updatedAt
    )
    if (remoteStale || !fileId) {
      const body = new Blob(
        [JSON.stringify({ version: 1, savedAt: Date.now(), records: merged })],
        {
          type: 'application/json',
        }
      )
      fileId = await upload(DATA_FILE, body, fileId)
    }
    await idb.set('kv', 'driveFileId', fileId)
    store.replaceRecords(
      mergeRecords(store.getState().records, merged),
      startedAt
    )

    await pushPhotos()
    store.setSync({ state: 'idle', at: Date.now() })
  } catch (e) {
    const err =
      e instanceof SyncError
        ? e
        : new SyncError(String((e as Error)?.message ?? e), 'other')
    if (err.kind === 'auth')
      store.setSync({ state: 'reconnect', message: err.message })
    else if (err.kind === 'offline') store.setSync({ state: 'offline' })
    else store.setSync({ state: 'error', message: err.message })
  }
}

// ---------- Photos ----------

async function pushPhotos() {
  const uploaded = new Set(
    (await idb.get<string[]>('kv', 'photosUploaded')) ?? []
  )
  const keys = await idb.keys('photos')
  for (const id of keys) {
    if (uploaded.has(id)) continue
    const blob = await idb.get<Blob>('photos', id)
    if (!blob) continue
    await upload(`photo-${id}.jpg`, blob, null)
    uploaded.add(id)
    await idb.set('kv', 'photosUploaded', Array.from(uploaded))
  }
}

/** A photo from this device, or fetched from Drive if it was taken on another one. */
export async function getPhoto(id: string): Promise<Blob | null> {
  const local = await idb.get<Blob>('photos', id)
  if (local) return local
  try {
    const fileId = await findFile(`photo-${id}.jpg`)
    if (!fileId) return null
    const blob = await (await drive(`${API}/files/${fileId}?alt=media`)).blob()
    await idb.set('photos', id, blob)
    const uploaded = new Set(
      (await idb.get<string[]>('kv', 'photosUploaded')) ?? []
    )
    uploaded.add(id)
    await idb.set('kv', 'photosUploaded', Array.from(uploaded))
    return blob
  } catch {
    return null
  }
}

/** Shrink a camera photo to a sensible size and keep it locally until the next sync. */
export async function savePhoto(file: File, id: string): Promise<void> {
  const bitmap = await createImageBitmap(file)
  const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  const blob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Could not encode photo'))),
      'image/jpeg',
      0.82
    )
  )
  await idb.set('photos', id, blob)
}
