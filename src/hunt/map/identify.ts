import { LngLat } from '../data/types'
import { elevationAt } from '../geo/elevation'
import { statesAt } from '../states'
import { AGENCY } from '../states/agencies'
import { ParcelInfo } from '../states/types'
import { NATIONAL_SMA, OVERLAYS } from './layers'
import { savedOverlayData } from './layer-data'

// "What's here?" for a tapped point. Hunting layers are checked against the
// downloaded copies (works offline); land ownership and parcels ask the
// publishing agency's service, using the state's own layer where it has one.

export type PlaceInfo = {
  point: LngLat
  elevation: number | null
  land: { owner: string; detail?: string; source: string } | null
  landError?: boolean
  areas: { layer: string; name: string }[] // units, closures, A&H, wildlife areas
  taxlot?: (ParcelInfo & { source: string }) | null
}

function inRing([x, y]: LngLat, ring: GeoJSON.Position[]) {
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i]
    const [xj, yj] = ring[j]
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi)
      inside = !inside
  }
  return inside
}

export function pointInGeometry(
  p: LngLat,
  g: GeoJSON.Geometry | null
): boolean {
  if (!g) return false
  const polys =
    g.type === 'Polygon'
      ? [g.coordinates]
      : g.type === 'MultiPolygon'
        ? g.coordinates
        : []
  return polys.some(
    (rings) =>
      inRing(p, rings[0]) && !rings.slice(1).some((hole) => inRing(p, hole))
  )
}

async function localAreas(point: LngLat) {
  const out: PlaceInfo['areas'] = []
  for (const o of OVERLAYS.filter(
    (o) => o.kind === 'geojson' && (o.labelField || o.parts)
  )) {
    const fc = await savedOverlayData(o)
    for (const f of fc.features) {
      if (pointInGeometry(point, f.geometry))
        out.push({ layer: o.label, name: String(f.properties?._label ?? '') })
    }
  }
  return out
}

const NOT_PUBLIC = new Set([
  'PVT',
  'PRIVATE',
  'UND',
  'UNK',
  'null',
  'undefined',
])

async function land(point: LngLat): Promise<PlaceInfo['land']> {
  // The state's own layer first (more exact), then BLM's national one
  for (const s of statesAt(point)) {
    const found = await s.lookupLand?.(point)
    if (found) return found
  }
  const [lng, lat] = point
  const url =
    `${NATIONAL_SMA}/identify?geometry=${lng},${lat}&geometryType=esriGeometryPoint&sr=4326&layers=all:1&tolerance=1` +
    `&mapExtent=${lng - 0.01},${lat - 0.01},${lng + 0.01},${lat + 0.01}&imageDisplay=400,400,96&returnGeometry=false&f=json`
  const res = await fetch(url)
  const data = await res.json()
  const attrs = data.results?.[0]?.attributes
  // Private and unknown come back as codes too; those aren't public land
  if (attrs && !NOT_PUBLIC.has(String(attrs.ADMIN_AGENCY_CODE))) {
    const code = attrs.ADMIN_AGENCY_CODE
    const unit =
      attrs.ADMIN_UNIT_NAME && attrs.ADMIN_UNIT_NAME !== 'Null'
        ? attrs.ADMIN_UNIT_NAME
        : undefined
    return {
      owner: AGENCY[code] ?? code,
      detail: unit,
      source: 'BLM Surface Management Agency',
    }
  }
  return null
}

async function taxlot(point: LngLat): Promise<PlaceInfo['taxlot']> {
  for (const { parcels } of statesAt(point)) {
    const found = await parcels?.lookup(point)
    if (parcels && found) return { ...found, source: parcels.attribution }
  }
  return null
}

export async function identify(
  point: LngLat,
  zoom: number
): Promise<PlaceInfo> {
  const [elevation, areas, landResult, lot] = await Promise.all([
    elevationAt(point),
    localAreas(point),
    land(point).then(
      (v) => ({ v, err: false }),
      () => ({ v: null, err: true })
    ),
    zoom >= 12 ? taxlot(point).catch(() => null) : Promise.resolve(undefined),
  ])
  return {
    point,
    elevation,
    areas,
    land: landResult.v,
    landError: landResult.err,
    taxlot: lot,
  }
}
