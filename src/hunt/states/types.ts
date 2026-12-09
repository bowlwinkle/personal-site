import { LngLat } from '../data/types'
import { Bbox, Overlay, OverlayPart, StateCode } from '../map/sources'

// What each state brings to the map. To add a state, write one of these
// (see .claude/skills/add-hunt-state) and list it in states/index.ts.

/** Color groups for public land. Every state maps its agency values onto these. */
export type LandCategory =
  | 'blm'
  | 'usfs'
  | 'state'
  | 'fishgame'
  | 'fws'
  | 'tribal'
  | 'federal'
  | 'local'

export type PublicLandSource = {
  attribution: string
  layer: string // ArcGIS layer url
  agencyField: string
  where: string // leaves out private/unknown
  categories: Record<string, LandCategory> // agency value -> color group
  /**
   * whole: small enough to download once (like the hunt units).
   * tiled: an overview of the bigger pieces downloads once; full detail loads
   * for the area on screen when you zoom in, and is kept for offline use.
   */
  mode: 'whole' | 'tiled'
  acresField?: string // tiled: for the overview's size cut-off
  note?: string // what the layer leaves out
}

export type LandInfo = { owner: string; detail?: string; source: string }
export type ParcelInfo = {
  id: string
  acres?: number
  county?: string
  trs?: string
}

export type HuntState = {
  code: StateCode
  name: string
  bbox: Bbox
  /** Wildlife agency and its regulations, for credits and reminders. */
  agency: string
  regs: string
  units: OverlayPart & { data: string; labelField: string; name: string }
  publicLand: PublicLandSource
  parcels?: OverlayPart & {
    tiles: string
    /** Parcel number, county, acres. Never owner names. */
    lookup: (p: LngLat) => Promise<ParcelInfo | null>
  }
  /** A better land-owner lookup than the national BLM layer, if the state has one. */
  lookupLand?: (p: LngLat) => Promise<LandInfo | null>
  /** Layers only this state has: closures, access programs, wildlife areas. */
  overlays: Overlay[]
}
