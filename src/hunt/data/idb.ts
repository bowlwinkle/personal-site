// A tiny promise wrapper over IndexedDB. Three stores:
//   kv      app state (records, settings, offline regions)
//   photos  waypoint photos as Blobs, keyed by photo id
//   layers  downloaded map layers (GeoJSON) for offline use

const DB_NAME = 'hunt-map'
const DB_VERSION = 1
export type StoreName = 'kv' | 'photos' | 'layers'

let dbPromise: Promise<IDBDatabase> | null = null

function open(): Promise<IDBDatabase> {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION)
      req.onupgradeneeded = () => {
        const db = req.result
        for (const name of ['kv', 'photos', 'layers']) {
          if (!db.objectStoreNames.contains(name)) db.createObjectStore(name)
        }
      }
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => reject(req.error)
    })
  }
  return dbPromise
}

function run<T>(
  store: StoreName,
  mode: IDBTransactionMode,
  fn: (s: IDBObjectStore) => IDBRequest
): Promise<T> {
  return open().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const tx = db.transaction(store, mode)
        const req = fn(tx.objectStore(store))
        tx.oncomplete = () => resolve(req.result as T)
        tx.onerror = () => reject(tx.error)
        tx.onabort = () => reject(tx.error)
      })
  )
}

export const idb = {
  get: <T>(store: StoreName, key: string) =>
    run<T | undefined>(store, 'readonly', (s) => s.get(key)),
  set: (store: StoreName, key: string, value: unknown) =>
    run<void>(store, 'readwrite', (s) => s.put(value, key)),
  del: (store: StoreName, key: string) =>
    run<void>(store, 'readwrite', (s) => s.delete(key)),
  keys: (store: StoreName) =>
    run<string[]>(store, 'readonly', (s) => s.getAllKeys()),
}
