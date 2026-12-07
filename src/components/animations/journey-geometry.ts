// Pure geometry for the Journey illustration: a pen sketch from a climber's
// journal. No DOM access, so it is deterministic, cheap to memoize, and safe
// to run in tests.
//
// Coordinate space: 480 wide, y down. The viewer stands at the bottom of the
// picture. Light comes from the upper left, so right-facing slopes carry the
// shading. The landscape is built in planes that recede to the right:
//   front ridge (nearest) -> massif -> middle ridge -> distant peaks
// Each plane back is smaller, higher, finer-lined and fainter than the last.

export type Point = readonly [number, number]
export type Stroke = { d: string; width: number; opacity: number }

// Cropped to the drawing: distant summit near y 97, legend near y 362
export const VIEWBOX = { x: 14, y: 62, width: 466, height: 306 }

const round = (n: number) => Math.round(n * 10) / 10
const lerp = (a: number, b: number, t: number) => a + (b - a) * t
const clamp01 = (n: number) => Math.min(1, Math.max(0, n))

export const polyline = (pts: readonly Point[]) =>
  pts.map(([x, y], i) => `${i ? 'L' : 'M'}${round(x)} ${round(y)}`).join('')

export const polygon = (pts: readonly Point[]) => `${polyline(pts)}Z`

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

// ---------- Pen work ----------

type Rugged = {
  pts: Point[]
  // The rugged run between two of the hand-placed vertices
  slice: (from: number, to: number) => Point[]
}

// Midpoint displacement between hand-placed vertices gives a rocky, broken
// profile. The hand-placed vertices themselves stay put.
function rugged(
  pts: readonly Point[],
  seed: number,
  rough = 0.13,
  depth = 3
): Rugged {
  const rand = seeded(seed)
  const out: Point[] = [pts[0]]
  const index = [0]
  const split = (a: Point, b: Point, d: number): Point[] => {
    if (!d) return [b]
    const len = Math.hypot(b[0] - a[0], b[1] - a[1])
    const nx = -(b[1] - a[1]) / (len || 1)
    const ny = (b[0] - a[0]) / (len || 1)
    const off = (rand() - 0.5) * 2 * len * rough
    const t = lerp(0.35, 0.65, rand())
    const m: Point = [
      lerp(a[0], b[0], t) + nx * off,
      lerp(a[1], b[1], t) + ny * off,
    ]
    return [...split(a, m, d - 1), ...split(m, b, d - 1)]
  }
  for (let i = 1; i < pts.length; i++) {
    out.push(...split(pts[i - 1], pts[i], depth))
    index.push(out.length - 1)
  }
  return {
    pts: out,
    slice: (from, to) => out.slice(index[from], index[to] + 1),
  }
}

// One pen stroke: slightly bowed, so it isn't ruler-straight
function penStroke(
  rand: () => number,
  [x, y]: Point,
  angle: number,
  len: number,
  bend: number
) {
  const ex = x + Math.cos(angle) * len
  const ey = y + Math.sin(angle) * len
  const b = len * bend * lerp(0.4, 1.4, rand()) * (rand() < 0.5 ? -1 : 1)
  const mx = (x + ex) / 2 - Math.sin(angle) * b
  const my = (y + ey) / 2 + Math.cos(angle) * b
  return `M${round(x)} ${round(y)}Q${round(mx)} ${round(my)} ${round(ex)} ${round(ey)}`
}

const WIDTHS = [0.3, 0.5, 0.75, 1]
const OPACITIES = [0.35, 0.6, 0.85]
const nearest = (v: number, options: number[]) =>
  options.reduce((a, b) => (Math.abs(b - v) < Math.abs(a - v) ? b : a))

// Merge strokes into one <path> per weight/opacity tier, so a region is a
// handful of elements instead of hundreds
function bundle(strokes: Stroke[]): Stroke[] {
  const tiers = new Map<string, Stroke>()
  for (const s of strokes) {
    const width = nearest(s.width, WIDTHS)
    const opacity = nearest(s.opacity, OPACITIES)
    const key = `${width}|${opacity}`
    const tier = tiers.get(key)
    if (tier) tier.d += s.d
    else tiers.set(key, { d: s.d, width, opacity })
  }
  return Array.from(tiers.values())
}

type PenOptions = {
  seed: number
  count: number
  // Direction the strokes run, in degrees (90 = straight down)
  angle: number
  length: readonly [number, number]
  width: readonly [number, number]
  opacity: readonly [number, number]
  jitter?: number
  bend?: number
}

// Shading strokes scattered through a region, running down the fall line.
// topBias > 0 packs them toward the ridge so the face lightens downhill.
function hatch(
  region: readonly Point[],
  o: PenOptions & { topBias?: number }
): Stroke[] {
  const rand = seeded(o.seed)
  const xs = region.map((p) => p[0])
  const ys = region.map((p) => p[1])
  const [x0, x1, y0, y1] = [
    Math.min(...xs),
    Math.max(...xs),
    Math.min(...ys),
    Math.max(...ys),
  ]
  const base = (o.angle * Math.PI) / 180
  const out: Stroke[] = []
  for (let tries = 0; out.length < o.count && tries < o.count * 80; tries++) {
    const p: Point = [lerp(x0, x1, rand()), lerp(y0, y1, rand())]
    if (!inside(p, region)) continue
    if (rand() > 1 - (o.topBias ?? 0.5) * ((p[1] - y0) / (y1 - y0))) continue
    out.push({
      d: penStroke(
        rand,
        p,
        base + (rand() - 0.5) * (o.jitter ?? 0.25),
        pick(rand, o.length),
        o.bend ?? 0.08
      ),
      width: pick(rand, o.width),
      opacity: pick(rand, o.opacity),
    })
  }
  return out
}

// Strokes hung off a ridge: the dark edge where a crest turns into shadow,
// or gullies falling down a lit face
function hang(
  ridge: readonly Point[],
  o: PenOptions & { span?: readonly [number, number] }
): Stroke[] {
  const rand = seeded(o.seed)
  const [from, to] = o.span ?? [0, 1]
  const base = (o.angle * Math.PI) / 180
  return Array.from({ length: o.count }, () => {
    const [x, y] = pointAlong(ridge, lerp(from, to, rand()))
    const a = base + (rand() - 0.5) * (o.jitter ?? 0.3)
    const gap = 1 + rand() * 2
    return {
      d: penStroke(
        rand,
        [x + Math.cos(a) * gap, y + Math.sin(a) * gap],
        a,
        pick(rand, o.length),
        o.bend ?? 0.1
      ),
      width: pick(rand, o.width),
      opacity: pick(rand, o.opacity),
    }
  })
}

export type Line = { d: string; width: number }

// A ridge drawn the way a pen does it: one firm pass (drawn in on load),
// then a lighter, broken second pass slightly off the first
function inked(pts: readonly Point[], seed: number, width: number) {
  const rand = seeded(seed)
  const runs: Point[][] = []
  let run: Point[] = []
  for (const [x, y] of pts) {
    if (rand() < 0.08 && run.length > 2) {
      runs.push(run)
      run = []
    }
    run.push([x + (rand() - 0.5) * 1.4, y + (rand() - 0.5) * 1.4])
  }
  runs.push(run)
  return {
    ridge: { d: polyline(pts), width },
    echo: {
      d: runs
        .filter((r) => r.length > 1)
        .map(polyline)
        .join(''),
      width: round(width * 0.45),
    },
  }
}

// ---------- The landscape ----------

const MASSIF = rugged(
  [
    [24, 300],
    [52, 262],
    [76, 226],
    [94, 196],
    [106, 172],
    [114, 182],
    [122, 178],
    [136, 154],
    [146, 146],
    [156, 128],
    [168, 108],
    [180, 88],
    [190, 76],
    [200, 86],
    [212, 98],
    [222, 112],
    [236, 132],
    [250, 160],
    [272, 300],
  ],
  12,
  0.14
)
const LEFT_SPUR = rugged(
  [
    [106, 172],
    [110, 196],
    [104, 222],
    [98, 248],
  ],
  13,
  0.15
)
const SUMMIT_SPUR = rugged(
  [
    [190, 76],
    [186, 104],
    [178, 136],
    [171, 170],
    [166, 206],
  ],
  14,
  0.15
)

const FRONT = rugged(
  [
    [140, 300],
    [168, 262],
    [190, 228],
    [206, 202],
    [220, 176],
    [234, 146],
    [248, 120],
    [258, 132],
    [270, 152],
    [286, 180],
    [304, 206],
    [326, 232],
    [354, 262],
    [392, 300],
  ],
  15,
  0.13
)
// Crest down the middle of the front ridge: lit face left, shadow right
const FRONT_SPUR = rugged(
  [
    [248, 120],
    [251, 150],
    [257, 184],
    [262, 214],
    [259, 248],
    [252, 300],
  ],
  16,
  0.15
)

// Middle ridge, just behind the front one: the trail ahead walks its crest
const MID = rugged(
  [
    [278, 226],
    [294, 214],
    [310, 206],
    [326, 199],
    [340, 193],
    [352, 190],
    [362, 192],
    [374, 199],
    [390, 205],
    [406, 199],
    [422, 190],
    [438, 185],
    [452, 189],
    [466, 196],
    [480, 203],
  ],
  11,
  0.09
)

// Distant peaks, feet lost in the haze; the trail climbs to the col
// between them
const DIST = rugged(
  [
    [322, 204],
    [334, 184],
    [346, 166],
    [358, 150],
    [368, 138],
    [378, 127],
    [384, 132],
    [390, 138],
    [396, 144],
    [401, 149],
    [406, 140],
    [412, 124],
    [418, 110],
    [425, 97],
    [431, 103],
    [438, 111],
    [448, 122],
    [462, 133],
    [480, 142],
  ],
  9,
  0.12
)
const DIST_SPUR_A = rugged(
  [
    [378, 127],
    [381, 146],
    [384, 164],
    [386, 182],
  ],
  10,
  0.14
)
const DIST_SPUR_B = rugged(
  [
    [425, 97],
    [428, 122],
    [433, 148],
    [438, 176],
  ],
  17,
  0.14
)

const LEFT_SHADE: Point[] = [
  ...MASSIF.slice(4, 7),
  [132, 200],
  [128, 250],
  ...[...LEFT_SPUR.pts].reverse(),
]
const SUMMIT_SHADE: Point[] = [
  ...SUMMIT_SPUR.pts,
  [166, 262],
  [262, 262],
  ...MASSIF.slice(12, 17).reverse(),
]
const FRONT_SHADE: Point[] = [
  ...FRONT_SPUR.pts,
  [392, 300],
  ...FRONT.slice(6, 12).reverse(),
]
// Dark core at the foot of the front ridge, crosshatched
const FRONT_CORE: Point[] = [
  [258, 230],
  [282, 236],
  [304, 248],
  [328, 266],
  [356, 296],
  [254, 298],
]
const MID_SHADE: Point[] = [...MID.slice(5, 8), [394, 250], [356, 250]]
const MID_SHADE_2: Point[] = [...MID.slice(11, 14), [480, 250], [440, 250]]
const DIST_SHADE_A: Point[] = [
  ...DIST_SPUR_A.pts,
  [398, 210],
  ...DIST.slice(5, 9).reverse(),
]
const DIST_SHADE_B: Point[] = [
  ...DIST_SPUR_B.pts,
  [442, 214],
  [480, 214],
  ...DIST.slice(13, 18).reverse(),
]

export type LayerId = 'massif' | 'front' | 'mid' | 'dist'

export type Layer = {
  id: LayerId
  // Filled with the page background, so nearer planes hide farther ones
  body: string
  ridges: Line[]
  echoes: Line[]
  // Shading is clipped to these regions
  shadeClip: string[]
  shade: Stroke[]
}

function layer(
  id: LayerId,
  body: readonly Point[],
  lines: [readonly Point[], number, number][],
  shadeClip: (readonly Point[])[],
  shade: Stroke[]
): Layer {
  const inks = lines.map(([pts, seed, width]) => inked(pts, seed, width))
  return {
    id,
    body: polygon(body),
    ridges: inks.map((i) => i.ridge),
    echoes: inks.map((i) => i.echo),
    shadeClip: shadeClip.map(polygon),
    shade: bundle(shade),
  }
}

// Back to front, which is also paint order
export function buildMountain() {
  const dist = layer(
    'dist',
    [...DIST.pts, [480, 240], [322, 240]],
    [
      [DIST.pts, 81, 0.85],
      [DIST_SPUR_A.pts, 82, 0.5],
      [DIST_SPUR_B.pts, 89, 0.5],
    ],
    [DIST_SHADE_A, DIST_SHADE_B],
    // Short, fine strokes only, so they sit back in the haze
    [
      ...hang(DIST_SPUR_A.pts, {
        seed: 21,
        count: 8,
        angle: 76,
        length: [5, 13],
        width: [0.3, 0.5],
        opacity: [0.6, 0.95],
      }),
      ...hatch(DIST_SHADE_A, {
        seed: 22,
        count: 14,
        angle: 76,
        length: [5, 14],
        width: [0.3, 0.4],
        opacity: [0.4, 0.8],
        topBias: 0.7,
      }),
      ...hang(DIST_SPUR_B.pts, {
        seed: 23,
        count: 9,
        angle: 76,
        length: [5, 14],
        width: [0.3, 0.5],
        opacity: [0.6, 0.95],
      }),
      ...hatch(DIST_SHADE_B, {
        seed: 24,
        count: 20,
        angle: 78,
        length: [5, 15],
        width: [0.3, 0.4],
        opacity: [0.4, 0.8],
        topBias: 0.7,
      }),
      ...hang(DIST.slice(0, 5), {
        seed: 25,
        count: 5,
        angle: 108,
        length: [4, 9],
        width: [0.3, 0.35],
        opacity: [0.3, 0.5],
        span: [0.3, 1],
      }),
    ]
  )

  const mid = layer(
    'mid',
    [...MID.pts, [480, 300], [278, 300]],
    [[MID.pts, 83, 1.05]],
    [MID_SHADE, MID_SHADE_2],
    [
      ...hang(MID.slice(5, 8), {
        seed: 31,
        count: 10,
        angle: 90,
        length: [5, 14],
        width: [0.35, 0.6],
        opacity: [0.6, 1],
      }),
      ...hatch(MID_SHADE, {
        seed: 32,
        count: 14,
        angle: 82,
        length: [5, 14],
        width: [0.3, 0.5],
        opacity: [0.4, 0.8],
      }),
      ...hang(MID.slice(11, 14), {
        seed: 33,
        count: 9,
        angle: 90,
        length: [5, 12],
        width: [0.35, 0.6],
        opacity: [0.6, 1],
      }),
      ...hatch(MID_SHADE_2, {
        seed: 34,
        count: 10,
        angle: 82,
        length: [5, 12],
        width: [0.3, 0.5],
        opacity: [0.4, 0.8],
      }),
    ]
  )

  const massif = layer(
    'massif',
    MASSIF.pts,
    [
      [MASSIF.pts, 84, 1.5],
      [LEFT_SPUR.pts, 85, 0.8],
      [SUMMIT_SPUR.pts, 86, 0.9],
    ],
    [MASSIF.pts],
    [
      ...hang(MASSIF.slice(4, 7), {
        seed: 41,
        count: 7,
        angle: 85,
        length: [10, 28],
        width: [0.5, 0.9],
        opacity: [0.7, 1],
      }),
      ...hatch(LEFT_SHADE, {
        seed: 42,
        count: 26,
        angle: 84,
        length: [10, 30],
        width: [0.3, 0.7],
        opacity: [0.45, 0.95],
        topBias: 0.55,
      }),
      ...hang(SUMMIT_SPUR.pts, {
        seed: 43,
        count: 14,
        angle: 80,
        length: [14, 40],
        width: [0.5, 0.95],
        opacity: [0.75, 1],
        span: [0, 0.8],
      }),
      ...hang(MASSIF.slice(12, 17), {
        seed: 44,
        count: 14,
        angle: 84,
        length: [12, 36],
        width: [0.4, 0.85],
        opacity: [0.65, 1],
      }),
      ...hatch(SUMMIT_SHADE, {
        seed: 45,
        count: 50,
        angle: 80,
        length: [12, 40],
        width: [0.3, 0.7],
        opacity: [0.45, 0.95],
        topBias: 0.5,
      }),
      // Gullies and rock steps on the lit faces
      ...hang(MASSIF.slice(0, 5), {
        seed: 46,
        count: 9,
        angle: 112,
        length: [6, 20],
        width: [0.3, 0.5],
        opacity: [0.3, 0.6],
        span: [0.35, 1],
      }),
      ...hang(MASSIF.slice(6, 13), {
        seed: 47,
        count: 12,
        angle: 104,
        length: [6, 26],
        width: [0.3, 0.55],
        opacity: [0.3, 0.65],
      }),
    ]
  )

  const front = layer(
    'front',
    FRONT.pts,
    [
      [FRONT.pts, 87, 1.6],
      [FRONT_SPUR.pts, 88, 0.9],
    ],
    [FRONT.pts],
    [
      ...hang(FRONT_SPUR.pts, {
        seed: 51,
        count: 20,
        angle: 62,
        length: [10, 34],
        width: [0.5, 0.95],
        opacity: [0.75, 1],
        span: [0, 0.7],
      }),
      ...hang(FRONT.slice(6, 13), {
        seed: 52,
        count: 16,
        angle: 96,
        length: [12, 36],
        width: [0.45, 0.85],
        opacity: [0.6, 1],
        span: [0.05, 0.95],
      }),
      ...hatch(FRONT_SHADE, {
        seed: 53,
        count: 60,
        angle: 62,
        length: [16, 46],
        width: [0.3, 0.65],
        opacity: [0.45, 0.85],
        topBias: 0.25,
      }),
      // Dark core at the foot: denser, crossed the other way
      ...hatch(FRONT_CORE, {
        seed: 54,
        count: 46,
        angle: 40,
        length: [16, 40],
        width: [0.6, 1],
        opacity: [0.75, 1],
        jitter: 0.2,
      }),
      ...hatch(FRONT_CORE, {
        seed: 55,
        count: 14,
        angle: 72,
        length: [8, 22],
        width: [0.45, 0.8],
        opacity: [0.6, 0.9],
      }),
      // A few marks on the lit face
      ...hang(FRONT.slice(1, 6), {
        seed: 56,
        count: 10,
        angle: 118,
        length: [6, 18],
        width: [0.3, 0.5],
        opacity: [0.35, 0.65],
        span: [0.1, 0.9],
      }),
    ]
  )

  return { dist, mid, massif, front, ground: buildGround() }
}

// Scratchy ground line and grass tufts around camp
function buildGround() {
  const rand = seeded(71)
  const parts: string[] = []
  for (let x = 36; x < 276; ) {
    const len = pick(rand, [8, 26])
    const y = 352 + (rand() - 0.5) * 3
    parts.push(
      `M${round(x)} ${round(y)}q${round(len / 2)} ${round((rand() - 0.5) * 2)} ${round(len)} ${round((rand() - 0.5) * 1.5)}`
    )
    x += len + pick(rand, [3, 9])
  }
  for (const [x, y] of [
    [44, 348],
    [128, 349],
    [176, 349],
    [232, 350],
    [262, 349],
  ]) {
    parts.push(`M${x} ${y}l-1.5 -4M${x + 2} ${y}l.5 -5M${x + 4} ${y}l2 -3.5`)
  }
  return parts.join('')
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

// From camp, round the foot of the massif and up the lit face of the front
// ridge to "here"
const KNOWN_POINTS: Point[] = [
  [150, 338],
  [118, 341],
  [88, 334],
  [72, 318],
  [76, 300],
  [98, 288],
  [122, 281],
  [144, 268],
  [158, 250],
  [174, 232],
  [194, 216],
  [216, 204],
  [238, 197],
  [257, 192],
]
// Always on solid ground: down the front ridge's shoulder to where it meets
// the middle ridge, along the near side of that crest into the dip, then
// switchbacks up the distant face to the col under the "?"
const UNKNOWN_POINTS: Point[] = [
  [257, 192],
  [272, 198],
  [288, 205],
  [306, 209],
  [324, 203],
  [340, 197],
  [353, 194],
  [364, 197],
  [376, 203],
  [388, 207],
  [395, 201],
  [386, 194],
  [395, 187],
  [388, 180],
  [396, 173],
  [390, 166],
  [398, 159],
  [394, 154],
  [400, 150],
]
const TRAIL_START = KNOWN_POINTS[0]
const TRAIL = smooth(KNOWN_POINTS)
const UNKNOWN = smooth(UNKNOWN_POINTS)

const NEAR_Y = 338
const FAR_Y = 192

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
  const jitter = seeded(61)
  const dots: Dot[] = []
  const lengths: number[] = []
  // Hand-placed dots: a touch of wobble in position and size
  for (let len = 0; len <= trail.total; ) {
    const [x, y] = trail.at(len)
    const depth = depthAt(y)
    dots.push({
      x: round(x + (jitter() - 0.5)),
      y: round(y + (jitter() - 0.5)),
      r: round(lerp(0.75, 2.2, depth) * lerp(0.8, 1.15, jitter()) * 10) / 10,
      opacity: 1,
    })
    lengths.push(len)
    len += lerp(4.2, 9.5, depth)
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
    const dot = lengths.findIndex((l) => l >= len)
    return {
      ...m,
      x: round(x),
      y: round(y),
      scale: round(lerp(0.52, 0.96, depthAt(y)) * 100) / 100,
      dot: dot === -1 ? lengths.length - 1 : dot,
    }
  })

  const [hx, hy] = trail.at(trail.total)
  const here = { x: round(hx), y: round(hy) }

  // The way ahead keeps receding: smaller, closer together, fainter
  const unknown = sample([hx, hy], UNKNOWN)
  const unknownDots: Dot[] = []
  for (let len = 4.5, t = 0; len < unknown.total; len += lerp(4.2, 2.2, t)) {
    const [x, y] = unknown.at(len)
    t = len / unknown.total
    unknownDots.push({
      x: round(x),
      y: round(y),
      r: Math.round(lerp(0.85, 0.42, t) * 100) / 100,
      opacity: round(lerp(0.9, 0.4, t)),
    })
  }

  return {
    dots,
    milestones: placed,
    here,
    unknownDots,
    // Just above the col: the goal, top right
    question: { x: 397, y: 139 },
  }
}
