// Shared shapes for map overlays and the ArcGIS services they come from.
// Kept apart from layers.ts so the per-state files can use them too.

import { LngLat } from '../data/types'

export type StateCode = 'OR' | 'ID' | 'MT'

/** [west, south, east, north] in degrees. */
export type Bbox = [number, number, number, number]

export type OverlayKind =
  | 'raster'
  | 'geojson'
  | 'hillshade'
  | 'slope'
  | 'contours'

/** One state's piece of an overlay that spans several states. */
export type OverlayPart = {
  state: StateCode
  attribution: string
  data?: string // GeoJSON url (geojson overlays)
  labelField?: string
  tiles?: string // raster tile template (raster overlays)
  bounds?: Bbox // raster: only ask for tiles inside this box
}

export type Overlay = {
  id: string
  label: string
  group: 'Land' | 'Hunting' | 'Terrain' | 'Access'
  kind: OverlayKind
  description: string
  attribution: string
  state?: StateCode // a layer that only exists for one state
  parts?: OverlayPart[] // a layer pieced together from several states
  tiles?: string[]
  minzoom?: number
  maxzoom?: number
  opacity?: number
  data?: string // GeoJSON url
  refreshHours?: number // how often to re-download a GeoJSON layer
  style?: {
    fill: string
    line: string
    fillOpacity?: number
    dashed?: boolean
    darkLine?: string // modern style on dark basemaps
  }
  labelField?: string
  offline?: boolean
}

/** A GeoJSON layer from an ArcGIS feature service, simplified server-side for display. */
export const featureQuery = (layerUrl: string, extra = '') =>
  `${layerUrl}/query?where=1%3D1&outFields=*&outSR=4326&maxAllowableOffset=0.0003&geometryPrecision=5&f=geojson${extra}`

/** An ArcGIS dynamic map service drawn as 256px web-mercator raster tiles. */
export const exportTiles = (service: string, layers: string) =>
  `${service}/export?bbox={bbox-epsg-3857}&bboxSR=3857&imageSR=3857&size=256,256&format=png32&transparent=true&layers=show:${layers}&f=image`

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- service-defined fields
type Attrs = Record<string, any>

/**
 * Attributes of the features under a point. `outFields` is always an explicit
 * list, so fields we don't show (like parcel owner names) are never fetched.
 */
export async function arcgisPoint(
  layerUrl: string,
  [lng, lat]: LngLat,
  outFields: string[]
): Promise<Attrs[]> {
  const url =
    `${layerUrl}/query?geometry=${lng},${lat}&geometryType=esriGeometryPoint&inSR=4326` +
    `&spatialRel=esriSpatialRelIntersects&outFields=${encodeURIComponent(outFields.join(','))}` +
    `&returnGeometry=false&f=json`
  const res = await fetch(url)
  if (!res.ok) throw new Error(String(res.status))
  const data = (await res.json()) as {
    error?: { message: string }
    features?: { attributes: Attrs }[]
  }
  if (data.error) throw new Error(data.error.message)
  return (data.features ?? []).map((f) => f.attributes)
}

export const inBbox = ([x, y]: LngLat, [w, s, e, n]: Bbox) =>
  x >= w && x <= e && y >= s && y <= n

export const bboxesTouch = (a: Bbox, b: Bbox) =>
  a[0] <= b[2] && a[2] >= b[0] && a[1] <= b[3] && a[3] >= b[1]
