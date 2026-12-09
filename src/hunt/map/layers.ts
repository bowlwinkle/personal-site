// Every map layer, where it comes from, and the credit its publisher asks for.
//
// Sources are all public: US government services (public domain), state
// agency services published for public use, and open-data projects.
// Nothing here comes from a commercial hunting app.

import { LandCategory } from '../states/types'
import { ALL_STATES_BBOX, STATES, stateNames } from '../states'
import { exportTiles, Overlay, OverlayPart } from './sources'

type BasemapBase = {
  id: string
  label: string
  attribution: string
  offline: boolean // may be saved for offline use under the source's terms
  thumb: string // CSS background for the picker card
}

export type RasterBasemap = BasemapBase & {
  kind: 'raster'
  tiles: string[]
  maxzoom: number
}

/**
 * A vector basemap from OpenFreeMap (free, no key; OpenStreetMap data). The
 * style's layers are added under our overlays. `under` draws a raster basemap
 * beneath it (for the hybrid), and `keep` picks which of the style's layers
 * to use.
 */
export type VectorBasemap = BasemapBase & {
  kind: 'vector'
  style: string
  under?: string
  keep?: (layer: {
    id: string
    type: string
    'source-layer'?: string
  }) => boolean
}

export type Basemap = RasterBasemap | VectorBasemap

const USGS = 'https://basemap.nationalmap.gov/arcgis/rest/services'
const thumb = (url: string) =>
  `url("${url.replace('{z}', '12').replace('{x}', '655').replace('{y}', '1465')}") center / cover`

export const OFM = 'https://tiles.openfreemap.org'
export const OFM_GLYPHS = `${OFM}/fonts/{fontstack}/{range}.pbf`
export const OFM_SPRITE = `${OFM}/sprites/ofm_f384/ofm`
export const OFM_ATTRIBUTION =
  '<a href="https://openfreemap.org" target="_blank" rel="noreferrer">OpenFreeMap</a> © <a href="https://www.openmaptiles.org/" target="_blank" rel="noreferrer">OpenMapTiles</a> Data from <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a>'

const usgs = (service: string) => [
  `${USGS}/${service}/MapServer/tile/{z}/{y}/{x}`,
]

export const BASEMAPS: Basemap[] = [
  {
    id: 'usgs-topo',
    kind: 'raster',
    label: 'USGS Topo',
    tiles: usgs('USGSTopo'),
    maxzoom: 16,
    attribution: 'USGS The National Map',
    offline: true,
    thumb: thumb(usgs('USGSTopo')[0]),
  },
  {
    id: 'outdoors',
    kind: 'vector',
    label: 'Outdoors',
    style: 'liberty',
    attribution: OFM_ATTRIBUTION,
    offline: false,
    thumb:
      'linear-gradient(135deg, #e8efd9 0%, #cfe3b8 45%, #f4e8c9 46%, #f6f3ea 100%)',
  },
  {
    id: 'hybrid',
    kind: 'vector',
    label: 'Hybrid',
    style: 'liberty',
    under: 'usgs-imagery',
    keep: (l) =>
      l.type === 'symbol' ||
      (l.type === 'line' &&
        ['transportation', 'boundary'].includes(l['source-layer'] ?? '')),
    attribution: OFM_ATTRIBUTION,
    offline: false,
    thumb: `linear-gradient(160deg, transparent 52%, rgba(255,214,90,.9) 53%, transparent 56%), ${thumb(usgs('USGSImageryOnly')[0])}`,
  },
  {
    id: 'usgs-imagery',
    kind: 'raster',
    label: 'Satellite',
    tiles: usgs('USGSImageryOnly'),
    maxzoom: 16,
    attribution: 'USGS The National Map: Orthoimagery (USDA NAIP)',
    offline: true,
    thumb: thumb(usgs('USGSImageryOnly')[0]),
  },
  {
    id: 'light',
    kind: 'vector',
    label: 'Light',
    style: 'positron',
    attribution: OFM_ATTRIBUTION,
    offline: false,
    thumb: 'linear-gradient(135deg, #fafaf8 0%, #eceae4 60%, #d8dde3 100%)',
  },
  {
    id: 'dark',
    kind: 'vector',
    label: 'Dark',
    style: 'dark',
    attribution: OFM_ATTRIBUTION,
    offline: false,
    thumb: 'linear-gradient(135deg, #2b2f36 0%, #1b1e23 60%, #11151a 100%)',
  },
  {
    id: 'usgs-shaded',
    kind: 'raster',
    label: 'Relief',
    tiles: usgs('USGSShadedReliefOnly'),
    maxzoom: 16,
    attribution: 'USGS The National Map: 3DEP',
    offline: true,
    thumb: thumb(usgs('USGSShadedReliefOnly')[0]),
  },
  {
    // Viewing only: OpenTopoMap's fair-use terms don't allow bulk download
    id: 'opentopo',
    kind: 'raster',
    label: 'OpenTopoMap',
    tiles: ['a', 'b', 'c'].map(
      (s) => `https://${s}.tile.opentopomap.org/{z}/{x}/{y}.png`
    ),
    maxzoom: 17,
    attribution:
      '© OpenStreetMap contributors, SRTM | © OpenTopoMap (CC-BY-SA)',
    offline: false,
    thumb: thumb('https://a.tile.opentopomap.org/{z}/{x}/{y}.png'),
  },
]

export const RASTER_BASEMAPS = BASEMAPS.filter(
  (b): b is RasterBasemap => b.kind === 'raster'
)

// ---------- Overlays ----------
// Layers that span states (public land, parcels, hunt units) are pieced
// together from each state's file in src/hunt/states; state-only layers
// (closures, access programs) come straight from there.

export type { Overlay, OverlayKind, OverlayPart } from './sources'
export { featureQuery } from './sources'

/** Agency colors for public-land shapes: [light map, dark map]. */
export const LAND_COLORS: {
  category: LandCategory
  label: string
  light: string
  dark: string
}[] = [
  { category: 'blm', label: 'BLM', light: '#c99a06', dark: '#facc15' },
  {
    category: 'usfs',
    label: 'Forest Service',
    light: '#2f9e44',
    dark: '#4ade80',
  },
  { category: 'state', label: 'State', light: '#2563eb', dark: '#60a5fa' },
  {
    category: 'fishgame',
    label: 'State fish & game',
    light: '#0891b2',
    dark: '#22d3ee',
  },
  {
    category: 'fws',
    label: 'Fish & Wildlife (US)',
    light: '#0d9488',
    dark: '#2dd4bf',
  },
  { category: 'tribal', label: 'Tribal', light: '#c2410c', dark: '#fb923c' },
  {
    category: 'federal',
    label: 'Other federal',
    light: '#7c3aed',
    dark: '#a78bfa',
  },
  { category: 'local', label: 'Local gov.', light: '#64748b', dark: '#94a3b8' },
]

const unitParts: OverlayPart[] = STATES.map((s) => s.units)
const parcelParts: OverlayPart[] = STATES.flatMap((s) =>
  s.parcels ? [s.parcels] : []
)
const credits = (parts: OverlayPart[]) =>
  parts.map((p) => `${p.attribution} (${p.state})`).join('; ')

/** Where the Modern style's public-land shapes come from, for the legend. */
export const PUBLIC_LAND_CREDIT = STATES.map(
  (s) =>
    `${s.name}: ${s.publicLand.attribution}${s.publicLand.note ? `, ${s.publicLand.note}` : ''}`
).join('. ')

const [W, S, E, N] = ALL_STATES_BBOX

export const OVERLAYS: Overlay[] = [
  {
    id: 'ownership',
    label: 'Public land',
    group: 'Land',
    kind: 'raster',
    description:
      'Federal and state land, colored by managing agency. Blank means private or unknown. Tap anywhere for the exact owner.',
    attribution: 'Bureau of Land Management, Surface Management Agency',
    tiles: [
      'https://gis.blm.gov/arcgis/rest/services/lands/BLM_Natl_SMA_Cached_without_PriUnk/MapServer/tile/{z}/{y}/{x}',
    ],
    maxzoom: 14,
    opacity: 0.45,
    offline: true,
  },
  {
    id: 'taxlots',
    label: 'Parcel lines',
    group: 'Land',
    kind: 'raster',
    description: `Private and public parcel boundaries from county records (${stateNames()}). Zoom in close to see them. Tap a parcel for its number and acreage.`,
    attribution: credits(parcelParts),
    parts: parcelParts,
    minzoom: 13,
    opacity: 0.9,
  },
  {
    id: 'wmu',
    label: 'Hunt units',
    group: 'Hunting',
    kind: 'geojson',
    description: `Hunt unit boundaries as each state publishes them: ${STATES.map(
      (s) => `${s.name} ${s.units.name}`
    ).join(', ')}.`,
    attribution: credits(unitParts),
    parts: unitParts,
    refreshHours: 24 * 14,
    style: {
      fill: '#000000',
      line: '#b91c1c',
      fillOpacity: 0,
      darkLine: '#fb7185',
    },
    offline: true,
  },
  ...STATES.flatMap((s) => s.overlays),
  {
    id: 'mvum',
    label: 'Forest roads & trails (MVUM)',
    group: 'Access',
    kind: 'raster',
    description:
      'Forest Service Motor Vehicle Use Map: which national forest roads and trails are open to which vehicles.',
    attribution: 'USDA Forest Service',
    tiles: [
      exportTiles(
        'https://apps.fs.usda.gov/arcx/rest/services/EDW/EDW_MVUM_02/MapServer',
        '1,2'
      ),
    ],
    minzoom: 10,
    opacity: 1,
  },
  {
    id: 'fires',
    label: 'Active fire perimeters',
    group: 'Access',
    kind: 'geojson',
    description:
      'Current wildfire perimeters (NIFC). Fire areas often bring closures; check the managing agency.',
    attribution: 'National Interagency Fire Center (WFIGS)',
    data:
      'https://services3.arcgis.com/T4QMspbfLg3qTGWY/arcgis/rest/services/WFIGS_Interagency_Perimeters_Current/FeatureServer/0/query' +
      `?where=1%3D1&geometry=${W},${S},${E},${N}&geometryType=esriGeometryEnvelope&inSR=4326&spatialRel=esriSpatialRelIntersects` +
      '&outFields=poly_IncidentName,poly_GISAcres,poly_DateCurrent&outSR=4326&maxAllowableOffset=0.0005&geometryPrecision=5&f=geojson',
    refreshHours: 1,
    style: {
      fill: '#f97316',
      line: '#c2410c',
      fillOpacity: 0.3,
      darkLine: '#fb923c',
    },
    labelField: 'poly_IncidentName',
  },
  {
    id: 'contours',
    label: 'Contour lines',
    group: 'Terrain',
    kind: 'contours',
    description:
      'Elevation contours drawn on your device from terrain data, labeled in your units. On by default in the Modern style; work offline where terrain is saved.',
    attribution: 'Terrain: Mapzen / AWS Open Data (USGS 3DEP)',
    opacity: 1,
  },
  {
    id: 'hillshade',
    label: 'Hillshade',
    group: 'Terrain',
    kind: 'hillshade',
    description:
      'Shading from terrain data so ridges and draws pop out on any basemap.',
    attribution: 'Terrain: Mapzen / AWS Open Data (USGS 3DEP)',
  },
  {
    id: 'slope',
    label: 'Slope angle',
    group: 'Terrain',
    kind: 'slope',
    description:
      'Steepness: yellow 15–25°, amber 25–30°, orange 30–35°, red 35–45°, purple over 45°.',
    attribution: 'Terrain: Mapzen / AWS Open Data (USGS 3DEP)',
    opacity: 0.55,
  },
]

/** MapLibre layer ids for a raster overlay: one per state piece. */
export const rasterLayerIds = (o: Overlay) =>
  o.parts
    ? o.parts.map((p, i) => (i === 0 ? `ov-${o.id}` : `ov-${o.id}-${p.state}`))
    : [`ov-${o.id}`]

export const SLOPE_LEGEND = [
  { label: '15–25°', color: '#fde047' },
  { label: '25–30°', color: '#fbbf24' },
  { label: '30–35°', color: '#f97316' },
  { label: '35–45°', color: '#dc2626' },
  { label: '45°+', color: '#7e22ce' },
]

export const TERRAIN_ATTRIBUTION = 'Terrain: Mapzen / AWS Open Data (USGS 3DEP)'

// National land-status service for "what's here?" where a state has nothing better
export const NATIONAL_SMA =
  'https://gis.blm.gov/arcgis/rest/services/lands/BLM_Natl_SMA_Cached_without_PriUnk/MapServer'
