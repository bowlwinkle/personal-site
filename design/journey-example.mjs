// Builds design/journey-example.svg: a climber's-journal pen sketch.
// Run: node design/journey-example.mjs
// Seeded, so the output is identical every run. Light comes from the upper left.
import { writeFileSync } from 'node:fs'

const r1 = (n) => Math.round(n * 10) / 10
const lerp = (a, b, t) => a + (b - a) * t
function seeded(seed) {
  let s = seed >>> 0 || 1
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296)
}
const pick = (rand, [a, b]) => lerp(a, b, rand())
const line = (pts) => pts.map(([x, y], i) => `${i ? 'L' : 'M'}${r1(x)} ${r1(y)}`).join('')
const poly = (pts) => line(pts) + 'Z'

// Midpoint displacement between hand-placed vertices: rocky, broken profile.
// Original vertices stay put; slice(i, j) returns the rugged run between them.
function rugged(pts, seed, rough = 0.13, depth = 3) {
  const rand = seeded(seed)
  const out = [pts[0]]
  const idx = [0]
  const split = (a, b, d) => {
    if (!d) return [b]
    const len = Math.hypot(b[0] - a[0], b[1] - a[1])
    const nx = -(b[1] - a[1]) / (len || 1)
    const ny = (b[0] - a[0]) / (len || 1)
    const off = (rand() - 0.5) * 2 * len * rough
    const t = lerp(0.35, 0.65, rand())
    const m = [lerp(a[0], b[0], t) + nx * off, lerp(a[1], b[1], t) + ny * off]
    return [...split(a, m, d - 1), ...split(m, b, d - 1)]
  }
  for (let i = 1; i < pts.length; i++) {
    out.push(...split(pts[i - 1], pts[i], depth))
    idx.push(out.length - 1)
  }
  return { pts: out, slice: (i, j) => out.slice(idx[i], idx[j] + 1) }
}

function inside([x, y], p) {
  let hit = false
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [xi, yi] = p[i], [xj, yj] = p[j]
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit
  }
  return hit
}

function pointAlong(pts, t) {
  const lens = pts.slice(1).map(([x, y], i) => Math.hypot(x - pts[i][0], y - pts[i][1]))
  let rem = t * lens.reduce((a, b) => a + b, 0)
  for (let i = 0; i < lens.length; i++) {
    if (rem <= lens[i]) {
      const k = lens[i] ? rem / lens[i] : 0
      return [lerp(pts[i][0], pts[i + 1][0], k), lerp(pts[i][1], pts[i + 1][1], k)]
    }
    rem -= lens[i]
  }
  return pts.at(-1)
}

// One pen stroke: slightly bowed, with a tiny kink so it isn't ruler-straight
function stroke(rand, [x, y], angle, len, bend) {
  const ex = x + Math.cos(angle) * len, ey = y + Math.sin(angle) * len
  const b = len * bend * lerp(0.4, 1.4, rand()) * (rand() < 0.5 ? -1 : 1)
  const mx = (x + ex) / 2 - Math.sin(angle) * b
  const my = (y + ey) / 2 + Math.cos(angle) * b
  return `M${r1(x)} ${r1(y)}Q${r1(mx)} ${r1(my)} ${r1(ex)} ${r1(ey)}`
}

// Group strokes into a few weight/opacity tiers: one <path> per tier
const tiers = (list) => {
  const m = new Map()
  for (const s of list) {
    const w = [0.3, 0.5, 0.75, 1].reduce((a, b) => (Math.abs(b - s.w) < Math.abs(a - s.w) ? b : a))
    const o = [0.35, 0.6, 0.85].reduce((a, b) => (Math.abs(b - s.o) < Math.abs(a - s.o) ? b : a))
    const k = `${w}|${o}`
    m.set(k, (m.get(k) ?? '') + s.d)
  }
  return [...m].map(([k, d]) => {
    const [w, o] = k.split('|')
    return `<path d="${d}" stroke-width="${w}" opacity="${o}"/>`
  }).join('\n      ')
}

// Shading strokes scattered through a region, running down the fall line.
// topBias > 0 packs them toward the ridge so the face lightens downhill.
function hatch(region, o) {
  const rand = seeded(o.seed)
  const xs = region.map((p) => p[0]), ys = region.map((p) => p[1])
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
  const base = (o.angle * Math.PI) / 180
  const out = []
  for (let tries = 0; out.length < o.count && tries < o.count * 80; tries++) {
    const p = [lerp(x0, x1, rand()), lerp(y0, y1, rand())]
    if (!inside(p, region)) continue
    if (rand() > 1 - (o.topBias ?? 0.5) * ((p[1] - y0) / (y1 - y0))) continue
    out.push({
      d: stroke(rand, p, base + (rand() - 0.5) * (o.jitter ?? 0.25), pick(rand, o.len), o.bend ?? 0.08),
      w: pick(rand, o.w), o: pick(rand, o.op),
    })
  }
  return out
}

// Strokes hung off a ridge: the dark edge where a crest turns into shadow,
// or gullies falling down a lit face
function hang(ridge, o) {
  const rand = seeded(o.seed)
  const [a, b] = o.span ?? [0, 1]
  const base = (o.angle * Math.PI) / 180
  return Array.from({ length: o.count }, () => {
    const [x, y] = pointAlong(ridge, lerp(a, b, rand()))
    const ang = base + (rand() - 0.5) * (o.jitter ?? 0.3)
    const gap = 1 + rand() * 2
    return {
      d: stroke(rand, [x + Math.cos(ang) * gap, y + Math.sin(ang) * gap], ang, pick(rand, o.len), o.bend ?? 0.1),
      w: pick(rand, o.w), o: pick(rand, o.op),
    }
  })
}

// A ridge drawn the way a pen does it: one firm pass, then a lighter broken
// second pass slightly off the first
function inked(pts, seed, w = 1.5, cls = '') {
  const rand = seeded(seed)
  const second = []
  let run = []
  for (const [x, y] of pts) {
    if (rand() < 0.08 && run.length > 2) { second.push(run); run = [] }
    run.push([x + (rand() - 0.5) * 1.4, y + (rand() - 0.5) * 1.4])
  }
  second.push(run)
  return `<path class="ridge ${cls}" pathLength="1" d="${line(pts)}" stroke-width="${w}"/>
      <path class="fade ${cls}" d="${second.filter((r) => r.length > 1).map(line).join('')}" stroke-width="${r1(w * 0.45)}" opacity=".6"/>`
}

// ---------- Landforms ----------
// Right side recedes in planes: middle ridge (trail crosses it) -> two
// distant peaks with a col the trail climbs to. Each plane is smaller,
// higher, finer-lined and fainter than the last.
const DIST = rugged([[322,204],[334,184],[346,166],[358,150],[368,138],[378,127],[384,132],[390,138],[396,144],[401,149],[406,140],[412,124],[418,110],[425,97],[431,103],[438,111],[448,122],[462,133],[480,142]], 9, 0.12)
const DIST_SPUR_A = rugged([[378,127],[381,146],[384,164],[386,182]], 10, 0.14)
const DIST_SPUR_B = rugged([[425,97],[428,122],[433,148],[438,176]], 17, 0.14)
const MID = rugged([[278,226],[294,214],[310,206],[326,199],[340,193],[352,190],[362,192],[374,199],[390,205],[406,199],[422,190],[438,185],[452,189],[466,196],[480,203]], 11, 0.09)
const MASSIF = rugged([[24,300],[52,262],[76,226],[94,196],[106,172],[114,182],[122,178],[136,154],[146,146],[156,128],[168,108],[180,88],[190,76],[200,86],[212,98],[222,112],[236,132],[250,160],[272,300]], 12, 0.14)
const LEFT_SPUR = rugged([[106,172],[110,196],[104,222],[98,248]], 13, 0.15)
const SUMMIT_SPUR = rugged([[190,76],[186,104],[178,136],[171,170],[166,206]], 14, 0.15)
const FRONT = rugged([[140,300],[168,262],[190,228],[206,202],[220,176],[234,146],[248,120],[258,132],[270,152],[286,180],[304,206],[326,232],[354,262],[392,300]], 15, 0.13)
const FRONT_SPUR = rugged([[248,120],[251,150],[257,184],[262,214],[259,248],[252,300]], 16, 0.15)

const distShadeA = [...DIST_SPUR_A.pts, [398, 210], ...DIST.slice(5, 9).reverse()]
const distShadeB = [...DIST_SPUR_B.pts, [442, 214], [480, 214], ...DIST.slice(13, 18).reverse()]
const midShade = [...MID.slice(5, 8), [394, 250], [356, 250]]
const midShade2 = [...MID.slice(11, 14), [480, 250], [440, 250]]
const leftShade = [...MASSIF.slice(4, 7), [132, 200], [128, 250], ...LEFT_SPUR.pts.slice().reverse()]
const summitShade = [...SUMMIT_SPUR.pts, [166, 262], [262, 262], ...MASSIF.slice(12, 17).reverse()]
const frontShade = [...FRONT_SPUR.pts, [392, 300], ...FRONT.slice(6, 12).reverse()]
const frontCore = [[258, 230], [282, 236], [304, 248], [328, 266], [356, 296], [254, 298]]

const frontBody = poly(FRONT.pts)
const massifBody = poly(MASSIF.pts)

// ---------- Shading ----------
const shade = {
  // Distant peaks: short, fine strokes only, so they sit back in the haze
  dist: tiers([
    ...hang(DIST_SPUR_A.pts, { seed: 21, count: 8, angle: 76, len: [5, 13], w: [0.3, 0.5], op: [0.6, 0.95] }),
    ...hatch(distShadeA, { seed: 22, count: 14, angle: 76, len: [5, 14], w: [0.3, 0.4], op: [0.4, 0.8], topBias: 0.7 }),
    ...hang(DIST_SPUR_B.pts, { seed: 23, count: 9, angle: 76, len: [5, 14], w: [0.3, 0.5], op: [0.6, 0.95] }),
    ...hatch(distShadeB, { seed: 24, count: 20, angle: 78, len: [5, 15], w: [0.3, 0.4], op: [0.4, 0.8], topBias: 0.7 }),
    ...hang(DIST.slice(0, 5), { seed: 25, count: 5, angle: 108, len: [4, 9], w: [0.3, 0.35], op: [0.3, 0.5], span: [0.3, 1] }),
  ]),
  mid: tiers([
    ...hang(MID.slice(5, 8), { seed: 31, count: 10, angle: 90, len: [5, 14], w: [0.35, 0.6], op: [0.6, 1] }),
    ...hatch(midShade, { seed: 32, count: 14, angle: 82, len: [5, 14], w: [0.3, 0.5], op: [0.4, 0.8] }),
    ...hang(MID.slice(11, 14), { seed: 33, count: 9, angle: 90, len: [5, 12], w: [0.35, 0.6], op: [0.6, 1] }),
    ...hatch(midShade2, { seed: 34, count: 10, angle: 82, len: [5, 12], w: [0.3, 0.5], op: [0.4, 0.8] }),
  ]),
  massif: tiers([
    ...hang(MASSIF.slice(4, 7), { seed: 41, count: 7, angle: 85, len: [10, 28], w: [0.5, 0.9], op: [0.7, 1] }),
    ...hatch(leftShade, { seed: 42, count: 26, angle: 84, len: [10, 30], w: [0.3, 0.7], op: [0.45, 0.95], topBias: 0.55 }),
    ...hang(SUMMIT_SPUR.pts, { seed: 43, count: 14, angle: 80, len: [14, 40], w: [0.5, 0.95], op: [0.75, 1], span: [0, 0.8] }),
    ...hang(MASSIF.slice(12, 17), { seed: 44, count: 14, angle: 84, len: [12, 36], w: [0.4, 0.85], op: [0.65, 1] }),
    ...hatch(summitShade, { seed: 45, count: 50, angle: 80, len: [12, 40], w: [0.3, 0.7], op: [0.45, 0.95], topBias: 0.5 }),
    // Gullies and rock steps on the lit faces
    ...hang(MASSIF.slice(0, 5), { seed: 46, count: 9, angle: 112, len: [6, 20], w: [0.3, 0.5], op: [0.3, 0.6], span: [0.35, 1] }),
    ...hang(MASSIF.slice(6, 13), { seed: 47, count: 12, angle: 104, len: [6, 26], w: [0.3, 0.55], op: [0.3, 0.65] }),
  ]),
  front: tiers([
    ...hang(FRONT_SPUR.pts, { seed: 51, count: 20, angle: 62, len: [10, 34], w: [0.5, 0.95], op: [0.75, 1], span: [0, 0.7] }),
    ...hang(FRONT.slice(6, 13), { seed: 52, count: 16, angle: 96, len: [12, 36], w: [0.45, 0.85], op: [0.6, 1], span: [0.05, 0.95] }),
    ...hatch(frontShade, { seed: 53, count: 60, angle: 62, len: [16, 46], w: [0.3, 0.65], op: [0.45, 0.85], topBias: 0.25 }),
    // Dark core at the foot: denser, crossed the other way
    ...hatch(frontCore, { seed: 54, count: 46, angle: 40, len: [16, 40], w: [0.6, 1], op: [0.75, 1], jitter: 0.2 }),
    ...hatch(frontCore, { seed: 55, count: 14, angle: 72, len: [8, 22], w: [0.45, 0.8], op: [0.6, 0.9] }),
    // A few marks on the lit face
    ...hang(FRONT.slice(1, 6), { seed: 56, count: 10, angle: 118, len: [6, 18], w: [0.3, 0.5], op: [0.35, 0.65], span: [0.1, 0.9] }),
  ]),
}

// ---------- Trail ----------
function catmull(pts) {
  return pts.slice(1).map((p2, i) => {
    const p1 = pts[i], p0 = pts[i - 1] ?? p1, p3 = pts[i + 2] ?? p2
    return [[p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6], [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6], p2]
  })
}
const curvePath = (pts) => `M${pts[0].map(r1).join(' ')}` + catmull(pts).map(([a, b, c]) => `C${[...a, ...b, ...c].map(r1).join(' ')}`).join('')
function sampler(pts) {
  const out = [pts[0]]
  let p0 = pts[0]
  for (const [c1, c2, p3] of catmull(pts)) {
    for (let i = 1; i <= 40; i++) {
      const t = i / 40, m = 1 - t
      out.push([m*m*m*p0[0] + 3*m*m*t*c1[0] + 3*m*t*t*c2[0] + t*t*t*p3[0], m*m*m*p0[1] + 3*m*m*t*c1[1] + 3*m*t*t*c2[1] + t*t*t*p3[1]])
    }
    p0 = p3
  }
  const cum = [0]
  for (let i = 1; i < out.length; i++) cum.push(cum[i - 1] + Math.hypot(out[i][0] - out[i - 1][0], out[i][1] - out[i - 1][1]))
  const total = cum.at(-1)
  const at = (len) => {
    const i = Math.max(1, cum.findIndex((c) => c >= len))
    const k = (len - cum[i - 1]) / (cum[i] - cum[i - 1] || 1)
    return [lerp(out[i - 1][0], out[i][0], k), lerp(out[i - 1][1], out[i][1], k)]
  }
  return { total, at }
}

const KNOWN = [[150,338],[118,341],[88,334],[72,318],[76,300],[98,288],[122,281],[144,268],[158,250],[174,232],[194,216],[216,204],[238,197],[257,192]]
// Always on solid ground: down the front ridge's shoulder to where it meets
// the middle ridge, along the near side of that crest into the dip, then
// switchbacks up the distant face to the col under the "?"
const AHEAD = [[257,192],[272,198],[288,205],[306,209],[324,203],[340,197],[353,194],[364,197],[376,203],[388,207],
  [395,201],[386,194],[395,187],[388,180],[396,173],[390,166],[398,159],[394,154],[400,150]]
const depth = (y) => Math.min(1, Math.max(0, (y - 192) / (338 - 192)))

const known = sampler(KNOWN)
const dr = seeded(61)
const dots = []
for (let len = 14; len < known.total - 4; ) {
  const [x, y] = known.at(len)
  const d = depth(y)
  dots.push(`<circle cx="${r1(x + (dr() - 0.5))}" cy="${r1(y + (dr() - 0.5))}" r="${r1(lerp(0.75, 2.2, d) * lerp(0.8, 1.15, dr()))}"/>`)
  len += lerp(4.2, 9.5, d)
}

const TRAIL_START = 2.4, TRAIL_TIME = 2.6
const MILESTONES = [
  [0.2, 'Intel · Senior Software Engineer II'],
  [0.42, 'Nike · Senior Software Engineer III'],
  [0.64, 'Nike · Software Engineering Manager'],
  [0.84, 'Next role'],
].map(([f, label]) => {
  const [x, y] = known.at(f * known.total)
  return `<circle class="pop" cx="${r1(x)}" cy="${r1(y)}" r="${r1(lerp(2.4, 4.4, depth(y)))}" style="animation-delay:${r1(TRAIL_START + f * TRAIL_TIME)}s"><title>${label}</title></circle>`
})

const ahead = sampler(AHEAD)
const aheadDots = []
// Keeps receding at the same rate as the known trail: smaller, closer, fainter
for (let len = 4.5, t = 0; len < ahead.total; len += lerp(4.2, 2.2, t)) {
  const [x, y] = ahead.at(len)
  t = len / ahead.total
  aheadDots.push(`<circle cx="${r1(x)}" cy="${r1(y)}" r="${Math.round(lerp(0.85, 0.42, t) * 100) / 100}" opacity="${r1(lerp(0.9, 0.4, t))}"/>`)
}

// Scratchy ground and tufts around camp
const gr = seeded(71)
const ground = []
for (let x = 36; x < 276; ) {
  const len = pick(gr, [8, 26])
  const y = 352 + (gr() - 0.5) * 3
  ground.push(`M${r1(x)} ${r1(y)}q${r1(len / 2)} ${r1((gr() - 0.5) * 2)} ${r1(len)} ${r1((gr() - 0.5) * 1.5)}`)
  x += len + pick(gr, [3, 9])
}
for (const [x, y] of [[44, 348], [128, 349], [176, 349], [232, 350], [262, 349]]) {
  ground.push(`M${x} ${y}l-1.5 -4M${x + 2} ${y}l.5 -5M${x + 4} ${y}l2 -3.5`)
}

// ---------- SVG ----------
// Blur on the shading groups (SVG user units; .1 to .3 is the useful range)
const SHADE_BLUR = 0.2

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 380" width="480" height="380"
  role="img" aria-label="A pen sketch of a trail winding up a mountain past career milestones, toward an unknown range in the mist"
  style="--ink:#f4a68a; --bg:#262620; --here:#2ec4b6; --forward:#e0a040; --fire:#f2762e; --fire-core:#ffc845">
  <!-- Generated by design/journey-example.mjs: edit that, not this -->
  <style>
    .ink { stroke: var(--ink); fill: none; stroke-linecap: round; stroke-linejoin: round; }
    .body { fill: var(--bg); stroke: none; }
    .label { font: italic 11px Georgia, 'Times New Roman', serif; fill: var(--ink); stroke: none; }

    .ridge { stroke-dasharray: 1; stroke-dashoffset: 1; animation: draw 1.4s ease-in-out forwards; }
    .fade { opacity: 0; animation: fade .9s ease forwards; }
    .s-massif { animation-delay: .3s; }
    .s-front { animation-delay: .8s; }
    .s-hill { animation-delay: 1.3s; }
    .s-far { animation-delay: 1.6s; animation-duration: 2s; }    .shade-massif { animation-delay: 1.4s; }
    .shade-front { animation-delay: 1.8s; }
    .shade-hill { animation-delay: 2.2s; }
    .shade-far { animation-delay: 2.5s; animation-duration: 2s; }
    .camp { animation-delay: .5s; }
    .legend-here { animation-delay: ${r1(TRAIL_START + TRAIL_TIME + 0.3)}s; }
    .legend-fwd { animation-delay: ${r1(TRAIL_START + TRAIL_TIME + 1)}s; }
    .trail-reveal { stroke-dasharray: 1; stroke-dashoffset: 1; animation: draw ${TRAIL_TIME}s ${TRAIL_START}s cubic-bezier(.45,0,.55,1) forwards; }
    .ahead-reveal { stroke-dasharray: 1; stroke-dashoffset: 1; animation: draw 2s ${r1(TRAIL_START + TRAIL_TIME + 0.4)}s ease-out forwards; }
    .pop { transform-box: fill-box; transform-origin: center; transform: scale(0); animation: pop .6s cubic-bezier(.34,1.8,.64,1) forwards; }
    .here { animation-delay: ${r1(TRAIL_START + TRAIL_TIME)}s; }
    .pulse { transform-box: fill-box; transform-origin: center; opacity: 0; animation: pulse 2s ${r1(TRAIL_START + TRAIL_TIME + 0.3)}s ease-out infinite; }
    .flame { transform-box: fill-box; transform-origin: 50% 100%; animation: flicker .45s ease-in-out infinite alternate; }
    .flame.core { animation-duration: .33s; }
    .mist { animation: drift 9s ease-in-out infinite alternate; }
    .mist.b { animation-duration: 12s; animation-direction: alternate-reverse; }

    @keyframes draw { to { stroke-dashoffset: 0; } }
    @keyframes fade { to { opacity: 1; } }
    @keyframes pop { to { transform: scale(1); } }
    @keyframes flicker { from { transform: scale(1, 1); } to { transform: scale(.9, 1.18); } }
    @keyframes pulse { 0% { transform: scale(.4); opacity: .9; } 100% { transform: scale(3.2); opacity: 0; } }
    @keyframes drift { from { transform: translateX(-12px); } to { transform: translateX(12px); } }

    @media (prefers-reduced-motion: reduce) {
      * { animation: none !important; }
      .fade { opacity: 1; }
      .pop { transform: none; }
      .ridge, .trail-reveal, .ahead-reveal { stroke-dashoffset: 0; }
    }
  </style>

  <defs>
    <!-- Wobbles every line a little, like ink on paper -->
    <filter id="pen" x="-5%" y="-5%" width="110%" height="110%">
      <feTurbulence type="fractalNoise" baseFrequency=".045" numOctaves="2" seed="4" />
      <feDisplacementMap in="SourceGraphic" scale="2.2" />
    </filter>
    <!-- Softens all the shading strokes so they sit back behind the ridgelines.
         One knob for every shade group: try .1 to .3 -->
    <filter id="shadeSoft" x="-5%" y="-5%" width="110%" height="110%">
      <feGaussianBlur stdDeviation="${SHADE_BLUR}" />
    </filter>
    <linearGradient id="groundFade" x1="0" y1="0" x2="0" y2="1">
      <stop offset=".66" stop-color="#fff" />
      <stop offset=".785" stop-color="#fff" stop-opacity="0" />
    </linearGradient>
    <mask id="ground" maskUnits="userSpaceOnUse" x="0" y="0" width="480" height="380">
      <rect width="480" height="380" fill="url(#groundFade)" />
    </mask>
    <!-- Aerial perspective: the distant planes lose their feet in the haze -->
    <linearGradient id="distFade" gradientUnits="userSpaceOnUse" x1="0" y1="96" x2="0" y2="206">
      <stop offset="0" stop-color="#fff" stop-opacity=".78" />
      <stop offset=".55" stop-color="#fff" stop-opacity=".5" />
      <stop offset="1" stop-color="#fff" stop-opacity="0" />
    </linearGradient>
    <mask id="distMask" maskUnits="userSpaceOnUse" x="0" y="0" width="480" height="380">
      <rect width="480" height="380" fill="url(#distFade)" />
    </mask>
    <linearGradient id="midFade" gradientUnits="userSpaceOnUse" x1="0" y1="186" x2="0" y2="250">
      <stop offset="0" stop-color="#fff" stop-opacity=".9" />
      <stop offset="1" stop-color="#fff" stop-opacity="0" />
    </linearGradient>
    <mask id="midMask" maskUnits="userSpaceOnUse" x="0" y="0" width="480" height="380">
      <rect width="480" height="380" fill="url(#midFade)" />
    </mask>
    <clipPath id="clipDist"><path d="${poly(distShadeA)}" /><path d="${poly(distShadeB)}" /></clipPath>
    <clipPath id="clipMid"><path d="${poly(midShade)}" /><path d="${poly(midShade2)}" /></clipPath>
    <clipPath id="clipMassif"><path d="${massifBody}" /></clipPath>
    <clipPath id="clipFront"><path d="${frontBody}" /></clipPath>
    <radialGradient id="glow">
      <stop offset="0" stop-color="var(--fire)" stop-opacity=".4" />
      <stop offset="1" stop-color="var(--fire)" stop-opacity="0" />
    </radialGradient>
    <filter id="blur" x="-50%" y="-300%" width="200%" height="700%">
      <feGaussianBlur stdDeviation="8" />
    </filter>
    <mask id="trailMask" maskUnits="userSpaceOnUse" x="0" y="0" width="480" height="380">
      <path class="trail-reveal" pathLength="1" d="${curvePath(KNOWN)}" stroke="#fff" stroke-width="14" fill="none" />
    </mask>
    <mask id="aheadMask" maskUnits="userSpaceOnUse" x="0" y="0" width="480" height="380">
      <path class="ahead-reveal" pathLength="1" d="${curvePath(AHEAD)}" stroke="#fff" stroke-width="14" fill="none" />
    </mask>
  </defs>

  <!-- Background: drop this on the site, the page supplies it -->
  <rect width="480" height="380" fill="var(--bg)" />

  <g class="ink" filter="url(#pen)">
    <g mask="url(#ground)">
      <!-- The unknown: two distant peaks, the trail heads for the col between -->
      <path class="body" d="${poly([...DIST.pts, [480, 240], [322, 240]])}" />
      <g mask="url(#distMask)">
        <g class="fade shade-far" clip-path="url(#clipDist)" filter="url(#shadeSoft)">
      ${shade.dist}
        </g>
        ${inked(DIST.pts, 81, 0.85, 's-far')}
        ${inked(DIST_SPUR_A.pts, 82, 0.5, 's-far')}
        ${inked(DIST_SPUR_B.pts, 89, 0.5, 's-far')}
      </g>
      <g filter="url(#blur)" fill="var(--forward)" stroke="none" class="fade s-far">
        <ellipse class="mist" cx="408" cy="152" rx="70" ry="7" opacity=".16" />
        <ellipse class="mist b" cx="452" cy="124" rx="44" ry="6" opacity=".12" />
        <ellipse class="mist b" cx="390" cy="192" rx="100" ry="9" opacity=".22" />
      </g>

      <!-- Middle ridge: the trail ahead walks its crest -->
      <path class="body" d="${poly([...MID.pts, [480, 300], [278, 300]])}" />
      <g mask="url(#midMask)">
        <g class="fade shade-hill" clip-path="url(#clipMid)" filter="url(#shadeSoft)">
      ${shade.mid}
        </g>
        ${inked(MID.pts, 83, 1.05, 's-hill')}
      </g>

      <!-- Main massif: left peak and summit -->
      <path class="body" d="${massifBody}" />
      <g class="fade shade-massif" clip-path="url(#clipMassif)" filter="url(#shadeSoft)">
      ${shade.massif}
      </g>
      ${inked(MASSIF.pts, 84, 1.5, 's-massif')}
      ${inked(LEFT_SPUR.pts, 85, 0.8, 's-massif')}
      ${inked(SUMMIT_SPUR.pts, 86, 0.9, 's-massif')}

      <!-- Front ridge, nearest the viewer -->
      <path class="body" d="${frontBody}" />
      <g class="fade shade-front" clip-path="url(#clipFront)" filter="url(#shadeSoft)">
      ${shade.front}
      </g>
      ${inked(FRONT.pts, 87, 1.6, 's-front')}
      ${inked(FRONT_SPUR.pts, 88, 0.9, 's-front')}
    </g>

    <!-- Ground -->
    <path class="fade camp" d="${ground.join('')}" stroke-width=".6" opacity=".38" />

    <!-- Camp: tent and fire -->
    <g class="fade camp">
      <g transform="translate(188 343)">
        <path d="M0 -20 L13.5 0 M0 -20 L2 0 M1 -18 L11 -2 M3 -16 L9 -3 M5 -13 L8 -4" stroke-width=".6" opacity=".8" />
        <path d="M-15 .5 L0 -20 L14 0 M0 -20 L-3 .5 M-19 .5 H18 M.5 -21 L-1 -23 M.5 -21 L2 -23.5" stroke-width="1.4" />
      </g>
    </g>
  </g>

  <g class="fade camp" transform="translate(214 345)">
    <circle r="20" cy="-6" fill="url(#glow)" />
    <path class="ink" stroke-width="1.3" d="M-6.5 1 L6 -2 M-6 -2.2 L6.5 1.2" />
    <path class="flame" fill="var(--fire)" d="M0 -14 C4 -9 5 -4 3 -1 C1.5 .6 -1.5 .6 -3 -1 C-5 -4 -3.5 -9 0 -14 Z" />
    <path class="flame core" fill="var(--fire-core)" d="M0 -8 C2.2 -5.5 2.6 -3 1.4 -1 C.6 -.2 -.6 -.2 -1.4 -1 C-2.6 -3 -2 -5.5 0 -8 Z" />
  </g>

  <!-- The trail: dots shrink and close up as it climbs away -->
  <g fill="var(--ink)" mask="url(#trailMask)">
    ${dots.join('\n    ')}
  </g>
  <g fill="var(--forward)" mask="url(#aheadMask)">
    ${aheadDots.join('\n    ')}
  </g>
  <text class="label fade legend-fwd" x="397" y="139" style="font-size:11px" opacity=".55">?</text>

  <!-- Start ring and milestones -->
  <circle class="pop ink" cx="150" cy="338" r="8.5" stroke-width="3" style="animation-delay:.2s"><title>Intel · Software Engineer</title></circle>
  <g fill="var(--ink)">
    ${MILESTONES.join('\n    ')}
  </g>

  <!-- You are here -->
  <g transform="translate(257 192)">
    <title>You are here</title>
    <circle class="pulse" r="4" fill="none" stroke="var(--here)" stroke-width="1" />
    <circle class="pop here" r="3.8" fill="var(--here)" stroke="var(--bg)" stroke-width="1.5" />
  </g>

  <!-- Legend -->
  <g class="fade legend-here">
    <circle cx="300" cy="338" r="3.4" fill="var(--here)" />
    <text class="label" x="310" y="341.5">Sitting here on my journey</text>
  </g>
  <g class="fade legend-fwd">
    <circle cx="300" cy="356" r="3.4" fill="var(--forward)" />
    <text class="label" x="310" y="359.5">Keep moving forward</text>
  </g>
</svg>
`

writeFileSync(new URL('./journey-example.svg', import.meta.url), svg)
console.log(`wrote journey-example.svg (${(svg.length / 1024).toFixed(1)} KB)`)
