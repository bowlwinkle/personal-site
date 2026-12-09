import {
  Bed,
  Binoculars,
  Bird,
  Camera,
  Droplet,
  Droplets,
  Fence,
  Footprints,
  Pentagon,
  Route,
  Leaf,
  MapPin,
  PawPrint,
  Signpost,
  SquareParking,
  StickyNote,
  Target,
  Tent,
  TentTree,
  TreePine,
  TriangleAlert,
  Waves,
  Wheat,
} from 'lucide-react'
import { ComponentType, forwardRef, ReactNode, SVGProps } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { WAYPOINT_ICONS } from '../data/types'

// Ridgeline's icons: the Lucide set (ISC license) for the UI, plus a few
// hunting symbols Lucide doesn't have, drawn here in the same style (24px
// grid, 2px round strokes).

export type IconProps = {
  size?: number | string
  strokeWidth?: number | string
  className?: string
}
export type IconType = ComponentType<IconProps>

function drawn(name: string, children: ReactNode): IconType {
  const Icon = forwardRef<SVGSVGElement, IconProps & SVGProps<SVGSVGElement>>(
    ({ size = 24, strokeWidth = 2, className, ...rest }, ref) => (
      <svg
        ref={ref}
        xmlns="http://www.w3.org/2000/svg"
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
        className={`lucide ${className ?? ''}`}
        aria-hidden
        {...rest}
      >
        {children}
      </svg>
    )
  )
  Icon.displayName = name
  return Icon
}

/** A ladder stand against a tree. */
export const TreeStand = drawn(
  'TreeStand',
  <>
    <path d="M19 2v20" />
    <path d="M9 9h10" />
    <path d="M11.5 9V5h4" />
    <path d="M6 22 9 9" />
    <path d="M10 22l3-13" />
    <path d="M7 17.5h4" />
    <path d="M8 13.5h4" />
  </>
)

/** A forked-antler buck. */
export const Deer = drawn(
  'Deer',
  <>
    <path d="M9.5 13h5l-1 5-1.5 3-1.5-3z" />
    <path d="M10 13C7.5 12 6 10 6 7" />
    <path d="M6 7 4 4" />
    <path d="M6 7l1.5-3" />
    <path d="M7.2 10.6 5 10" />
    <path d="M14 13c2.5-1 4-3 4-6" />
    <path d="M18 7l2-3" />
    <path d="M18 7l-1.5-3" />
    <path d="M16.8 10.6 19 10" />
  </>
)

/** A bull elk: long swept-back beams with tines. */
export const Elk = drawn(
  'Elk',
  <>
    <path d="M9.5 14h5l-1 4.5-1.5 3-1.5-3z" />
    <path d="M10 14C6.5 13.5 4 11 3 4" />
    <path d="M3.4 6.5 6 5" />
    <path d="M4.4 9.5 7 8" />
    <path d="M6.5 12 8.5 10.3" />
    <path d="M14 14c3.5-.5 6-3 7-10" />
    <path d="M20.6 6.5 18 5" />
    <path d="M19.6 9.5 17 8" />
    <path d="M17.5 12l-2-1.7" />
  </>
)

/** A bear's head. */
export const Bear = drawn(
  'Bear',
  <>
    <path d="M7.2 7.6a2.6 2.6 0 1 1 3-3" />
    <path d="M16.8 7.6a2.6 2.6 0 1 0-3-3" />
    <circle cx="12" cy="13" r="7" />
    <ellipse cx="12" cy="16" rx="2.8" ry="2.1" />
    <path d="M12 15.4v.01" />
    <path d="M9.3 11.3v.01" />
    <path d="M14.7 11.3v.01" />
  </>
)

/** Waypoint symbol -> icon. Keys match WAYPOINT_ICONS (stored in records). */
const WAYPOINT_GLYPHS: Record<string, IconType> = {
  pin: MapPin,
  treestand: TreeStand,
  blind: Tent,
  glassing: Binoculars,
  camera: Camera,
  bedding: Bed,
  feeding: Wheat,
  water: Droplets,
  wallow: Waves,
  rub: TreePine,
  scrape: Leaf,
  tracks: PawPrint,
  sighting: Deer,
  elk: Elk,
  bear: Bear,
  bird: Bird,
  harvest: Target,
  blood: Droplet,
  parking: SquareParking,
  camp: TentTree,
  trailhead: Signpost,
  gate: Fence,
  hazard: TriangleAlert,
  note: StickyNote,
}

export function waypointGlyph(key: string): IconType {
  return WAYPOINT_GLYPHS[key] ?? MapPin
}

/** The waypoint's symbol in its color: a small round badge for lists. */
export function WaypointBadge({
  icon,
  color,
  size = 28,
}: {
  icon: string
  color?: string
  size?: number
}) {
  const Glyph = waypointGlyph(icon)
  return (
    <span
      className="hBadge"
      style={{
        width: size,
        height: size,
        background: color || WAYPOINT_ICONS[icon]?.color || '#ea580c',
      }}
      aria-hidden
    >
      <Glyph size={Math.round(size * 0.55)} strokeWidth={2.2} />
    </span>
  )
}

// Map markers are plain DOM (MapLibre markers), so they get the icon as an
// SVG string, rendered once per symbol.
const svgCache = new Map<string, string>()
export function waypointSvg(key: string): string {
  let svg = svgCache.get(key)
  if (!svg) {
    const Glyph = waypointGlyph(key)
    svg = renderToStaticMarkup(<Glyph size={18} strokeWidth={2.25} />)
    svgCache.set(key, svg)
  }
  return svg
}

const KIND_GLYPHS: Record<'line' | 'area' | 'track', IconType> = {
  line: Route,
  area: Pentagon,
  track: Footprints,
}
const KIND_COLORS = { line: '#facc15', area: '#16a34a', track: '#ea580c' }

/** A route, area or track: a rounded-square badge in its color. */
export function KindBadge({
  kind,
  color,
  size = 28,
}: {
  kind: 'line' | 'area' | 'track'
  color?: string
  size?: number
}) {
  const Glyph = KIND_GLYPHS[kind]
  return (
    <span
      className="hBadge square"
      style={{
        width: size,
        height: size,
        background: color || KIND_COLORS[kind],
      }}
      aria-hidden
    >
      <Glyph size={Math.round(size * 0.55)} strokeWidth={2.2} />
    </span>
  )
}
