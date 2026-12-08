import { useEffect, useSyncExternalStore } from 'react'
import { newId, store } from '../data/store'
import { LngLat, Track, TrackPoint } from '../data/types'
import { distance } from './measure'

// Live position, compass heading, and track recording. One watcher for the
// whole app so recording keeps going while you move between panels.
//
// Browsers only deliver GPS while the page is open and on screen, so while
// recording we ask for a screen wake lock to keep it that way.

export type Fix = {
  point: LngLat
  accuracy: number
  altitude: number | null
  speed: number | null
  heading: number | null // compass, degrees
  at: number
}

type GpsState = {
  watching: boolean
  fix: Fix | null
  error: string | null
  recordingId: string | null
}

let state: GpsState = {
  watching: false,
  fix: null,
  error: null,
  recordingId: null,
}
const listeners = new Set<() => void>()
const set = (patch: Partial<GpsState>) => {
  state = { ...state, ...patch }
  listeners.forEach((l) => l())
}

let watchId: number | null = null
let compass: number | null = null
let wakeLock: { release: () => Promise<void> } | null = null
let pending: TrackPoint[] = []
let lastFlush = 0

function onOrientation(
  e: DeviceOrientationEvent & { webkitCompassHeading?: number }
) {
  if (typeof e.webkitCompassHeading === 'number')
    compass = e.webkitCompassHeading
  else if (e.absolute && e.alpha !== null) compass = (360 - e.alpha) % 360
  else return
  if (state.fix) set({ fix: { ...state.fix, heading: compass } })
}

export const gps = {
  subscribe(l: () => void) {
    listeners.add(l)
    return () => listeners.delete(l)
  },
  get: () => state,

  async start() {
    if (watchId !== null) return
    if (!('geolocation' in navigator)) {
      set({ error: 'This device has no GPS access in the browser.' })
      return
    }
    // iOS asks for compass permission separately, and only from a tap
    const DOE = DeviceOrientationEvent as unknown as {
      requestPermission?: () => Promise<string>
    }
    if (typeof DOE?.requestPermission === 'function') {
      try {
        await DOE.requestPermission()
      } catch {
        // Compass is optional
      }
    }
    window.addEventListener(
      'deviceorientationabsolute',
      onOrientation as EventListener
    )
    window.addEventListener('deviceorientation', onOrientation as EventListener)

    set({ watching: true, error: null })
    watchId = navigator.geolocation.watchPosition(
      (pos) => {
        const fix: Fix = {
          point: [pos.coords.longitude, pos.coords.latitude],
          accuracy: pos.coords.accuracy,
          altitude: pos.coords.altitude,
          speed: pos.coords.speed,
          heading: compass ?? pos.coords.heading ?? null,
          at: pos.timestamp,
        }
        set({ fix, error: null })
        if (state.recordingId) addTrackPoint(fix)
      },
      (err) =>
        set({
          error:
            err.code === err.PERMISSION_DENIED
              ? 'Location permission was denied.'
              : err.message,
        }),
      { enableHighAccuracy: true, maximumAge: 2000, timeout: 30000 }
    )
  },

  stop() {
    if (state.recordingId) return // keep GPS on while recording
    if (watchId !== null) navigator.geolocation.clearWatch(watchId)
    watchId = null
    window.removeEventListener(
      'deviceorientationabsolute',
      onOrientation as EventListener
    )
    window.removeEventListener(
      'deviceorientation',
      onOrientation as EventListener
    )
    set({ watching: false })
  },

  async startRecording() {
    await gps.start()
    const id = newId()
    const when = new Date()
    store.put<Track>({
      kind: 'track',
      id,
      name: `Track ${when.toLocaleDateString()} ${when.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`,
      points: [],
      color: '#e8641b',
    })
    pending = []
    set({ recordingId: id })
    try {
      const nav = navigator as Navigator & {
        wakeLock?: {
          request: (t: 'screen') => Promise<{ release: () => Promise<void> }>
        }
      }
      wakeLock = (await nav.wakeLock?.request('screen')) ?? null
    } catch {
      wakeLock = null
    }
    if (state.fix) addTrackPoint(state.fix)
  },

  stopRecording() {
    flush()
    const id = state.recordingId
    set({ recordingId: null })
    wakeLock?.release().catch(() => undefined)
    wakeLock = null
    // Drop empty tracks
    const rec = id
      ? (store.getState().records[id] as Track | undefined)
      : undefined
    if (rec && rec.points.length < 2) store.remove(rec.id)
    return id
  },
}

// Wake locks are released when the tab is hidden; take it again on return
document.addEventListener('visibilitychange', async () => {
  if (
    document.visibilityState === 'visible' &&
    state.recordingId &&
    !wakeLock
  ) {
    try {
      const nav = navigator as Navigator & {
        wakeLock?: {
          request: (t: 'screen') => Promise<{ release: () => Promise<void> }>
        }
      }
      wakeLock = (await nav.wakeLock?.request('screen')) ?? null
    } catch {
      wakeLock = null
    }
  }
})

function addTrackPoint(fix: Fix) {
  if (fix.accuracy > 50) return // too fuzzy to keep
  const rec = store.getState().records[state.recordingId!] as Track | undefined
  const last = pending[pending.length - 1] ?? rec?.points[rec.points.length - 1]
  if (
    last &&
    distance([last[0], last[1]], fix.point) < Math.max(4, fix.accuracy / 3)
  )
    return
  pending.push([fix.point[0], fix.point[1], fix.altitude, fix.at])
  if (pending.length >= 10 || Date.now() - lastFlush > 15000) flush()
}

function flush() {
  if (!state.recordingId || pending.length === 0) return
  const rec = store.getState().records[state.recordingId] as Track | undefined
  if (rec) store.update<Track>(rec.id, { points: [...rec.points, ...pending] })
  pending = []
  lastFlush = Date.now()
}

export function useGps() {
  return useSyncExternalStore(gps.subscribe, gps.get)
}

/** Keep GPS on while a component that needs it is mounted. */
export function useGpsWatch(enabled: boolean) {
  useEffect(() => {
    if (enabled) gps.start()
  }, [enabled])
}
