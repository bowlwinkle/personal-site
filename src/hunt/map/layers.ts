// Every map layer, where it comes from, and the credit its publisher asks for.
//
// Sources are all public: US government services (public domain), Oregon
// state agency services published for public use, and open-data projects.
// Nothing here comes from a commercial hunting app.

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

const ODFW = 'https://services.arcgis.com/uUvqNMGPm7axC2dD/ArcGIS/rest/services'

/** A GeoJSON layer from an ArcGIS feature service, simplified server-side for display. */
export const featureQuery = (layerUrl: string, extra = '') =>
  `${layerUrl}/query?where=1%3D1&outFields=*&outSR=4326&maxAllowableOffset=0.0003&geometryPrecision=5&f=geojson${extra}`

/** An ArcGIS dynamic map service drawn as 256px web-mercator raster tiles. */
const exportTiles = (service: string, layers: string) =>
  `${service}/export?bbox={bbox-epsg-3857}&bboxSR=3857&imageSR=3857&size=256,256&format=png32&transparent=true&layers=show:${layers}&f=image`

export type OverlayKind = 'raster' | 'geojson' | 'hillshade' | 'slope'

export type Overlay = {
  id: string
  label: string
  group: 'Land' | 'Hunting' | 'Terrain' | 'Access'
  kind: OverlayKind
  description: string
  attribution: string
  tiles?: string[]
  minzoom?: number
  maxzoom?: number
  opacity?: number
  data?: string // GeoJSON url
  refreshHours?: number // how often to re-download a GeoJSON layer
  style?: { fill: string; line: string; fillOpacity?: number; dashed?: boolean }
  labelField?: string
  offline?: boolean
}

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
    label: 'Tax lot lines',
    group: 'Land',
    kind: 'raster',
    description:
      'Parcel boundaries from counties that share them with the Oregon Water Resources Dept. Zoom in close to see them. Tap a lot for its map/tax-lot number.',
    attribution: 'Oregon Water Resources Dept., participating counties',
    tiles: [
      exportTiles(
        'https://gis.wrd.state.or.us/server/rest/services/tax/Tax_Lots_Public_View_WGS84/MapServer',
        '2'
      ),
    ],
    minzoom: 13,
    opacity: 0.9,
  },
  {
    id: 'wmu',
    label: 'Wildlife management units',
    group: 'Hunting',
    kind: 'geojson',
    description:
      'ODFW hunt units, as published in the Oregon Big Game Hunting Regulations.',
    attribution: 'Oregon Department of Fish and Wildlife',
    data: featureQuery(
      `${ODFW}/For_Download_Wildlife_Management_Units_(WMUs)/FeatureServer/19`
    ),
    refreshHours: 24 * 14,
    style: { fill: '#000000', line: '#b91c1c', fillOpacity: 0 },
    labelField: 'UNIT_NAME',
    offline: true,
  },
  {
    id: 'closures',
    label: 'Travel mgmt & closures',
    group: 'Access',
    kind: 'geojson',
    description:
      'ODFW travel management areas, regulated hunt areas and winter range closures. Tap one for its name; check the regs for dates.',
    attribution: 'Oregon Department of Fish and Wildlife',
    data: featureQuery(`${ODFW}/WMU_AandH_TMA_PubLand_view/FeatureServer/2`),
    refreshHours: 24 * 7,
    style: {
      fill: '#dc2626',
      line: '#991b1b',
      fillOpacity: 0.12,
      dashed: true,
    },
    labelField: 'CLOSURE_NAME',
    offline: true,
  },
  {
    id: 'access-habitat',
    label: 'Access & Habitat lands',
    group: 'Access',
    kind: 'geojson',
    description:
      'Private land opened to public hunting through the ODFW Access & Habitat program. Rules vary by property.',
    attribution: 'Oregon Department of Fish and Wildlife',
    data: featureQuery(`${ODFW}/WMU_AandH_TMA_PubLand_view/FeatureServer/1`),
    refreshHours: 24 * 7,
    style: { fill: '#9333ea', line: '#6b21a8', fillOpacity: 0.22 },
    labelField: 'NAME',
    offline: true,
  },
  {
    id: 'wildlife-areas',
    label: 'ODFW wildlife areas',
    group: 'Access',
    kind: 'geojson',
    description:
      'State wildlife areas. Some contain private inholdings that are not part of the area.',
    attribution: 'Oregon Department of Fish and Wildlife',
    data: featureQuery(
      `${ODFW}/For_Download_ODFW_Wildlife_Areas/FeatureServer/18`
    ),
    refreshHours: 24 * 14,
    style: { fill: '#0891b2', line: '#155e75', fillOpacity: 0.25 },
    labelField: 'AreaName',
    offline: true,
  },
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
      '?where=1%3D1&geometry=-124.8,41.9,-116.4,46.3&geometryType=esriGeometryEnvelope&inSR=4326&spatialRel=esriSpatialRelIntersects' +
      '&outFields=poly_IncidentName,poly_GISAcres,poly_DateCurrent&outSR=4326&maxAllowableOffset=0.0005&geometryPrecision=5&f=geojson',
    refreshHours: 1,
    style: { fill: '#f97316', line: '#c2410c', fillOpacity: 0.3 },
    labelField: 'poly_IncidentName',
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

export const SLOPE_LEGEND = [
  { label: '15–25°', color: '#fde047' },
  { label: '25–30°', color: '#fbbf24' },
  { label: '30–35°', color: '#f97316' },
  { label: '35–45°', color: '#dc2626' },
  { label: '45°+', color: '#7e22ce' },
]

export const TERRAIN_ATTRIBUTION = 'Terrain: Mapzen / AWS Open Data (USGS 3DEP)'

// Services for "what's here?" lookups on tap
export const LOOKUPS = {
  ownership: `${ODFW}/WMU_AandH_TMA_PubLand_view/FeatureServer/3`, // Oregon 1:24k public ownership (ODF)
  sma: 'https://gis.blm.gov/arcgis/rest/services/lands/BLM_Natl_SMA_Cached_without_PriUnk/MapServer',
  wmu: `${ODFW}/For_Download_Wildlife_Management_Units_(WMUs)/FeatureServer/19`,
  taxlots:
    'https://gis.wrd.state.or.us/server/rest/services/tax/Tax_Lots_Public_View_WGS84/MapServer/2',
}
