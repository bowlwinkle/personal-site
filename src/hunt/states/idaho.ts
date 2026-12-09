import { arcgisPoint, exportTiles } from '../map/sources'
import { AGENCY } from './agencies'
import { HuntState } from './types'

const IDFG = 'https://services.arcgis.com/FjJI5xHF2dUPVrgK/ArcGIS/rest/services'
const LAND =
  'https://gis.blm.gov/idarcgis/rest/services/lands/BLM_ID_Surface_Management_Agency/MapServer/0'
const PARCELS =
  'https://gis.idwr.idaho.gov/hosting/rest/services/Reference/Parcels'

const NAMES: Record<string, string> = {
  STATE: 'State of Idaho (endowment land)',
  STATEFG: 'Idaho Fish and Game',
  STATEPR: 'Idaho Parks & Recreation',
}

export const IDAHO: HuntState = {
  code: 'ID',
  name: 'Idaho',
  bbox: [-117.25, 41.98, -111.03, 49.0],
  agency: 'IDFG',
  regs: 'Idaho Big Game Seasons & Rules',

  units: {
    state: 'ID',
    name: 'GMUs',
    attribution: 'Idaho Department of Fish and Game',
    data:
      `${IDFG}/GameManagementUnits/FeatureServer/0/query?where=1%3D1&outFields=NAME` +
      '&outSR=4326&maxAllowableOffset=0.0003&geometryPrecision=5&f=geojson',
    labelField: 'NAME',
  },

  publicLand: {
    attribution: 'BLM Idaho (surface management agency)',
    layer: LAND,
    agencyField: 'MGMT_AGNCY',
    where: "MGMT_AGNCY IS NOT NULL AND MGMT_AGNCY NOT IN ('PRIVATE', 'None')",
    mode: 'tiled',
    acresField: 'GIS_ACRES',
    categories: {
      BLM: 'blm',
      USFS: 'usfs',
      STATE: 'state',
      STATEPR: 'state',
      STATEFG: 'fishgame',
      NWR: 'fws',
      BIA: 'tribal',
      IR: 'tribal',
      BOR: 'federal',
      COE: 'federal',
      DOE: 'federal',
      MIL: 'federal',
      NPS: 'federal',
      LU_DOI: 'federal',
      LU_USDA: 'federal',
      HSTRCWTR: 'federal',
      OTHER: 'local',
    },
  },

  parcels: {
    state: 'ID',
    attribution: 'Idaho Dept. of Water Resources, county assessors',
    tiles: exportTiles(`${PARCELS}/MapServer`, '0'),
    bounds: [-117.25, 41.98, -111.03, 49.0],
    async lookup(p) {
      // State plane meters (Idaho Transverse Mercator), so area is true
      const [t] = await arcgisPoint(`${PARCELS}/FeatureServer/0`, p, [
        'PIN',
        'COUNTY',
        'Shape__Area',
      ])
      if (!t) return null
      return {
        id: t.PIN,
        acres: t.Shape__Area ? t.Shape__Area / 4046.86 : undefined,
        county: t.COUNTY ?? undefined,
      }
    },
  },

  async lookupLand(p) {
    const [a] = await arcgisPoint(LAND, p, ['MGMT_AGNCY', 'AGNCY_NAME'])
    if (
      !a ||
      !a.MGMT_AGNCY ||
      a.MGMT_AGNCY === 'PRIVATE' ||
      a.MGMT_AGNCY === 'None'
    )
      return null
    const code = a.MGMT_AGNCY
    const owner = NAMES[code] ?? AGENCY[code] ?? code
    const admin =
      a.AGNCY_NAME && a.AGNCY_NAME !== code
        ? (AGENCY[a.AGNCY_NAME] ?? a.AGNCY_NAME)
        : undefined
    return {
      owner,
      detail: admin && admin !== owner ? admin : undefined,
      source: 'BLM Idaho surface management',
    }
  },

  overlays: [],
}
