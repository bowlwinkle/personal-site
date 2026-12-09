import type * as maplibregl from 'maplibre-gl'
import { useEffect, useMemo, useRef, useState } from 'react'
import { liveRecords, overlayOn, store, useHunt } from '../data/store'
import { HuntRecord, LngLat, Waypoint, WAYPOINT_ICONS } from '../data/types'
import { useGps } from '../geo/gps'
import { destination } from '../geo/measure'
import { scentCone } from '../conditions/planner'
import {
  BASEMAPS,
  OFM,
  OFM_ATTRIBUTION,
  OFM_GLYPHS,
  OFM_SPRITE,
  LAND_COLORS,
  OVERLAYS,
  PUBLIC_LAND_CREDIT,
  RASTER_BASEMAPS,
  rasterLayerIds,
  TERRAIN_ATTRIBUTION,
  VectorBasemap,
} from './layers'
import { waypointSvg } from '../ui/icons'
import { labelPoints, loadOverlayData } from './layer-data'
import { DETAIL_MIN_ZOOM, LandDetail, loadLandOverview } from './land-data'
import { registerSlopeProtocol, SLOPE_MAX_ZOOM } from './slope'
import {
  ContourModule,
  loadContour,
  loadMapLibre,
  MapLibreModule,
} from './maplibre'
import { TERRARIUM_URL, TERRARIUM_MAX_ZOOM } from '../geo/elevation'

export type Mode =
  | 'browse'
  | 'waypoint'
  | 'line'
  | 'area'
  | 'measure-line'
  | 'measure-area'

export type ScentWind = { windFrom: number; mph: number; gust: number }

/** What a tap landed on: one of your markups, or the go-to line/target. */
export type MapHit = { type: 'record'; id: string } | { type: 'nav' }

type Props = {
  mode: Mode
  draft: LngLat[]
  selectedId: string | null
  navTarget: LngLat | null
  scent: ScentWind | null
  follow: boolean
  onMapClick: (point: LngLat, hit: MapHit | null) => void
  onMoveWaypoint: (id: string, point: LngLat) => void
  onFollowBreak: () => void
  onReady: (map: maplibregl.Map) => void
}

const EMPTY: GeoJSON.FeatureCollection = {
  type: 'FeatureCollection',
  features: [],
}

const setData = (map: maplibregl.Map, source: string, data: GeoJSON.GeoJSON) =>
  (map.getSource(source) as maplibregl.GeoJSONSource | undefined)?.setData(data)
// Wide invisible lines on top make thin lines easy to tap with a finger
const MARKUP_LAYERS = ['mk-hit', 'mk-area-fill']
const NAV_LAYERS = ['nav-hit', 'nav-target']
const noop = () => undefined
const reducedMotion = () =>
  window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false

// Marching-ants steps for the go-to line (MapLibre's animated-line recipe)
const DASH_STEPS: number[][] = [
  [0, 4, 3],
  [0.5, 4, 2.5],
  [1, 4, 2],
  [1.5, 4, 1.5],
  [2, 4, 1],
  [2.5, 4, 0.5],
  [3, 4, 0],
  [0, 0.5, 3, 3.5],
  [0, 1, 3, 3],
  [0, 1.5, 3, 2.5],
  [0, 2, 3, 2],
  [0, 2.5, 3, 1.5],
  [0, 3, 3, 1],
  [0, 3.5, 3, 0.5],
]

type StyleLayer = maplibregl.LayerSpecification & {
  source?: string
  'source-layer'?: string
  layout?: Record<string, unknown>
}

// ---------- Contours (maplibre-contour, generated from terrain tiles) ----------
let demSource: InstanceType<ContourModule['DemSource']> | null = null
function contourDem(ml: MapLibreModule, mlcontour: ContourModule) {
  if (!demSource) {
    demSource = new mlcontour.DemSource({
      url: TERRARIUM_URL,
      encoding: 'terrarium',
      maxzoom: 13,
      worker: true,
    })
    demSource.setupMaplibre(
      ml as unknown as Parameters<typeof demSource.setupMaplibre>[0]
    )
  }
  return demSource
}

/** Contour tile URL: minor and index (labeled) intervals per zoom. */
function contourTiles(units: 'imperial' | 'metric') {
  const imperial = units === 'imperial'
  return demSource!.contourProtocolUrl({
    multiplier: imperial ? 3.28084 : 1,
    thresholds: imperial
      ? {
          10: [400, 2000],
          11: [200, 1000],
          12: [100, 500],
          13: [80, 400],
          14: [40, 200],
          15: [20, 100],
        }
      : {
          10: [100, 500],
          11: [50, 250],
          12: [50, 250],
          13: [20, 100],
          14: [10, 50],
          15: [10, 50],
        },
    elevationKey: 'ele',
    levelKey: 'level',
    contourLayer: 'contours',
  })
}

/** Contour source and layers, inserted just above public land. */
function addContours(
  map: maplibregl.Map,
  ml: MapLibreModule,
  mlcontour: ContourModule
) {
  contourDem(ml, mlcontour)
  const o = OVERLAYS.find((x) => x.kind === 'contours')!
  const src = `ov-${o.id}`
  if (map.getSource(src)) return
  const before = map.getLayer('ov-taxlots') ? 'ov-taxlots' : undefined
  const addLayer = (l: maplibregl.LayerSpecification) => map.addLayer(l, before)
  map.addSource(src, {
    type: 'vector',
    tiles: [contourTiles(store.getState().settings.units)],
    minzoom: 10,
    maxzoom: 15,
    attribution: o.attribution,
  })
  addLayer({
    id: `${src}-line`,
    type: 'line',
    source: src,
    'source-layer': 'contours',
    minzoom: 10,
    layout: { visibility: 'none' },
    paint: {
      'line-color': 'rgba(110, 80, 50, 0.28)',
      'line-width': ['match', ['get', 'level'], 1, 1.1, 0.6],
    },
  })
  addLayer({
    id: `${src}-label`,
    type: 'symbol',
    source: src,
    'source-layer': 'contours',
    minzoom: 11,
    filter: ['>', ['get', 'level'], 0],
    layout: {
      visibility: 'none',
      'symbol-placement': 'line',
      'text-field': [
        'concat',
        ['number-format', ['get', 'ele'], {}],
        store.getState().settings.units === 'imperial' ? "'" : ' m',
      ],
      'text-font': ['Noto Sans Regular'],
      'text-size': 10,
      'text-padding': 8,
    },
    paint: {
      'text-color': '#6b4f35',
      'text-halo-color': 'rgba(255, 255, 255, 0.85)',
      'text-halo-width': 1.4,
    },
  })
}

/** Fill/outline color for a public-land shape, by managing agency. */
function landColor(dark: boolean): maplibregl.ExpressionSpecification {
  const pairs: string[] = []
  for (const c of LAND_COLORS) pairs.push(c.category, dark ? c.dark : c.light)
  return [
    'match',
    ['get', '_cat'],
    ...pairs,
    dark ? '#94a3b8' : '#64748b',
  ] as unknown as maplibregl.ExpressionSpecification
}

/**
 * Public-land shape sources (Modern style): whole small states, the overview
 * of big ones when zoomed out, and their full detail when zoomed in.
 */
const LAND_SOURCES = [
  { id: 'ov-land', minzoom: 0, maxzoom: 24 },
  { id: 'ov-land-overview', minzoom: 0, maxzoom: DETAIL_MIN_ZOOM },
  { id: 'ov-land-detail', minzoom: DETAIL_MIN_ZOOM, maxzoom: 24 },
]
const LAND_LAYERS = LAND_SOURCES.flatMap((l) => [
  `${l.id}-fill`,
  `${l.id}-line`,
])

function useDeviceDark() {
  const query = '(prefers-color-scheme: dark)'
  const [dark, setDark] = useState(
    () => window.matchMedia?.(query).matches ?? false
  )
  useEffect(() => {
    const m = window.matchMedia?.(query)
    if (!m) return
    const onChange = () => setDark(m.matches)
    m.addEventListener('change', onChange)
    return () => m.removeEventListener('change', onChange)
  }, [])
  return dark
}

/** Adds an OpenFreeMap style's layers (hidden) under our overlays. */
async function addVectorBasemap(map: maplibregl.Map, b: VectorBasemap) {
  const res = await fetch(`${OFM}/styles/${b.style}`)
  if (!res.ok) throw new Error(`Basemap style ${res.status}`)
  const style = (await res.json()) as {
    sources: Record<string, maplibregl.SourceSpecification>
    layers: StyleLayer[]
  }
  const sourceIds: Record<string, string> = {
    openmaptiles: 'ofm',
    ne2_shaded: 'ofm-ne2',
  }
  for (const [name, id] of Object.entries(sourceIds)) {
    if (!map.getSource(id) && style.sources[name])
      map.addSource(id, {
        ...style.sources[name],
        attribution: OFM_ATTRIBUTION,
      } as maplibregl.SourceSpecification)
  }
  const ids: string[] = []
  for (const layer of style.layers) {
    if (b.under && (layer.type === 'background' || layer.type === 'raster'))
      continue
    if (b.keep && !b.keep(layer)) continue
    if (layer.source && !sourceIds[layer.source]) continue
    const id = `vb-${b.id}-${layer.id}`
    if (map.getLayer(id)) continue
    map.addLayer(
      {
        ...layer,
        id,
        ...(layer.source ? { source: sourceIds[layer.source] } : {}),
        layout: { ...(layer.layout ?? {}), visibility: 'none' },
      } as maplibregl.LayerSpecification,
      'bm-anchor'
    )
    ids.push(id)
  }
  return ids
}
const DEFAULT_CENTER: LngLat = [-120.6, 44.0] // Oregon

function isHidden(r: HuntRecord, records: Record<string, HuntRecord>) {
  if (r.kind === 'folder' || r.kind === 'log') return true
  if (r.hidden) return true
  const folder = r.folderId ? records[r.folderId] : undefined
  return !!(
    folder &&
    folder.kind === 'folder' &&
    (folder.hidden || folder.deleted)
  )
}

function circle(center: LngLat, meters: number): LngLat[] {
  const ring: LngLat[] = []
  for (let a = 0; a <= 360; a += 12) ring.push(destination(center, meters, a))
  return ring
}

/** Loads MapLibre (from public/vendor, see ./maplibre.ts), then the map. */
export function MapView(props: Props) {
  const [ml, setMl] = useState<MapLibreModule | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let cancelled = false
    loadMapLibre().then(
      (mod) => !cancelled && setMl(mod),
      (e) => {
        console.error('MapLibre failed to load', e)
        if (!cancelled) setFailed(true)
      }
    )
    return () => {
      cancelled = true
    }
  }, [])

  if (failed)
    return (
      <div className="huntMap hMapMessage">
        The map engine didn't load. Check your connection and reload.
      </div>
    )
  if (!ml) return <div className="huntMap hMapMessage">Loading map…</div>
  return <MapCanvas {...props} ml={ml} />
}

function MapCanvas(props: Props & { ml: MapLibreModule }) {
  const { ml } = props
  const container = useRef<HTMLDivElement>(null)
  const mapRef = useRef<maplibregl.Map | null>(null)
  // Set while public-land shapes are on: loads detail for the view
  const loadLandDetail = useRef<(() => void) | null>(null)
  const ready = useRef(false)
  const [contoursReady, setContoursReady] = useState(false)
  const pending = useRef<((map: maplibregl.Map) => void)[]>([])
  const latest = useRef(props)
  latest.current = props

  const records = useHunt((s) => s.records)
  const settings = useHunt((s) => s.settings)
  const { fix } = useGps()
  const deviceDark = useDeviceDark()
  const modern = settings.mapStyle === 'modern'
  // In dark mode, "Match device" swaps the light vector maps for Dark
  const basemapId =
    settings.matchDevice &&
    deviceDark &&
    ['outdoors', 'light'].includes(settings.basemap)
      ? 'dark'
      : settings.basemap
  // Overlays get lighter colors on dark-looking basemaps
  const darkMap = ['dark', 'hybrid', 'usgs-imagery'].includes(basemapId)

  // ---------- Create the map once ----------
  useEffect(() => {
    registerSlopeProtocol(ml)
    const view = store.getState().settings.view
    const map = new ml.Map({
      container: container.current!,
      style: {
        version: 8,
        glyphs: OFM_GLYPHS,
        sprite: OFM_SPRITE,
        sources: {},
        layers: [],
        transition: { duration: 450, delay: 0 },
      },
      center: view?.center ?? DEFAULT_CENTER,
      zoom: view?.zoom ?? 6.5,
      bearing: view?.bearing ?? 0,
      pitch: view?.pitch ?? 0,
      maxPitch: 75,
      attributionControl: false,
    })
    mapRef.current = map
    map.addControl(new ml.AttributionControl({ compact: true }), 'bottom-left')
    map.addControl(
      new ml.ScaleControl({
        unit:
          store.getState().settings.units === 'metric' ? 'metric' : 'imperial',
      }),
      'bottom-left'
    )

    map.on('load', () => {
      // Basemaps: all added, only the chosen one visible (hidden ones load nothing)
      for (const b of RASTER_BASEMAPS) {
        map.addSource(`bm-${b.id}`, {
          type: 'raster',
          tiles: b.tiles,
          tileSize: 256,
          maxzoom: b.maxzoom,
          attribution: b.attribution,
        })
        map.addLayer({
          id: `bm-${b.id}`,
          type: 'raster',
          source: `bm-${b.id}`,
          layout: { visibility: 'none' },
          paint: { 'raster-fade-duration': 250 },
        })
      }
      // Vector basemap layers are inserted below this marker layer
      map.addLayer({
        id: 'bm-anchor',
        type: 'background',
        layout: { visibility: 'none' },
      })

      // A soft sky and haze when the map is tilted
      map.setSky({
        'sky-color': '#8fbfe8',
        'horizon-color': '#e3eef6',
        'fog-color': '#f2f5f7',
        'sky-horizon-blend': 0.6,
        'horizon-fog-blend': 0.7,
        'fog-ground-blend': 0.6,
        'atmosphere-blend': [
          'interpolate',
          ['linear'],
          ['zoom'],
          0,
          1,
          10,
          1,
          12,
          0,
        ],
      })

      // Terrain: separate sources for 3D and hillshade, as MapLibre recommends
      const dem = {
        type: 'raster-dem' as const,
        tiles: [TERRARIUM_URL],
        tileSize: 256,
        maxzoom: TERRARIUM_MAX_ZOOM,
        encoding: 'terrarium' as const,
        attribution: TERRAIN_ATTRIBUTION,
      }
      map.addSource('dem-terrain', dem)
      map.addSource('dem-hillshade', dem)

      // Modern style: soft terrain shading over the vector basemaps
      map.addLayer({
        id: 'modern-hillshade',
        type: 'hillshade',
        source: 'dem-hillshade',
        layout: { visibility: 'none' },
        paint: {
          'hillshade-exaggeration': 0.3,
          'hillshade-shadow-color': '#473b2e',
          'hillshade-highlight-color': '#ffffff',
          'hillshade-accent-color': '#473b2e',
        },
      })

      for (const o of OVERLAYS) {
        const src = `ov-${o.id}`
        const visibility = 'none' as const
        if (o.kind === 'hillshade') {
          map.addLayer({
            id: src,
            type: 'hillshade',
            source: 'dem-hillshade',
            layout: { visibility },
            paint: {
              'hillshade-exaggeration': 0.5,
              'hillshade-shadow-color': '#3a3a3a',
            },
          })
        } else if (o.kind === 'contours') {
          // added once maplibre-contour loads (see addContours)
        } else if (o.kind === 'slope') {
          map.addSource(src, {
            type: 'raster',
            tiles: ['slope://{z}/{x}/{y}'],
            tileSize: 256,
            minzoom: 10,
            maxzoom: SLOPE_MAX_ZOOM,
            attribution: o.attribution,
          })
          map.addLayer({
            id: src,
            type: 'raster',
            source: src,
            minzoom: 10,
            layout: { visibility },
            paint: { 'raster-opacity': o.opacity ?? 0.55 },
          })
        } else if (o.kind === 'raster') {
          // One source per state piece, each asking only for its own tiles
          const pieces = o.parts
            ? o.parts.map((p) => ({
                tiles: [p.tiles!],
                bounds: p.bounds,
                attribution: p.attribution,
              }))
            : [
                {
                  tiles: o.tiles!,
                  bounds: undefined,
                  attribution: o.attribution,
                },
              ]
          rasterLayerIds(o).forEach((id, i) => {
            map.addSource(id, {
              type: 'raster',
              tiles: pieces[i].tiles,
              tileSize: 256,
              minzoom: o.minzoom ?? 0,
              maxzoom: o.maxzoom ?? 22,
              attribution: pieces[i].attribution,
              ...(pieces[i].bounds ? { bounds: pieces[i].bounds } : {}),
            })
            map.addLayer({
              id,
              type: 'raster',
              source: id,
              minzoom: o.minzoom ?? 0,
              layout: { visibility },
              paint: { 'raster-opacity': o.opacity ?? 0.8 },
            })
          })
        } else if (o.kind === 'geojson') {
          map.addSource(src, {
            type: 'geojson',
            data: EMPTY,
            attribution: o.attribution,
          })
          map.addLayer({
            id: `${src}-fill`,
            type: 'fill',
            source: src,
            layout: { visibility },
            paint: {
              'fill-color': o.style!.fill,
              'fill-opacity': o.style!.fillOpacity ?? 0.2,
            },
          })
          map.addLayer({
            id: `${src}-casing`,
            type: 'line',
            source: src,
            layout: { visibility },
            paint: {
              'line-color': '#ffffff',
              'line-opacity': 0,
              'line-width': ['interpolate', ['linear'], ['zoom'], 6, 3, 14, 5],
            },
          })
          map.addLayer({
            id: `${src}-line`,
            type: 'line',
            source: src,
            layout: { visibility },
            paint: {
              'line-color': o.style!.line,
              'line-width': [
                'interpolate',
                ['linear'],
                ['zoom'],
                6,
                1.2,
                12,
                2.5,
              ],
              ...(o.style!.dashed ? { 'line-dasharray': [3, 2] } : {}),
            },
          })
        }
      }

      // Modern public land: see-through fills with crisp agency-colored edges
      for (const l of LAND_SOURCES) {
        map.addSource(l.id, {
          type: 'geojson',
          data: EMPTY,
          attribution: l.id === 'ov-land' ? PUBLIC_LAND_CREDIT : undefined,
        })
        map.addLayer(
          {
            id: `${l.id}-fill`,
            type: 'fill',
            source: l.id,
            minzoom: l.minzoom,
            maxzoom: l.maxzoom,
            layout: { visibility: 'none' },
            paint: { 'fill-color': landColor(false), 'fill-opacity': 0.18 },
          },
          'ov-taxlots'
        )
        map.addLayer(
          {
            id: `${l.id}-line`,
            type: 'line',
            source: l.id,
            minzoom: l.minzoom,
            maxzoom: l.maxzoom,
            layout: { visibility: 'none', 'line-join': 'round' },
            paint: {
              'line-color': landColor(false),
              'line-opacity': 0.9,
              'line-width': [
                'interpolate',
                ['linear'],
                ['zoom'],
                6,
                0.5,
                10,
                1.1,
                14,
                2,
              ],
            },
          },
          'ov-taxlots'
        )
      }

      // Modern hunt-unit labels (drawn by the map: collision-aware, haloed)
      map.addSource('ov-wmu-labels', { type: 'geojson', data: EMPTY })
      map.addLayer({
        id: 'ov-wmu-label',
        type: 'symbol',
        source: 'ov-wmu-labels',
        minzoom: 7,
        maxzoom: 13,
        layout: {
          visibility: 'none',
          'text-field': ['upcase', ['to-string', ['get', 'name']]],
          'text-font': ['Noto Sans Bold'],
          'text-size': ['interpolate', ['linear'], ['zoom'], 7, 10, 12, 14],
          'text-letter-spacing': 0.12,
          'text-max-width': 8,
        },
        paint: {
          'text-color': '#be123c',
          'text-halo-color': 'rgba(255, 255, 255, 0.9)',
          'text-halo-width': 1.6,
        },
      })

      // Scent cones
      map.addSource('scent', { type: 'geojson', data: EMPTY })
      map.addLayer({
        id: 'scent-fill',
        type: 'fill',
        source: 'scent',
        paint: { 'fill-color': '#f59e0b', 'fill-opacity': 0.22 },
      })
      map.addLayer({
        id: 'scent-line',
        type: 'line',
        source: 'scent',
        paint: {
          'line-color': '#b45309',
          'line-width': 1.5,
          'line-dasharray': [2, 2],
        },
      })

      // Your markups
      map.addSource('markups', { type: 'geojson', data: EMPTY })
      map.addLayer({
        id: 'mk-area-fill',
        type: 'fill',
        source: 'markups',
        filter: ['==', ['get', 'kind'], 'area'],
        paint: { 'fill-color': ['get', 'color'], 'fill-opacity': 0.22 },
      })
      map.addLayer({
        id: 'mk-selected',
        type: 'line',
        source: 'markups',
        filter: ['==', ['get', 'id'], ''],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': '#ffffff',
          'line-width': ['interpolate', ['linear'], ['zoom'], 8, 10, 16, 16],
          'line-blur': 3,
          'line-opacity': 0.9,
        },
      })
      map.addLayer({
        id: 'mk-area-line',
        type: 'line',
        source: 'markups',
        filter: ['==', ['get', 'kind'], 'area'],
        paint: { 'line-color': ['get', 'color'], 'line-width': 2.5 },
      })
      map.addLayer({
        id: 'mk-casing',
        type: 'line',
        source: 'markups',
        filter: ['in', ['get', 'kind'], ['literal', ['line', 'track']]],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': '#ffffff',
          'line-opacity': 0.85,
          'line-width': ['interpolate', ['linear'], ['zoom'], 8, 4, 16, 8],
        },
      })
      map.addLayer({
        id: 'mk-line',
        type: 'line',
        source: 'markups',
        filter: ['==', ['get', 'kind'], 'line'],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': ['get', 'color'],
          'line-width': ['interpolate', ['linear'], ['zoom'], 8, 2.5, 16, 5],
        },
      })
      map.addLayer({
        id: 'mk-track',
        type: 'line',
        source: 'markups',
        filter: ['==', ['get', 'kind'], 'track'],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': ['get', 'color'],
          'line-width': ['interpolate', ['linear'], ['zoom'], 8, 2, 16, 4.5],
          'line-dasharray': [1, 0.6],
        },
      })
      map.addLayer({
        id: 'mk-label',
        type: 'symbol',
        source: 'markups',
        minzoom: 12,
        filter: ['==', ['geometry-type'], 'LineString'],
        layout: {
          'symbol-placement': 'line',
          'text-field': ['get', 'name'],
          'text-font': ['Noto Sans Bold'],
          'text-size': 12,
          'text-offset': [0, -1],
        },
        paint: {
          'text-color': '#1f2937',
          'text-halo-color': '#ffffff',
          'text-halo-width': 1.6,
        },
      })
      map.addLayer({
        id: 'mk-hit',
        type: 'line',
        source: 'markups',
        paint: { 'line-width': 26, 'line-opacity': 0.01, 'line-color': '#000' },
      })

      // Drawing in progress
      map.addSource('draft', { type: 'geojson', data: EMPTY })
      map.addLayer({
        id: 'draft-fill',
        type: 'fill',
        source: 'draft',
        filter: ['==', ['geometry-type'], 'Polygon'],
        paint: { 'fill-color': '#e8641b', 'fill-opacity': 0.15 },
      })
      map.addLayer({
        id: 'draft-line',
        type: 'line',
        source: 'draft',
        filter: ['!=', ['geometry-type'], 'Point'],
        paint: {
          'line-color': '#e8641b',
          'line-width': 3,
          'line-dasharray': [2, 1],
        },
      })
      map.addLayer({
        id: 'draft-pts',
        type: 'circle',
        source: 'draft',
        filter: ['==', ['geometry-type'], 'Point'],
        paint: {
          'circle-radius': 5,
          'circle-color': '#fff',
          'circle-stroke-color': '#e8641b',
          'circle-stroke-width': 2.5,
        },
      })

      // Go-to line and GPS accuracy
      map.addSource('nav', { type: 'geojson', data: EMPTY })
      const navLine: maplibregl.FilterSpecification = [
        '==',
        ['geometry-type'],
        'LineString',
      ]
      const navPoint: maplibregl.FilterSpecification = [
        '==',
        ['geometry-type'],
        'Point',
      ]
      map.addLayer({
        id: 'nav-casing',
        type: 'line',
        source: 'nav',
        filter: navLine,
        layout: { 'line-cap': 'round' },
        paint: {
          'line-color': '#ffffff',
          'line-width': 8,
          'line-opacity': 0.9,
        },
      })
      map.addLayer({
        id: 'nav-line',
        type: 'line',
        source: 'nav',
        filter: navLine,
        layout: { 'line-cap': 'butt' },
        paint: {
          'line-color': '#2563eb',
          'line-width': 4,
          'line-dasharray': DASH_STEPS[0],
        },
      })
      map.addLayer({
        id: 'nav-hit',
        type: 'line',
        source: 'nav',
        filter: navLine,
        paint: { 'line-width': 26, 'line-opacity': 0.01, 'line-color': '#000' },
      })
      map.addLayer({
        id: 'nav-pulse',
        type: 'circle',
        source: 'nav',
        filter: navPoint,
        paint: {
          'circle-radius': 12,
          'circle-color': '#2563eb',
          'circle-opacity': 0.25,
          'circle-pitch-alignment': 'map',
        },
      })
      map.addLayer({
        id: 'nav-target',
        type: 'circle',
        source: 'nav',
        filter: navPoint,
        paint: {
          'circle-radius': 8,
          'circle-color': '#2563eb',
          'circle-stroke-color': '#ffffff',
          'circle-stroke-width': 3,
        },
      })
      map.addSource('accuracy', { type: 'geojson', data: EMPTY })
      map.addLayer({
        id: 'accuracy',
        type: 'fill',
        source: 'accuracy',
        paint: { 'fill-color': '#2563eb', 'fill-opacity': 0.12 },
      })

      // Start the credits collapsed (the i button opens them). MapLibre
      // re-opens them as layers add credits, so close them once it settles.
      map.once('idle', () =>
        container.current
          ?.querySelector('.maplibregl-ctrl-attrib')
          ?.classList.remove('maplibregl-compact-show')
      )

      loadContour().then(
        (mlcontour) => {
          addContours(map, ml, mlcontour)
          setContoursReady(true)
        },
        (e) => console.error('Contours failed to load', e)
      )

      ready.current = true
      latest.current.onReady(map)
      pending.current.splice(0).forEach((fn) => fn(map))
    })

    map.on('click', (e) => {
      const point: LngLat = [e.lngLat.lng, e.lngLat.lat]
      if (!ready.current || latest.current.mode !== 'browse')
        return latest.current.onMapClick(point, null)
      const box: [maplibregl.PointLike, maplibregl.PointLike] = [
        [e.point.x - 6, e.point.y - 6],
        [e.point.x + 6, e.point.y + 6],
      ]
      if (map.queryRenderedFeatures(box, { layers: NAV_LAYERS }).length)
        return latest.current.onMapClick(point, { type: 'nav' })
      const id = map.queryRenderedFeatures(box, { layers: MARKUP_LAYERS })[0]
        ?.properties?.id as string | undefined
      latest.current.onMapClick(point, id ? { type: 'record', id } : null)
    })
    // Pointer cursor over anything tappable (desktop)
    for (const layer of [...MARKUP_LAYERS, ...NAV_LAYERS]) {
      map.on('mouseenter', layer, () => {
        if (latest.current.mode === 'browse')
          map.getCanvas().style.cursor = 'pointer'
      })
      map.on('mouseleave', layer, () => {
        if (latest.current.mode === 'browse') map.getCanvas().style.cursor = ''
      })
    }
    map.on('dragstart', () => latest.current.onFollowBreak())

    let viewTimer: number | undefined
    const zoomClasses = () => {
      const z = map.getZoom()
      const el = container.current
      if (!el) return
      el.classList.toggle('showUnitLabels', z >= 7 && z < 13)
      el.classList.toggle('showNames', z >= 13)
    }
    map.on('zoom', zoomClasses)
    zoomClasses()
    map.on('moveend', () => {
      loadLandDetail.current?.()
      window.clearTimeout(viewTimer)
      viewTimer = window.setTimeout(() => {
        const c = map.getCenter()
        store.updateSettings({
          view: {
            center: [c.lng, c.lat],
            zoom: map.getZoom(),
            bearing: map.getBearing(),
            pitch: map.getPitch(),
          },
        })
      }, 600)
    })

    return () => {
      ready.current = false
      map.remove()
      mapRef.current = null
    }
  }, [])

  // Run `fn` now if the map is ready, otherwise once it is
  // (and undo whatever `fn` returns as a cleanup when the effect re-runs)
  const whenReady = (fn: (map: maplibregl.Map) => unknown) => {
    const map = mapRef.current
    if (!map) return noop
    let cleanup: unknown
    const run = (m: maplibregl.Map) => {
      cleanup = fn(m)
    }
    if (ready.current) run(map)
    else pending.current.push(run)
    return () => {
      pending.current = pending.current.filter((f) => f !== run)
      if (typeof cleanup === 'function') cleanup()
    }
  }

  // ---------- Basemap ----------
  const vectorLayers = useRef(new Map<string, Promise<string[]>>())
  useEffect(
    () =>
      whenReady((map) => {
        let cancelled = false
        const timers: number[] = []
        const b = BASEMAPS.find((x) => x.id === basemapId) ?? BASEMAPS[0]

        const apply = (vectorIds: string[]) => {
          if (cancelled) return
          const raster = b.kind === 'raster' ? b.id : b.under
          const fade = reducedMotion() ? 0 : 450
          for (const r of RASTER_BASEMAPS) {
            const id = `bm-${r.id}`
            const shown = map.getLayoutProperty(id, 'visibility') === 'visible'
            if (r.id === raster) {
              if (!shown) {
                // fade in from transparent
                map.setPaintProperty(id, 'raster-opacity-transition', {
                  duration: 0,
                })
                map.setPaintProperty(id, 'raster-opacity', 0)
                map.setLayoutProperty(id, 'visibility', 'visible')
              }
              timers.push(
                window.setTimeout(() => {
                  map.setPaintProperty(id, 'raster-opacity-transition', {
                    duration: fade,
                  })
                  map.setPaintProperty(id, 'raster-opacity', 1)
                }, 30)
              )
            } else if (shown) {
              // fade out, then stop loading its tiles
              map.setPaintProperty(id, 'raster-opacity-transition', {
                duration: fade,
              })
              map.setPaintProperty(id, 'raster-opacity', 0)
              timers.push(
                window.setTimeout(
                  () => map.setLayoutProperty(id, 'visibility', 'none'),
                  fade + 60
                )
              )
            }
          }
          for (const layer of map.getStyle().layers ?? []) {
            if (!layer.id.startsWith('vb-')) continue
            map.setLayoutProperty(
              layer.id,
              'visibility',
              vectorIds.includes(layer.id) ? 'visible' : 'none'
            )
          }
        }

        if (b.kind === 'vector') {
          let loading = vectorLayers.current.get(b.id)
          if (!loading) {
            loading = addVectorBasemap(map, b)
            vectorLayers.current.set(b.id, loading)
            loading.catch(() => vectorLayers.current.delete(b.id))
          }
          loading.then(apply, (e) => {
            console.error('Basemap failed to load', e)
            // Offline or blocked: fall back to the raster underneath, or topo
            if (!cancelled)
              store.updateSettings({ basemap: b.under ?? 'usgs-topo' })
          })
        } else apply([])

        return () => {
          cancelled = true
          timers.forEach((t) => window.clearTimeout(t))
        }
      }),
    [basemapId]
  )

  // ---------- Overlays ----------
  const loadedOverlays = useRef(new Set<string>())
  const unitLabels = useRef<maplibregl.Marker[]>([])

  useEffect(
    () =>
      whenReady((map) => {
        for (const o of OVERLAYS) {
          const on = overlayOn(settings, o.id)
          const vis = on ? 'visible' : 'none'
          const ids =
            o.kind === 'geojson'
              ? [`ov-${o.id}-fill`, `ov-${o.id}-casing`, `ov-${o.id}-line`]
              : o.kind === 'contours'
                ? [`ov-${o.id}-line`, `ov-${o.id}-label`]
                : o.kind === 'raster'
                  ? rasterLayerIds(o)
                  : [`ov-${o.id}`]
          for (const id of ids)
            if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', vis)

          const opacity = settings.overlayOpacity[o.id]
          if (opacity !== undefined) {
            if (o.kind === 'raster')
              for (const id of rasterLayerIds(o))
                map.setPaintProperty(id, 'raster-opacity', opacity)
            if (o.kind === 'slope')
              map.setPaintProperty(`ov-${o.id}`, 'raster-opacity', opacity)
            if (o.kind === 'hillshade')
              map.setPaintProperty(
                `ov-${o.id}`,
                'hillshade-exaggeration',
                opacity
              )
            if (o.kind === 'geojson')
              map.setPaintProperty(
                `ov-${o.id}-fill`,
                'fill-opacity',
                (o.style!.fillOpacity || 0.2) * opacity * 2
              )
          }

          if (on && o.kind === 'geojson' && !loadedOverlays.current.has(o.id)) {
            loadedOverlays.current.add(o.id)
            loadOverlayData(o, (fc) => {
              setData(map, `ov-${o.id}`, fc)
              if (o.id === 'wmu') {
                setData(map, 'ov-wmu-labels', labelPoints(fc, '_label'))
                unitLabels.current.forEach((m) => m.remove())
                unitLabels.current = labelPoints(fc, '_label').features.map(
                  (f) => {
                    const el = document.createElement('div')
                    el.className = 'unitLabel'
                    el.textContent = String(f.properties!.name)
                    return new ml.Marker({ element: el })
                      .setLngLat(
                        (f.geometry as GeoJSON.Point).coordinates as LngLat
                      )
                      .addTo(map)
                  }
                )
                const st = store.getState().settings
                if (!st.overlays.wmu || st.mapStyle === 'modern')
                  unitLabels.current.forEach(
                    (m) => (m.getElement().hidden = true)
                  )
              }
            })
          }
          if (o.id === 'ownership') {
            // Classic: BLM's map tiles. Modern: each state's own shapes.
            map.setLayoutProperty(
              'ov-ownership',
              'visibility',
              on && !modern ? 'visible' : 'none'
            )
            for (const id of LAND_LAYERS)
              map.setLayoutProperty(
                id,
                'visibility',
                on && modern ? 'visible' : 'none'
              )
            if (
              on &&
              modern &&
              !loadedOverlays.current.has('ownership-shapes')
            ) {
              loadedOverlays.current.add('ownership-shapes')
              loadLandOverview(
                (fc) => setData(map, 'ov-land', fc),
                (fc) => setData(map, 'ov-land-overview', fc)
              )
              const detail = new LandDetail((fc) =>
                setData(map, 'ov-land-detail', fc)
              )
              loadLandDetail.current = () => {
                const st = store.getState().settings
                if (!overlayOn(st, 'ownership') || st.mapStyle !== 'modern')
                  return
                const b = map.getBounds()
                detail.update(
                  [b.getWest(), b.getSouth(), b.getEast(), b.getNorth()],
                  map.getZoom()
                )
              }
            }
            if (on && modern) loadLandDetail.current?.()
          }
          if (o.id === 'wmu') {
            // Classic: boxed HTML labels. Modern: map-drawn labels.
            unitLabels.current.forEach(
              (m) => (m.getElement().hidden = !on || modern)
            )
            map.setLayoutProperty(
              'ov-wmu-label',
              'visibility',
              on && modern ? 'visible' : 'none'
            )
          }
        }
      }),
    [settings.overlays, settings.overlayOpacity, modern, contoursReady]
  )

  // ---------- Map style: modern vs classic, light vs dark basemap ----------
  const contourUnits = useRef(settings.units)
  useEffect(
    () =>
      whenReady((map) => {
        type PaintArgs = Parameters<maplibregl.Map['setPaintProperty']>
        const paint = (id: string, prop: PaintArgs[1], value: PaintArgs[2]) => {
          if (map.getLayer(id)) map.setPaintProperty(id, prop, value)
        }

        // Public land: muted tints in modern, dimmed under dark maps
        // (on dark maps: keep the agency hue, drop the brightness)
        paint(
          'ov-ownership',
          'raster-saturation',
          modern ? (darkMap ? 0.35 : -0.35) : 0
        )
        paint(
          'ov-ownership',
          'raster-contrast',
          modern ? (darkMap ? 0.2 : 0.1) : 0
        )
        paint(
          'ov-ownership',
          'raster-brightness-max',
          modern && darkMap ? 0.42 : 1
        )

        // Public land shapes
        const landStrength = settings.overlayOpacity.ownership ?? 0.45
        for (const { id } of LAND_SOURCES) {
          paint(`${id}-fill`, 'fill-color', landColor(darkMap))
          paint(`${id}-line`, 'line-color', landColor(darkMap))
          paint(
            `${id}-fill`,
            'fill-opacity',
            landStrength * (darkMap ? 0.3 : 0.4)
          )
          paint(`${id}-line`, 'line-opacity', Math.min(1, landStrength + 0.45))
        }

        // Boundaries: thinner lines with a soft outline; on dark maps, lighter
        // fills so the map underneath still reads
        for (const o of OVERLAYS) {
          if (o.kind !== 'geojson') continue
          const user = settings.overlayOpacity[o.id]
          const base = o.style!.fillOpacity ?? 0.2
          paint(
            `ov-${o.id}-fill`,
            'fill-opacity',
            (user !== undefined ? base * user * 2 : base) *
              (modern && darkMap ? 0.55 : 1)
          )
          const line = `ov-${o.id}-line`
          paint(
            line,
            'line-color',
            modern && darkMap && o.style!.darkLine
              ? o.style!.darkLine
              : o.style!.line
          )
          paint(
            line,
            'line-width',
            modern
              ? ['interpolate', ['linear'], ['zoom'], 6, 0.9, 10, 1.5, 14, 2.4]
              : ['interpolate', ['linear'], ['zoom'], 6, 1.2, 12, 2.5]
          )
          paint(line, 'line-opacity', modern ? 0.9 : 1)
          paint(`ov-${o.id}-casing`, 'line-opacity', modern ? 0.45 : 0)
          paint(
            `ov-${o.id}-casing`,
            'line-color',
            darkMap ? '#000000' : '#ffffff'
          )
        }
        paint('ov-wmu-label', 'text-color', darkMap ? '#fda4af' : '#be123c')
        paint(
          'ov-wmu-label',
          'text-halo-color',
          darkMap ? 'rgba(0, 0, 0, 0.75)' : 'rgba(255, 255, 255, 0.9)'
        )

        // Contours
        const strength = settings.overlayOpacity.contours ?? 1
        paint('ov-contours-line', 'line-color', [
          'match',
          ['get', 'level'],
          1,
          darkMap
            ? `rgba(255, 255, 255, ${0.34 * strength})`
            : `rgba(110, 80, 50, ${0.5 * strength})`,
          darkMap
            ? `rgba(255, 255, 255, ${0.16 * strength})`
            : `rgba(110, 80, 50, ${0.26 * strength})`,
        ])
        paint(
          'ov-contours-label',
          'text-color',
          darkMap ? '#d1d5db' : '#6b4f35'
        )
        paint(
          'ov-contours-label',
          'text-halo-color',
          darkMap ? 'rgba(0, 0, 0, 0.7)' : 'rgba(255, 255, 255, 0.85)'
        )
        if (contoursReady && contourUnits.current !== settings.units) {
          contourUnits.current = settings.units
          ;(
            map.getSource('ov-contours') as maplibregl.VectorTileSource
          )?.setTiles([contourTiles(settings.units)])
          map.setLayoutProperty('ov-contours-label', 'text-field', [
            'concat',
            ['number-format', ['get', 'ele'], {}],
            settings.units === 'imperial' ? "'" : ' m',
          ])
        }

        // Soft shading under the vector maps (skip if Hillshade is on)
        const vector =
          BASEMAPS.find((b) => b.id === basemapId)?.kind === 'vector' &&
          basemapId !== 'hybrid'
        map.setLayoutProperty(
          'modern-hillshade',
          'visibility',
          modern && vector && !overlayOn(settings, 'hillshade')
            ? 'visible'
            : 'none'
        )
        paint(
          'modern-hillshade',
          'hillshade-exaggeration',
          darkMap ? 0.45 : 0.3
        )
        paint(
          'modern-hillshade',
          'hillshade-shadow-color',
          darkMap ? '#000000' : '#473b2e'
        )
        paint(
          'modern-hillshade',
          'hillshade-highlight-color',
          darkMap ? 'rgba(255, 255, 255, 0.06)' : '#ffffff'
        )

        // Your lines and labels
        paint('mk-casing', 'line-color', darkMap ? '#0b0f0e' : '#ffffff')
        paint('mk-label', 'text-color', darkMap ? '#f3f4f6' : '#1f2937')
        paint(
          'mk-label',
          'text-halo-color',
          darkMap ? 'rgba(0, 0, 0, 0.8)' : '#ffffff'
        )

        map.setSky(
          darkMap
            ? {
                'sky-color': '#0b1220',
                'horizon-color': '#1f2a3a',
                'fog-color': '#0b0f14',
                'sky-horizon-blend': 0.6,
                'horizon-fog-blend': 0.7,
                'fog-ground-blend': 0.6,
                'atmosphere-blend': 0.6,
              }
            : {
                'sky-color': '#8fbfe8',
                'horizon-color': '#e3eef6',
                'fog-color': '#f2f5f7',
                'sky-horizon-blend': 0.6,
                'horizon-fog-blend': 0.7,
                'fog-ground-blend': 0.6,
                'atmosphere-blend': [
                  'interpolate',
                  ['linear'],
                  ['zoom'],
                  0,
                  1,
                  10,
                  1,
                  12,
                  0,
                ],
              }
        )
      }),
    [
      modern,
      darkMap,
      basemapId,
      settings.overlays,
      settings.overlayOpacity,
      settings.units,
      contoursReady,
    ]
  )

  // ---------- 3D terrain ----------
  useEffect(
    () =>
      whenReady((map) => {
        if (settings.terrain3d) {
          map.setTerrain({ source: 'dem-terrain', exaggeration: 1.4 })
          if (map.getPitch() < 30) map.easeTo({ pitch: 60, duration: 800 })
        } else {
          map.setTerrain(null)
          if (map.getPitch() > 0) map.easeTo({ pitch: 0, duration: 600 })
        }
      }),
    [settings.terrain3d]
  )

  // ---------- Markups (lines, areas, tracks) ----------
  const visible = useMemo(
    () =>
      Object.values(records).filter((r) => !r.deleted && !isHidden(r, records)),
    [records]
  )

  useEffect(
    () =>
      whenReady((map) => {
        const features: GeoJSON.Feature[] = []
        for (const r of visible) {
          const props = {
            id: r.id,
            kind: r.kind,
            name: 'name' in r ? r.name : '',
            color:
              ('color' in r && r.color) ||
              (r.kind === 'track' ? '#e8641b' : '#facc15'),
          }
          if (r.kind === 'line' && r.coords.length > 1)
            features.push({
              type: 'Feature',
              properties: props,
              geometry: { type: 'LineString', coordinates: r.coords },
            })
          if (r.kind === 'track' && r.points.length > 1)
            features.push({
              type: 'Feature',
              properties: props,
              geometry: {
                type: 'LineString',
                coordinates: r.points.map((p) => [p[0], p[1]]),
              },
            })
          if (r.kind === 'area' && r.coords.length > 2)
            features.push({
              type: 'Feature',
              properties: props,
              geometry: {
                type: 'Polygon',
                coordinates: [[...r.coords, r.coords[0]]],
              },
            })
        }
        setData(map, 'markups', { type: 'FeatureCollection', features })
      }),
    [visible]
  )

  useEffect(
    () =>
      whenReady((map) =>
        map.setFilter('mk-selected', [
          '==',
          ['get', 'id'],
          props.selectedId ?? '',
        ])
      ),
    [props.selectedId]
  )

  // ---------- Waypoints (HTML markers) ----------
  const markers = useRef(
    new Map<string, { marker: maplibregl.Marker; rec: Waypoint }>()
  )

  useEffect(
    () =>
      whenReady((map) => {
        let dropCount = 0
        const want = new Map(
          visible
            .filter((r): r is Waypoint => r.kind === 'waypoint')
            .map((w) => [w.id, w])
        )
        for (const [id, { marker }] of Array.from(markers.current)) {
          if (!want.has(id)) {
            marker.remove()
            markers.current.delete(id)
          }
        }
        for (const w of Array.from(want.values())) {
          const existing = markers.current.get(w.id)
          const icon = WAYPOINT_ICONS[w.icon] ?? WAYPOINT_ICONS.pin
          if (existing && existing.rec === w) {
            existing.marker.setDraggable(props.selectedId === w.id)
            existing.marker
              .getElement()
              .classList.toggle('selected', props.selectedId === w.id)
            continue
          }
          const el =
            existing?.marker.getElement() ?? document.createElement('div')
          el.classList.add('wpMarker')
          el.classList.toggle('selected', props.selectedId === w.id)
          el.style.setProperty('--wp-color', w.color || icon.color)
          if (!existing) {
            // Drop in, staggered a little when many appear at once
            el.classList.add('drop')
            el.style.setProperty(
              '--wp-delay',
              `${Math.min(dropCount++ * 18, 500)}ms`
            )
            el.addEventListener(
              'animationend',
              () => el.classList.remove('drop'),
              {
                once: true,
              }
            )
          }
          el.innerHTML = `<span class="wpPin"><span class="wpIcon">${waypointSvg(w.icon)}</span></span>`
          const name = Object.assign(document.createElement('span'), {
            className: 'wpName',
            textContent: w.name,
          })
          el.append(name)
          el.title = w.name
          if (existing) {
            existing.marker
              .setLngLat(w.position)
              .setDraggable(props.selectedId === w.id)
            existing.rec = w
          } else {
            el.addEventListener('click', (ev) => {
              ev.stopPropagation()
              latest.current.onMapClick(
                markers.current.get(w.id)!.rec.position,
                { type: 'record', id: w.id }
              )
            })
            const marker = new ml.Marker({
              element: el,
              anchor: 'bottom',
              draggable: props.selectedId === w.id,
            })
              .setLngLat(w.position)
              .addTo(map)
            marker.on('dragend', () => {
              const p = marker.getLngLat()
              latest.current.onMoveWaypoint(w.id, [p.lng, p.lat])
            })
            markers.current.set(w.id, { marker, rec: w })
          }
        }
      }),
    [visible, props.selectedId]
  )

  // ---------- Draft geometry ----------
  useEffect(
    () =>
      whenReady((map) => {
        const { draft, mode } = props
        const features: GeoJSON.Feature[] = draft.map((p) => ({
          type: 'Feature',
          properties: {},
          geometry: { type: 'Point', coordinates: p },
        }))
        const isArea = mode === 'area' || mode === 'measure-area'
        if (draft.length > 1)
          features.push({
            type: 'Feature',
            properties: {},
            geometry: {
              type: 'LineString',
              coordinates: isArea ? [...draft, draft[0]] : draft,
            },
          })
        if (isArea && draft.length > 2)
          features.push({
            type: 'Feature',
            properties: {},
            geometry: { type: 'Polygon', coordinates: [[...draft, draft[0]]] },
          })
        setData(map, 'draft', { type: 'FeatureCollection', features })
        if (mode === 'browse') {
          map.doubleClickZoom.enable()
          map.getCanvas().style.cursor = ''
        } else {
          map.doubleClickZoom.disable()
          map.getCanvas().style.cursor = 'crosshair'
        }
      }),
    [props.draft, props.mode]
  )

  // ---------- Scent cones on stands ----------
  useEffect(
    () =>
      whenReady((map) => {
        const features: GeoJSON.Feature[] = []
        if (props.scent) {
          for (const w of liveRecords(records, 'waypoint')) {
            if (
              isHidden(w, records) ||
              !(WAYPOINT_ICONS[w.icon]?.stand || w.goodWinds?.length)
            )
              continue
            const ring = scentCone(
              w.position,
              props.scent.windFrom,
              props.scent.mph,
              props.scent.gust
            )
            features.push({
              type: 'Feature',
              properties: {},
              geometry: { type: 'Polygon', coordinates: [ring] },
            })
          }
        }
        setData(map, 'scent', { type: 'FeatureCollection', features })
      }),
    [props.scent, records]
  )

  // ---------- You are here ----------
  const meMarker = useRef<maplibregl.Marker | null>(null)
  useEffect(
    () =>
      whenReady((map) => {
        if (!fix) {
          meMarker.current?.remove()
          meMarker.current = null
          setData(map, 'accuracy', EMPTY)
          return
        }
        if (!meMarker.current) {
          const el = document.createElement('div')
          el.className = 'meMarker'
          el.innerHTML =
            '<span class="mePulse"></span><span class="meHeading"></span><span class="meDot"></span>'
          meMarker.current = new ml.Marker({
            element: el,
            rotationAlignment: 'map',
          })
            .setLngLat(fix.point)
            .addTo(map)
        }
        meMarker.current.setLngLat(fix.point)
        const heading = meMarker.current
          .getElement()
          .querySelector<HTMLElement>('.meHeading')!
        heading.hidden = fix.heading === null
        if (fix.heading !== null)
          heading.style.transform = `rotate(${fix.heading}deg)`
        setData(map, 'accuracy', {
          type: 'Feature',
          properties: {},
          geometry: {
            type: 'Polygon',
            coordinates: [circle(fix.point, Math.min(fix.accuracy, 2000))],
          },
        })
        if (props.follow) map.easeTo({ center: fix.point, duration: 500 })
      }),
    [fix, props.follow]
  )

  // ---------- Go-to line ----------
  // The target always shows; the line needs a GPS fix to start from.
  useEffect(
    () =>
      whenReady((map) => {
        const target = props.navTarget
        if (!target) return setData(map, 'nav', EMPTY)
        const features: GeoJSON.Feature[] = [
          {
            type: 'Feature',
            properties: {},
            geometry: { type: 'Point', coordinates: target },
          },
        ]
        if (fix)
          features.push({
            type: 'Feature',
            properties: {},
            geometry: { type: 'LineString', coordinates: [fix.point, target] },
          })
        setData(map, 'nav', { type: 'FeatureCollection', features })
      }),
    [props.navTarget, fix]
  )

  // ---------- Animation: marching go-to line, pulsing target and selection ----------
  // Runs only while there's something to animate, at ~16 fps to spare the
  // battery in the field.
  const selectedIsShape =
    !!props.selectedId && records[props.selectedId]?.kind !== 'waypoint'
  useEffect(
    () =>
      whenReady((map) => {
        const nav = !!props.navTarget
        if ((!nav && !selectedIsShape) || reducedMotion()) {
          map.setPaintProperty('mk-selected', 'line-opacity', 0.9)
          return
        }
        let raf = 0
        let last = 0
        let step = 0
        const tick = (t: number) => {
          raf = requestAnimationFrame(tick)
          if (t - last < 60) return
          last = t
          if (nav) {
            step = (step + 1) % DASH_STEPS.length
            map.setPaintProperty('nav-line', 'line-dasharray', DASH_STEPS[step])
            const p = (t % 1800) / 1800
            map.setPaintProperty('nav-pulse', 'circle-radius', 10 + p * 22)
            map.setPaintProperty('nav-pulse', 'circle-opacity', 0.35 * (1 - p))
          }
          if (selectedIsShape)
            map.setPaintProperty(
              'mk-selected',
              'line-opacity',
              0.55 + 0.4 * Math.sin(t / 260)
            )
        }
        raf = requestAnimationFrame(tick)
        return () => cancelAnimationFrame(raf)
      }),
    [props.navTarget, selectedIsShape]
  )

  return <div ref={container} className="huntMap" />
}
