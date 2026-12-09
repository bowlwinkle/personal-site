// Everything the hunting map stores. Records are kept in one map keyed by id
// and synced to Google Drive. Deletes are tombstones (deleted: true) so a
// delete on one device wins over a stale copy on another.

export type LngLat = [number, number]

export const COMPASS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'] as const
export type Compass = (typeof COMPASS)[number]

export type BaseRecord = {
  id: string
  createdAt: number
  updatedAt: number
  deleted?: boolean
}

export type Folder = BaseRecord & {
  kind: 'folder'
  name: string
  hidden?: boolean
}

type Markup = BaseRecord & {
  name: string
  notes?: string
  folderId?: string
  color?: string
  hidden?: boolean
}

export type Waypoint = Markup & {
  kind: 'waypoint'
  position: LngLat
  icon: string // key in WAYPOINT_ICONS
  goodWinds?: Compass[] // stands only: winds this spot hunts well on
  photoIds?: string[]
}

export type Line = Markup & { kind: 'line'; coords: LngLat[] }
export type Area = Markup & { kind: 'area'; coords: LngLat[] } // open ring

// [lng, lat, elevation in meters or null, epoch ms]
export type TrackPoint = [number, number, number | null, number]
export type Track = Markup & { kind: 'track'; points: TrackPoint[] }

export type Sighting = { species: string; count: number; note?: string }

export type WeatherSnapshot = {
  tempF?: number
  windMph?: number
  gustMph?: number
  windFrom?: number // degrees
  pressureHpa?: number
  cloudPct?: number
}

export type LogEntry = BaseRecord & {
  kind: 'log'
  date: string // yyyy-mm-dd
  period: 'am' | 'midday' | 'pm' | 'all-day'
  waypointId?: string
  unit?: string // WMU name
  sightings: Sighting[]
  harvest?: { species: string; note?: string }
  weather?: WeatherSnapshot
  notes?: string
}

export type HuntRecord = Folder | Waypoint | Line | Area | Track | LogEntry
export type MarkupRecord = Waypoint | Line | Area | Track

export type OfflineRegion = {
  id: string
  name: string
  bounds: [number, number, number, number] // w, s, e, n
  minZoom: number
  maxZoom: number
  sources: string[]
  tileCount: number
  bytes: number
  createdAt: number
}

// Waypoint symbols. The icon for each key is in ../ui/icons.tsx; keys are
// stored in records, so never rename one.
export const WAYPOINT_ICONS: Record<
  string,
  { label: string; color: string; stand?: boolean }
> = {
  pin: { label: 'Pin', color: '#ea580c' },
  treestand: { label: 'Tree stand', color: '#16a34a', stand: true },
  blind: { label: 'Ground blind', color: '#15803d', stand: true },
  glassing: { label: 'Glassing spot', color: '#0d9488', stand: true },
  camera: { label: 'Trail camera', color: '#475569' },
  bedding: { label: 'Bedding', color: '#a16207' },
  feeding: { label: 'Feeding area', color: '#ca8a04' },
  water: { label: 'Water', color: '#0284c7' },
  wallow: { label: 'Wallow', color: '#7c5a3a' },
  rub: { label: 'Rub', color: '#4d7c0f' },
  scrape: { label: 'Scrape', color: '#c2410c' },
  tracks: { label: 'Tracks / sign', color: '#78716c' },
  sighting: { label: 'Deer', color: '#d97706' },
  elk: { label: 'Elk', color: '#9a3412' },
  bear: { label: 'Bear', color: '#3f3f46' },
  bird: { label: 'Upland / turkey', color: '#be185d' },
  harvest: { label: 'Harvest', color: '#dc2626' },
  blood: { label: 'Blood trail', color: '#b91c1c' },
  parking: { label: 'Parking', color: '#2563eb' },
  camp: { label: 'Camp', color: '#166534' },
  trailhead: { label: 'Trailhead', color: '#7c3aed' },
  gate: { label: 'Gate', color: '#d97706' },
  hazard: { label: 'Hazard', color: '#e11d48' },
  note: { label: 'Note', color: '#64748b' },
}

export const MARKUP_COLORS = [
  '#e8641b',
  '#dc2626',
  '#facc15',
  '#16a34a',
  '#0ea5e9',
  '#7c3aed',
  '#f8fafc',
  '#111827',
]

export const SPECIES = [
  'Mule deer',
  'Blacktail deer',
  'Whitetail deer',
  'Elk',
  'Pronghorn',
  'Bear',
  'Cougar',
  'Turkey',
  'Grouse',
  'Quail',
  'Chukar',
  'Waterfowl',
  'Coyote',
  'Other',
]
