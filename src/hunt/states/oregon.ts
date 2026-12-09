import { arcgisPoint, exportTiles, featureQuery } from '../map/sources'
import { AGENCY } from './agencies'
import { HuntState } from './types'

const ODFW = 'https://services.arcgis.com/uUvqNMGPm7axC2dD/ArcGIS/rest/services'
const OWNERSHIP = `${ODFW}/WMU_AandH_TMA_PubLand_view/FeatureServer/3` // ODF 1:24k public ownership
const TAXLOTS =
  'https://gis.wrd.state.or.us/server/rest/services/tax/Tax_Lots_Public_View_WGS84/MapServer'

export const OREGON: HuntState = {
  code: 'OR',
  name: 'Oregon',
  bbox: [-124.8, 41.9, -116.4, 46.35],
  agency: 'ODFW',
  regs: 'Oregon Big Game Hunting Regulations',

  units: {
    state: 'OR',
    name: 'WMUs',
    attribution: 'Oregon Department of Fish and Wildlife',
    data: featureQuery(
      `${ODFW}/For_Download_Wildlife_Management_Units_(WMUs)/FeatureServer/19`
    ),
    labelField: 'UNIT_NAME',
  },

  publicLand: {
    attribution: 'Oregon Dept. of Forestry (public ownership)',
    layer: OWNERSHIP,
    agencyField: 'LandManager',
    where: '1=1',
    mode: 'whole',
    note: 'National Park land not included',
    categories: {
      BLM: 'blm',
      USFS: 'usfs',
      ODF: 'state',
      ODSL: 'state',
      ODFODSL: 'state',
      OR: 'state',
      OPRD: 'state',
      ODOT: 'state',
      OSU: 'state',
      OHSU: 'state',
      ODFW: 'fishgame',
      FWS: 'fws',
      TRIBAL: 'tribal',
      BIA: 'tribal',
      USBR: 'federal',
      DOD: 'federal',
      USACE: 'federal',
      BPA: 'federal',
      DOE: 'federal',
      NPS: 'federal',
      LG: 'local',
    },
  },

  parcels: {
    state: 'OR',
    attribution: 'Oregon Water Resources Dept., participating counties',
    tiles: exportTiles(TAXLOTS, '2'),
    bounds: [-124.8, 41.9, -116.4, 46.35],
    async lookup(p) {
      const [t] = await arcgisPoint(`${TAXLOTS}/2`, p, [
        'maptaxlot',
        'taxlot',
        'taxlot_acre',
        'county_name',
        'township',
        'township_char',
        'range',
        'range_char',
        'sctn',
      ])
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
    },
  },

  async lookupLand(p) {
    const [or] = await arcgisPoint(OWNERSHIP, p, [
      'LM1Jurisdiction',
      'FeeTitleHolder',
      'LandManager',
    ])
    if (!or) return null
    const owner =
      or.LM1Jurisdiction ||
      or.FeeTitleHolder ||
      AGENCY[or.LandManager] ||
      or.LandManager
    const detail = [or.FeeTitleHolder, AGENCY[or.LandManager] ?? or.LandManager]
      .filter((v, i, all) => v && v !== owner && all.indexOf(v) === i)
      .join(' · ')
    return {
      owner,
      detail: detail || undefined,
      source: 'Oregon public ownership (ODF)',
    }
  },

  overlays: [
    {
      id: 'closures',
      label: 'Travel mgmt & closures',
      group: 'Access',
      kind: 'geojson',
      state: 'OR',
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
        darkLine: '#f87171',
      },
      labelField: 'CLOSURE_NAME',
      offline: true,
    },
    {
      id: 'access-habitat',
      label: 'Access & Habitat lands',
      group: 'Access',
      kind: 'geojson',
      state: 'OR',
      description:
        'Private land opened to public hunting through the ODFW Access & Habitat program. Rules vary by property.',
      attribution: 'Oregon Department of Fish and Wildlife',
      data: featureQuery(`${ODFW}/WMU_AandH_TMA_PubLand_view/FeatureServer/1`),
      refreshHours: 24 * 7,
      style: {
        fill: '#9333ea',
        line: '#6b21a8',
        fillOpacity: 0.22,
        darkLine: '#c084fc',
      },
      labelField: 'NAME',
      offline: true,
    },
    {
      id: 'wildlife-areas',
      label: 'ODFW wildlife areas',
      group: 'Access',
      kind: 'geojson',
      state: 'OR',
      description:
        'State wildlife areas. Some contain private inholdings that are not part of the area.',
      attribution: 'Oregon Department of Fish and Wildlife',
      data: featureQuery(
        `${ODFW}/For_Download_ODFW_Wildlife_Areas/FeatureServer/18`
      ),
      refreshHours: 24 * 14,
      style: {
        fill: '#0891b2',
        line: '#155e75',
        fillOpacity: 0.25,
        darkLine: '#22d3ee',
      },
      labelField: 'AreaName',
      offline: true,
    },
  ],
}
