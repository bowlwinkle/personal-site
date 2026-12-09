import { LngLat } from '../data/types'
import { Bbox, inBbox } from '../map/sources'
import { IDAHO } from './idaho'
import { MONTANA } from './montana'
import { OREGON } from './oregon'
import { HuntState } from './types'

export type { HuntState } from './types'

/** States Ridgeline has hunting data for, in the order they were added. */
export const STATES: HuntState[] = [OREGON, IDAHO, MONTANA]

/** States whose box contains the point (boxes overlap near borders). */
export const statesAt = (p: LngLat) => STATES.filter((s) => inBbox(p, s.bbox))

/** One box around every state, e.g. for fire perimeters. */
export const ALL_STATES_BBOX: Bbox = STATES.reduce<Bbox>(
  (b, s) => [
    Math.min(b[0], s.bbox[0]),
    Math.min(b[1], s.bbox[1]),
    Math.max(b[2], s.bbox[2]),
    Math.max(b[3], s.bbox[3]),
  ],
  [180, 90, -180, -90]
)

export const stateNames = (sep = ', ') => STATES.map((s) => s.name).join(sep)
