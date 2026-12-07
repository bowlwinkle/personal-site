// Pure geometry for the Journey illustration. No DOM access, so it is
// deterministic, cheap to memoize, and safe to run in tests.
//
// Coordinate space: viewBox 0 0 400 500, portrait. The viewer stands at the
// bottom of the picture; "near" is low y, "far" is high up the mountain.

export type Point = readonly [number, number]
export type Stroke = { d: string; width: number; opacity: number }

// Cropped to the drawing: far peak near y 70, camp and legend near y 378
export const VIEWBOX = { x: 0, y: 60, width: 400, height: 322 }

const round = (n: number) => Math.round(n * 10) / 10
const lerp = (a: number, b: number, t: number) => a + (b - a) * t
const clamp01 = (n: number) => Math.min(1, Math.max(0, n))

export const polyline = (pts: readonly Point[]) =>
  pts.map(([x, y], i) => `${i ? 'L' : 'M'}${round(x)} ${round(y)}`).join(' ')

export const polygon = (pts: readonly Point[]) => `${polyline(pts)} Z`

// Small LCG so the hand-drawn strokes are random-looking but identical on
// every render.
function seeded(seed: number) {
  let s = seed >>> 0 || 1
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0
    return s / 4294967296
  }
}

const pick = (rand: () => number, [a, b]: readonly [number, number]) =>
  lerp(a, b, rand())

function pointAlong(pts: readonly Point[], t: number): Point {
  const lengths = pts
    .slice(1)
    .map(([x, y], i) => Math.hypot(x - pts[i][0], y - pts[i][1]))
  let remaining = t * lengths.reduce((a, b) => a + b, 0)
  for (let i = 0; i < lengths.length; i++) {
    if (remaining <= lengths[i]) {
      const k = lengths[i] ? remaining / lengths[i] : 0
      return [
        lerp(pts[i][0], pts[i + 1][0], k),
        lerp(pts[i][1], pts[i + 1][1], k),
      ]
    }
    remaining -= lengths[i]
  }
  return pts[pts.length - 1]
}

type StreakOptions = {
  seed: number
  count: number
  // Rough fall-line direction the strokes hang in
  dir: Point
  length: readonly [number, number]
  width: readonly [number, number]
  opacity: readonly [number, number]
  // Portion of the ridge to hang strokes from (0..1)
  span?: readonly [number, number]
  jitter?: number
  // How much each stroke curves, as a share of its length (sign = side)
  bend?: number
}

// One gently curved pen stroke from p, heading along angle a
function curve(p: Point, a: number, len: number, bend: number) {
  const ex = p[0] + Math.cos(a) * len
  const ey = p[1] + Math.sin(a) * len
  const mx = (p[0] + ex) / 2 - Math.sin(a) * len * bend
  const my = (p[1] + ey) / 2 + Math.cos(a) * len * bend
  return `M${round(p[0])} ${round(p[1])}Q${round(mx)} ${round(my)} ${round(ex)} ${round(ey)}`
}

const WIDTHS = [0.25, 0.5, 0.75, 1]
const OPACITIES = [0.5, 0.75, 1]
const nearest = (v: number, options: number[]) =>
  options.reduce((a, b) => (Math.abs(b - v) < Math.abs(a - v) ? b : a))

// Merge strokes into one <path> per weight/opacity tier, so a region is a
// handful of elements instead of dozens
function bundle(strokes: Stroke[]): Stroke[] {
  const tiers = new Map<string, Stroke>()
  for (const s of strokes) {
    const width = nearest(s.width, WIDTHS)
    const opacity = nearest(s.opacity, OPACITIES)
    const key = `${width}|${opacity}`
    const tier = tiers.get(key)
    if (tier) tier.d += ` ${s.d}`
    else tiers.set(key, { d: s.d, width, opacity })
  }
  return Array.from(tiers.values())
}

// Short pen strokes hanging off a ridgeline, like the shading in an ink
// sketch.
function streaks(ridge: readonly Point[], o: StreakOptions): Stroke[] {
  const rand = seeded(o.seed)
  const [from, to] = o.span ?? [0, 1]
  const base = Math.atan2(o.dir[1], o.dir[0])
  return Array.from({ length: o.count }, () => {
    const [x, y] = pointAlong(ridge, lerp(from, to, rand()))
    const a = base + (rand() - 0.5) * (o.jitter ?? 0.35)
    const offset = 1.2 + rand() * 2.5
    const len = pick(rand, o.length)
    const bend = (o.bend ?? 0.12) * lerp(0.4, 1.4, rand())
    return {
      d: curve(
        [x + Math.cos(a) * offset, y + Math.sin(a) * offset],
        a,
        len,
        bend
      ),
      width: round(pick(rand, o.width) * 100) / 100,
      opacity: round(pick(rand, o.opacity) * 100) / 100,
    }
  })
}

// ---------- The mountain ----------
// Light comes from the left, so right-facing slopes carry the shadow.

// Subdivide a line and nudge the new points sideways so it reads as a
// hand-drawn ink line instead of a ruler line. Original vertices stay put.
function wobble(pts: Point[], amp: number, seed: number): Point[] {
  const rand = seeded(seed)
  const out: Point[] = [pts[0]]
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = pts[i - 1]
    const [x1, y1] = pts[i]
    const len = Math.hypot(x1 - x0, y1 - y0)
    const steps = Math.max(1, Math.ceil(len / 6))
    const nx = -(y1 - y0) / (len || 1)
    const ny = (x1 - x0) / (len || 1)
    for (let k = 1; k < steps; k++) {
      const t = k / steps
      const off = (rand() - 0.5) * 2 * amp
      out.push([lerp(x0, x1, t) + nx * off, lerp(y0, y1, t) + ny * off])
    }
    out.push(pts[i])
  }
  return out
}

function inside([x, y]: Point, poly: readonly Point[]) {
  let hit = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i]
    const [xj, yj] = poly[j]
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) {
      hit = !hit
    }
  }
  return hit
}

type ScatterOptions = Omit<StreakOptions, 'span'>

// Long strokes that start anywhere inside a region and run down the fall
// line. Ends are left ragged on purpose, like pen shading.
function scatter(region: readonly Point[], o: ScatterOptions): Stroke[] {
  const rand = seeded(o.seed)
  const xs = region.map((p) => p[0])
  const ys = region.map((p) => p[1])
  const [minX, maxX, minY, maxY] = [
    Math.min(...xs),
    Math.max(...xs),
    Math.min(...ys),
    Math.max(...ys),
  ]
  const base = Math.atan2(o.dir[1], o.dir[0])
  const strokes: Stroke[] = []
  for (
    let tries = 0;
    strokes.length < o.count && tries < o.count * 50;
    tries++
  ) {
    const p: Point = [lerp(minX, maxX, rand()), lerp(minY, maxY, rand())]
    if (!inside(p, region)) continue
    const a = base + (rand() - 0.5) * (o.jitter ?? 0.25)
    const len = pick(rand, o.length)
    strokes.push({
      d: curve(p, a, len, (o.bend ?? 0.12) * lerp(0.4, 1.4, rand())),
      width: round(pick(rand, o.width) * 100) / 100,
      opacity: round(pick(rand, o.opacity) * 100) / 100,
    })
  }
  return strokes
}

const LEFT_PEAK = wobble(
  [
    [6, 318],
    [22, 302],
    [36, 284],
    [46, 266],
    [54, 246],
    [60, 228],
    [68, 206],
    [74, 190],
    [80, 176],
    [85, 184],
    [89, 189],
    [95, 186],
    [102, 176],
  ],
  0.9,
  101
)
const LEFT_SPUR = wobble(
  [
    [80, 176],
    [79, 196],
    [74, 218],
    [66, 244],
  ],
  0.8,
  102
)

// Summit's left ridge, with a small knob on the shoulder
const SUMMIT_LEFT = wobble(
  [
    [102, 176],
    [105, 160],
    [106, 145],
    [108, 133],
    [110, 127],
    [114, 131],
    [118, 128],
    [124, 119],
    [130, 110],
    [137, 100],
    [144, 90],
    [150, 86],
  ],
  0.8,
  103
)
const SUMMIT_SPUR = wobble(
  [
    [150, 86],
    [147, 108],
    [142, 132],
    [135, 160],
    [126, 190],
  ],
  0.9,
  104
)
// Summit's right edge drops into a col below the front peak
const SUMMIT_RIGHT = wobble(
  [
    [150, 86],
    [157, 92],
    [165, 99],
    [170, 108],
    [175, 119],
    [182, 124],
    [189, 128],
    [194, 136],
    [196, 148],
  ],
  0.9,
  105
)

const FRONT_PEAK: Point = [214, 124]
// Lit left edge of the front ridge, organic up top, steadier lower down
const FRONT_LEFT = wobble(
  [
    FRONT_PEAK,
    [206, 133],
    [200, 140],
    [196, 148],
    [188, 160],
    [181, 172],
    [176, 186],
    [166, 200],
    [156, 212],
    [148, 222],
    [142, 234],
    [130, 254],
    [118, 276],
    [106, 298],
    [98, 318],
  ],
  1.3,
  106
)
const FRONT_RIGHT = wobble(
  [
    FRONT_PEAK,
    [221, 140],
    [230, 158],
    [241, 180],
    [252, 202],
    [261, 222],
    [272, 238],
    [288, 256],
    [305, 277],
    [323, 300],
    [344, 326],
  ],
  1,
  107
)
// Middle crest: lit face to its left, shadow to its right
const FRONT_SPUR = wobble(
  [
    FRONT_PEAK,
    [213, 138],
    [216, 150],
    [214, 165],
    [212, 180],
    [216, 200],
    [220, 218],
    [224, 232],
    [220, 248],
    [214, 262],
    [212, 280],
    [208, 300],
    [203, 322],
  ],
  1.4,
  108
)

const LEFT_PEAK_SHADE: Point[] = [
  ...LEFT_PEAK.slice(LEFT_PEAK.findIndex(([x, y]) => x === 80 && y === 176)),
  [104, 200],
  [100, 228],
  [90, 252],
  [76, 266],
  [66, 244],
  [74, 218],
  [79, 196],
]
const KNOB_SHADE: Point[] = [
  [110, 127],
  [114, 131],
  [118, 128],
  [124, 119],
  [128, 150],
  [120, 168],
  [110, 160],
]
const SUMMIT_SHADE: Point[] = [
  ...SUMMIT_RIGHT,
  [188, 160],
  [181, 172],
  [176, 186],
  [166, 200],
  [160, 216],
  [140, 214],
  [126, 190],
  [135, 160],
  [142, 132],
  [147, 108],
]
const SHADOW_FACE: Point[] = [...FRONT_SPUR, ...[...FRONT_RIGHT].reverse()]
// Dark core at the foot of the front ridge; strokes start in here and run
// out ragged
const DEEP_CORE: Point[] = [
  [212, 262],
  [228, 256],
  [246, 262],
  [262, 276],
  [282, 292],
  [296, 312],
  [288, 326],
  [262, 328],
  [232, 326],
  [208, 318],
]

// The far massif: tallest thing in the picture, peeking out from behind the
// front ridge and rising out of the fog
const FAR_RANGE = wobble(
  [
    // Steep, broken left side, from just above the trail into the unknown
    [300, 207],
    [303, 196],
    [302, 188],
    [307, 178],
    [309, 166],
    [313, 158],
    [314, 146],
    [319, 136],
    [320, 124],
    [325, 114],
    [327, 102],
    [331, 94],
    [333, 84],
    [337, 77],
    [340, 70],
    [346, 74],
    [352, 80],
    [360, 86],
    [368, 92],
    [376, 90],
    [382, 88],
    [388, 94],
    [394, 103],
    [400, 114],
  ],
  0.7,
  109
)

// Low ridge between the front ridge and the far massif. The trail into the
// unknown walks along it, so its crest sits just under the dashed line.
const HILL = wobble(
  [
    [279, 247],
    [288, 238],
    [298, 231],
    [310, 225],
    [322, 219],
    [334, 213],
    [344, 208],
    [352, 205],
    [358, 207],
    [366, 214],
    [374, 223],
    [382, 234],
    [390, 247],
  ],
  0.8,
  111
)

export type Shade = {
  clip: string
  strokes: Stroke[]
  // y range of the fade: full strength at the first, faint at the second
  fade: readonly [number, number]
}

export type MountainSection = {
  id: string
  ridges: string[]
  spurs: string[]
  strokes: Stroke[]
  shade?: Shade
}

export function buildMountain() {
  const sections: MountainSection[] = [
    {
      id: 'left-peak',
      ridges: [polyline(LEFT_PEAK)],
      spurs: [polyline(LEFT_SPUR)],
      strokes: bundle(
        streaks(LEFT_PEAK, {
          seed: 11,
          count: 5,
          dir: [-0.4, 1],
          span: [0.3, 0.75],
          length: [5, 14],
          width: [0.25, 0.4],
          opacity: [0.3, 0.6],
        })
      ),
      shade: {
        clip: polygon(LEFT_PEAK_SHADE),
        fade: [176, 262],
        strokes: bundle([
          ...streaks(LEFT_PEAK, {
            seed: 12,
            count: 8,
            dir: [0.05, 1],
            span: [0.75, 1],
            length: [18, 44],
            width: [0.4, 0.85],
            opacity: [0.65, 1],
            jitter: 0.15,
          }),
          ...scatter(LEFT_PEAK_SHADE, {
            seed: 13,
            count: 12,
            dir: [0.05, 1],
            length: [18, 40],
            width: [0.25, 0.6],
            opacity: [0.5, 0.9],
          }),
        ]),
      },
    },
    {
      id: 'summit',
      ridges: [polyline(SUMMIT_LEFT), polyline(SUMMIT_RIGHT)],
      spurs: [polyline(SUMMIT_SPUR)],
      strokes: bundle([
        ...streaks(SUMMIT_LEFT, {
          seed: 21,
          count: 5,
          dir: [-0.2, 1],
          span: [0.45, 1],
          length: [10, 30],
          width: [0.25, 0.45],
          opacity: [0.3, 0.6],
          jitter: 0.2,
        }),
        // Knob on the shoulder
        ...scatter(KNOB_SHADE, {
          seed: 22,
          count: 6,
          dir: [0.1, 1],
          length: [8, 20],
          width: [0.3, 0.7],
          opacity: [0.6, 0.95],
        }),
      ]),
      shade: {
        clip: polygon(SUMMIT_SHADE),
        fade: [88, 222],
        strokes: bundle([
          ...streaks(SUMMIT_SPUR, {
            seed: 23,
            count: 9,
            dir: [0.1, 1],
            span: [0, 0.75],
            length: [20, 50],
            width: [0.45, 0.9],
            opacity: [0.7, 1],
            jitter: 0.15,
          }),
          ...streaks(SUMMIT_RIGHT, {
            seed: 24,
            count: 8,
            dir: [0.15, 1],
            length: [14, 40],
            width: [0.4, 0.85],
            opacity: [0.6, 1],
            jitter: 0.15,
          }),
          ...scatter(SUMMIT_SHADE, {
            seed: 25,
            count: 14,
            dir: [0.1, 1],
            length: [20, 46],
            width: [0.25, 0.6],
            opacity: [0.45, 0.85],
          }),
        ]),
      },
    },
    {
      id: 'front-ridge',
      ridges: [polyline(FRONT_LEFT), polyline(FRONT_RIGHT)],
      spurs: [polyline(FRONT_SPUR)],
      strokes: bundle(
        streaks(FRONT_LEFT, {
          seed: 31,
          count: 7,
          dir: [0.35, 1],
          span: [0.2, 0.7],
          length: [8, 20],
          width: [0.25, 0.5],
          opacity: [0.5, 0.75],
          bend: -0.12,
        })
      ),
    },
  ]

  // Shadow face of the front ridge: strong along the crest and the right
  // edge, lighter in between (masked by a gradient in the component)
  const shadowFace = {
    clip: polygon(SHADOW_FACE),
    strokes: bundle([
      ...streaks(FRONT_SPUR, {
        seed: 41,
        count: 12,
        dir: [0.35, 1],
        span: [0, 0.6],
        length: [12, 34],
        width: [0.45, 0.9],
        opacity: [0.7, 1],
        jitter: 0.2,
      }),
      ...streaks(FRONT_RIGHT, {
        seed: 42,
        count: 10,
        dir: [-0.15, 1],
        span: [0.05, 0.95],
        length: [16, 40],
        width: [0.4, 0.8],
        opacity: [0.6, 0.95],
        jitter: 0.15,
      }),
      ...scatter(SHADOW_FACE, {
        seed: 43,
        count: 18,
        dir: [0.62, 1],
        length: [26, 56],
        width: [0.25, 0.55],
        opacity: [0.45, 0.8],
      }),
    ]),
  }

  // Dark core: dense long diagonals, clipped to the face (not the core) so
  // the edges stay ragged
  const deepShadow = {
    clip: polygon(SHADOW_FACE),
    strokes: bundle([
      ...scatter(DEEP_CORE, {
        seed: 51,
        count: 34,
        dir: [1, 0.95],
        length: [24, 50],
        width: [0.7, 1],
        opacity: [0.75, 1],
        jitter: 0.2,
      }),
      ...scatter(DEEP_CORE, {
        seed: 52,
        count: 10,
        dir: [0.55, 1],
        length: [10, 28],
        width: [0.5, 0.8],
        opacity: [0.6, 0.9],
      }),
    ]),
  }

  const farRange = {
    ridge: polyline(FAR_RANGE),
    strokes: bundle([
      ...streaks(FAR_RANGE, {
        seed: 61,
        count: 8,
        dir: [-0.15, 1],
        span: [0.25, 0.55],
        length: [10, 26],
        width: [0.25, 0.45],
        opacity: [0.4, 0.7],
      }),
      // Shadowed right face below the summit
      ...streaks(FAR_RANGE, {
        seed: 62,
        count: 14,
        dir: [0.25, 1],
        span: [0.55, 1],
        length: [14, 40],
        width: [0.35, 0.7],
        opacity: [0.6, 0.95],
        jitter: 0.2,
      }),
    ]),
  }

  const hill = {
    ridge: polyline(HILL),
    strokes: bundle(
      // Light from the left: shade the far side of the knoll
      streaks(HILL, {
        seed: 71,
        count: 9,
        dir: [-0.2, 1],
        span: [0.62, 1],
        length: [8, 22],
        width: [0.35, 0.7],
        opacity: [0.6, 0.9],
        jitter: 0.2,
      })
    ),
  }

  // The front ridge's outline, used to hide the far massif behind it
  const frontSilhouette = polygon([
    ...[...FRONT_LEFT].reverse(),
    ...FRONT_RIGHT,
  ])

  return {
    sections,
    shadowFace,
    deepShadow,
    farRange,
    hill,
    frontSilhouette,
  }
}

// ---------- The trail ----------

type Cubic = readonly [Point, Point, Point]

// Catmull-Rom through hand-placed points, as cubic Beziers
function smooth(pts: Point[]): Cubic[] {
  return pts.slice(1).map((p2, i) => {
    const p1 = pts[i]
    const p0 = pts[i - 1] ?? p1
    const p3 = pts[i + 2] ?? p2
    return [
      [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6],
      [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6],
      p2,
    ]
  })
}

// Enters low on the left, climbs the base of the left massif, crosses onto
// the front ridge and ends at "here" on its crest
const KNOWN_POINTS: Point[] = [
  [118, 368],
  [86, 360],
  [58, 344],
  [44, 322],
  [48, 304],
  [70, 293],
  [92, 280],
  [106, 262],
  [122, 254],
  [134, 236],
  [146, 214],
  [168, 205],
  [194, 208],
  [212, 220],
  [228, 222],
]
// Past "here": over the shoulder and off toward the far range
const UNKNOWN_POINTS: Point[] = [
  [228, 222],
  [246, 218],
  [260, 221],
  [272, 234],
  [290, 225],
  [310, 216],
  [330, 207],
  [350, 199],
]
const TRAIL_START = KNOWN_POINTS[0]
const TRAIL = smooth(KNOWN_POINTS)
const UNKNOWN = smooth(UNKNOWN_POINTS)

const NEAR_Y = 368
const FAR_Y = 222

// 1 at the viewer's feet, 0 at "here". Drives dot size and spacing so the
// trail recedes into the picture.
const depthAt = (y: number) => clamp01((y - FAR_Y) / (NEAR_Y - FAR_Y))

function sample(start: Point, cubics: Cubic[]) {
  const pts: Point[] = [start]
  let p0 = start
  for (const [c1, c2, p3] of cubics) {
    for (let i = 1; i <= 48; i++) {
      const t = i / 48
      const mt = 1 - t
      const a = mt * mt * mt
      const b = 3 * mt * mt * t
      const c = 3 * mt * t * t
      const d = t * t * t
      pts.push([
        a * p0[0] + b * c1[0] + c * c2[0] + d * p3[0],
        a * p0[1] + b * c1[1] + c * c2[1] + d * p3[1],
      ])
    }
    p0 = p3
  }
  const cumulative = [0]
  for (let i = 1; i < pts.length; i++) {
    cumulative.push(
      cumulative[i - 1] +
        Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])
    )
  }
  const total = cumulative[cumulative.length - 1]
  const at = (len: number): Point => {
    const i = cumulative.findIndex((c) => c >= len)
    if (i <= 0) return i === 0 ? pts[0] : pts[pts.length - 1]
    const k = (len - cumulative[i - 1]) / (cumulative[i] - cumulative[i - 1])
    return [
      lerp(pts[i - 1][0], pts[i][0], k),
      lerp(pts[i - 1][1], pts[i][1], k),
    ]
  }
  return { total, at }
}

export type Dot = { x: number; y: number; r: number; opacity: number }
export type Milestone = { date: Date; label: string }
export type PlacedMilestone = Milestone & {
  x: number
  y: number
  scale: number
  // Index of the trail dot this marker sits on, for animation timing
  dot: number
}

const MS_PER_DAY = 24 * 60 * 60 * 1000

export function buildTrail(milestones: Milestone[], today: Date) {
  const trail = sample(TRAIL_START, TRAIL)
  const dots: Dot[] = []
  const lengths: number[] = []
  for (let len = 0; len <= trail.total; ) {
    const [x, y] = trail.at(len)
    const depth = depthAt(y)
    dots.push({
      x: round(x),
      y: round(y),
      r: round(lerp(0.7, 2.6, depth) * 10) / 10,
      opacity: 1,
    })
    lengths.push(len)
    len += lerp(3.4, 11, depth)
  }

  // Place each milestone by days elapsed, so the gaps between markers match
  // the gaps in time. The first milestone is the start, today is "here".
  const sorted = [...milestones].sort(
    (a, b) => a.date.getTime() - b.date.getTime()
  )
  const start = sorted[0]?.date.getTime() ?? today.getTime()
  const span = Math.max(1, (today.getTime() - start) / MS_PER_DAY)
  const placed: PlacedMilestone[] = sorted.map((m) => {
    const days = (m.date.getTime() - start) / MS_PER_DAY
    const len = clamp01(days / span) * trail.total
    const [x, y] = trail.at(len)
    const dot = Math.max(
      0,
      lengths.findIndex((l) => l >= len)
    )
    return {
      ...m,
      x: round(x),
      y: round(y),
      scale: round(lerp(0.5, 1.1, depthAt(y)) * 100) / 100,
      dot: dot === -1 ? lengths.length - 1 : dot,
    }
  })

  const [hx, hy] = trail.at(trail.total)
  const here = { x: round(hx), y: round(hy) }

  // The unknown fades and shrinks as it heads into the haze
  const unknown = sample([hx, hy], UNKNOWN)
  const unknownDots: Dot[] = []
  for (let len = 5; len <= unknown.total; len += 4.2) {
    const [x, y] = unknown.at(len)
    const t = len / unknown.total
    unknownDots.push({
      x: round(x),
      y: round(y),
      r: round(lerp(0.7, 0.45, t) * 100) / 100,
      opacity: round(lerp(0.8, 0.1, t) * 100) / 100,
    })
  }
  const [qx, qy] = unknown.at(unknown.total)

  return {
    dots,
    milestones: placed,
    here,
    unknownDots,
    question: { x: round(qx + 8), y: round(qy - 4) },
  }
}
