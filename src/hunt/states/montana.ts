import { arcgisPoint, exportTiles } from '../map/sources'
import { HuntState } from './types'

const FWP = 'https://fwp-gis.mt.gov/arcgis/rest/services'
const MSDI =
  'https://gisservice.mt.gov/ArcGIS/rest/services/msdi_cadastral_map_v1/MapServer'

const STATE_OWNERS = [
  'Montana State Trust Lands',
  'Montana Department of Natural Resources and Conservation',
  'State of Montana',
  'Montana Department of Transportation',
  'Montana University System',
  'Montana Department of Corrections',
]
const FEDERAL_OWNERS = [
  'National Park Service',
  'US Bureau of Reclamation',
  'US Army Corps of Engineers',
  'US Department of Agriculture',
  'US Department of Defense',
  'US Government',
]

export const MONTANA: HuntState = {
  code: 'MT',
  name: 'Montana',
  bbox: [-116.06, 44.35, -104.03, 49.0],
  agency: 'FWP',
  regs: 'Montana Deer, Elk & Antelope Regulations',

  units: {
    state: 'MT',
    name: 'deer/elk districts',
    attribution: 'Montana Fish, Wildlife & Parks',
    data:
      `${FWP}/admbnd/huntingDistricts/MapServer/11/query?where=1%3D1&outFields=DISTRICT` +
      '&outSR=4326&maxAllowableOffset=0.0003&geometryPrecision=5&f=geojson',
    labelField: 'DISTRICT',
  },

  publicLand: {
    attribution: 'Montana State Library (public lands)',
    layer: `${MSDI}/2`,
    agencyField: 'OWNER',
    where: "OWNER IS NOT NULL AND OWNER <> 'None'",
    mode: 'tiled',
    acresField: 'Acreage',
    note: 'tribal reservations not included',
    categories: {
      'US Bureau of Land Management': 'blm',
      'US Forest Service': 'usfs',
      'Montana Fish, Wildlife, and Parks': 'fishgame',
      'US Fish and Wildlife Service': 'fws',
      'City Government': 'local',
      'County Government': 'local',
      'Local Government': 'local',
      ...Object.fromEntries(STATE_OWNERS.map((o) => [o, 'state' as const])),
      ...Object.fromEntries(FEDERAL_OWNERS.map((o) => [o, 'federal' as const])),
    },
  },

  parcels: {
    state: 'MT',
    attribution: 'Montana State Library, Dept. of Revenue',
    tiles: exportTiles(MSDI, '1'),
    bounds: [-116.06, 44.35, -104.03, 49.0],
    async lookup(p) {
      const [t] = await arcgisPoint(`${MSDI}/1`, p, [
        'PARCELID',
        'CountyName',
        'GISAcres',
        'Township',
        'Range',
        'Section',
      ])
      if (!t) return null
      return {
        id: t.PARCELID,
        acres: t.GISAcres ?? undefined,
        county: t.CountyName ?? undefined,
        trs:
          t.Township && t.Range
            ? `T${t.Township} R${t.Range}${t.Section ? ` S${t.Section}` : ''}`
            : undefined,
      }
    },
  },

  async lookupLand(p) {
    const [a] = await arcgisPoint(`${MSDI}/2`, p, ['OWNER'])
    if (!a?.OWNER || a.OWNER === 'None') return null
    return { owner: a.OWNER, source: 'Montana public lands (State Library)' }
  },

  overlays: [
    {
      id: 'mt-block-management',
      label: 'Block Management areas',
      group: 'Access',
      kind: 'geojson',
      state: 'MT',
      description:
        'Private land open to public hunting through FWP Block Management. Each area has its own rules: some you sign in at a box, others need the landowner’s permission. Check the area’s map and rules first.',
      attribution: 'Montana Fish, Wildlife & Parks',
      data:
        `${FWP}/wild/hpNewBMA_MIL/MapServer/5/query?where=1%3D1&outFields=BMANUM,BMANAME,PTYPE` +
        '&outSR=4326&maxAllowableOffset=0.0003&geometryPrecision=5&f=geojson',
      refreshHours: 24 * 7,
      style: {
        fill: '#9333ea',
        line: '#6b21a8',
        fillOpacity: 0.22,
        darkLine: '#c084fc',
      },
      labelField: 'BMANAME',
      offline: true,
    },
  ],
}
