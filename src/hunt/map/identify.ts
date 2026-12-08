import { idb } from '../data/idb'
import { LngLat } from '../data/types'
import { elevationAt } from '../geo/elevation'
import { LOOKUPS, OVERLAYS } from './layers'

// "What's here?" for a tapped point. Hunting layers are checked against the
// downloaded copies (works offline); land ownership and tax lots ask the
// publishing agency's service.

export type PlaceInfo = {
  point: LngLat
  elevation: number | null
  land: { owner: string; detail?: string; source: string } | null
  landError?: boolean
  areas: { layer: string; name: string }[] // units, closures, A&H, wildlife areas
  taxlot?: { id: string; acres?: number; county?: string; trs?: string } | null
}

const AGENCY: Record<string, string> = {
  BLM: 'Bureau of Land Management',
  USFS: 'US Forest Service',
  NPS: 'National Park Service',
  FWS: 'US Fish & Wildlife Service',
  USFW: 'US Fish & Wildlife Service',
  BOR: 'Bureau of Reclamation',
  USBR: 'Bureau of Reclamation',
  BIA: 'Bureau of Indian Affairs (tribal)',
  DOD: 'Department of Defense',
  ST: 'State of Oregon',
  STATE: 'State',
  LG: 'Local government',
  LOC: 'Local government',
  TRIBAL: 'Tribal land',
  USACE: 'US Army Corps of Engineers',
  BPA: 'Bonneville Power Administration',
  DOE: 'Department of Energy',
  FAA: 'Federal Aviation Administration',
  GSA: 'General Services Administration',
  USDA: 'US Dept. of Agriculture',
  ODF: 'Oregon Dept. of Forestry',
  ODFODSL: 'Oregon Dept. of Forestry / Dept. of State Lands',
  ODFW: 'Oregon Dept. of Fish & Wildlife',
  ODOT: 'Oregon Dept. of Transportation',
  ODSL: 'Oregon Dept. of State Lands',
  OPRD: 'Oregon Parks & Recreation',
  OR: 'State of Oregon',
  OSU: 'Oregon State University',
  OUS: 'Oregon University System',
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
    (o) => o.kind === 'geojson' && o.labelField
  )) {
    const cached = await idb.get<{ data: GeoJSON.FeatureCollection }>(
      'layers',
      o.id
    )
    for (const f of cached?.data.features ?? []) {
      if (pointInGeometry(point, f.geometry))
        out.push({
          layer: o.label,
          name: String(f.properties?.[o.labelField!] ?? ''),
        })
    }
  }
  return out
}

async function arcgisPoint(layerUrl: string, [lng, lat]: LngLat) {
  const url =
    `${layerUrl}/query?geometry=${lng},${lat}&geometryType=esriGeometryPoint&inSR=4326` +
    `&spatialRel=esriSpatialRelIntersects&outFields=*&returnGeometry=false&f=json`
  const res = await fetch(url)
  if (!res.ok) throw new Error(String(res.status))
  const data = await res.json()
  if (data.error) throw new Error(data.error.message)
  return (data.features ?? []).map(
    (f: any) => f.attributes as Record<string, any>
  )
}

async function land(point: LngLat): Promise<PlaceInfo['land']> {
  // Oregon's own 1:24k public ownership layer first
  const [or] = await arcgisPoint(LOOKUPS.ownership, point)
  if (or) {
    const owner =
      or.LM1Jurisdiction ||
      or.FeeTitleHolder ||
      AGENCY[or.LandManager] ||
      or.LandManager
    const detail = [or.FeeTitleHolder, AGENCY[or.LandManager] ?? or.LandManager]
      .filter((v) => v && v !== owner)
      .join(' · ')
    return {
      owner,
      detail: detail || undefined,
      source: 'Oregon public ownership (ODF)',
    }
  }
  // Then the national BLM surface management layer
  const [lng, lat] = point
  const url =
    `${LOOKUPS.sma}/identify?geometry=${lng},${lat}&geometryType=esriGeometryPoint&sr=4326&layers=all:1&tolerance=1` +
    `&mapExtent=${lng - 0.01},${lat - 0.01},${lng + 0.01},${lat + 0.01}&imageDisplay=400,400,96&returnGeometry=false&f=json`
  const res = await fetch(url)
  const data = await res.json()
  const attrs = data.results?.[0]?.attributes
  if (attrs) {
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
  const [t] = await arcgisPoint(LOOKUPS.taxlots, point)
  if (!t) return null
  const trs =
    t.township && t.range
      ? `T${t.township}${t.township_char ?? ''} R${t.range}${t.range_char ?? ''} S${t.sctn ?? ''}`
      : undefined
  return {
    id: t.maptaxlot || t.taxlot,
    acres: t.taxlot_acre ?? undefined,
    county: t.county_name ?? undefined,
    trs,
  }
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
