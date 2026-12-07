import { useEffect, useMemo, useRef, useState } from 'react'
import anime from 'animejs'
import { useInView } from 'react-intersection-observer'
import { useSelector } from 'react-redux'
import { RootState } from '../../store/store'
import { profile } from '../../data/profile'
import {
  VIEWBOX,
  Layer,
  Milestone,
  buildMountain,
  buildTrail,
} from './journey-geometry'
import { SkyStage, prefersReducedMotion } from './journey-sky'

// "February 2025" -> 1 Feb 2025, in a form every browser parses
function fromMonthYear(text: string) {
  const [month, year] = text.split(' ')
  return new Date(`${month} 1, ${year}`)
}

// TODO: move to a config file once the look is settled
const MILESTONES: Milestone[] = [
  { date: new Date('2011-07-01T00:00:00'), label: 'Intel · Software Engineer' },
  {
    date: new Date('2016-03-01T00:00:00'),
    label: 'Intel · Senior Software Engineer II',
  },
  {
    date: new Date('2019-05-01T00:00:00'),
    label: 'Nike · Senior Software Engineer III',
  },
  {
    date: new Date('2021-05-01T00:00:00'),
    label: 'Nike · Software Engineering Manager',
  },
  {
    date: fromMonthYear(profile.current.startDate),
    label: profile.current.company,
  },
]

const MOUNTAIN = buildMountain()
// Paint order, back to front
const LAYERS: Layer[] = [
  MOUNTAIN.dist,
  MOUNTAIN.mid,
  MOUNTAIN.massif,
  MOUNTAIN.front,
]
// Where the trail has been is drawn first; what lies ahead appears once
// the trail reaches "here"
const NEAR_LAYERS = ['massif', 'front']
const AHEAD_LAYERS = ['mid', 'dist']
const VIEWBOX_ATTR = `${VIEWBOX.x} ${VIEWBOX.y} ${VIEWBOX.width} ${VIEWBOX.height}`

const tabVisible = () =>
  typeof document === 'undefined' || document.visibilityState !== 'hidden'

// Timing (ms), matched to the original Map
const LOAD_DELAY = 500
const BOUNCE = 1000 // start ring
const RIDGE_DRAW = 1300 // each ridgeline drawing itself in
const LAYER_GAP = 450 // between one plane starting and the next
const DOT_STEP = 28 // trail drawing speed, per dot
const CHECKPOINT = 600 // checkpoint bounce
const PAUSE = 250 // trail waits this long at each checkpoint

// Blur on the shading strokes so they sit back behind the ridgelines.
// SVG user units: .1 to .3 is the useful range.
const SHADE_BLUR = 0.2

// Start ring, same style as the original Map's, scaled to this drawing
const START_R = 8.5
const START_STROKE = 3
// Accent colours that stay put across themes: the fire and "here"
const FIRE = '#f2762e'
const FIRE_CORE = '#ffc845'
const HERE = '#e5484d'
const FORWARD = '#3b82f6'

const checkpointR = (scale: number) => Math.round(4.6 * scale * 10) / 10

const monthYear = (d: Date) =>
  d.toLocaleDateString('en-US', { month: 'short', year: 'numeric' })

// Same palette as the original Map so both follow the theme the same way
function themeColorFor(theme: string, fallback: string) {
  switch (theme) {
    case 'dark':
      return '#6272a4'
    case 'dracula':
      return '#bd93f9'
    case 'monokai':
      return '#66d9ef'
    case 'github':
      return '#238636'
    case 'discord':
      return '#5865f2'
    case 'notion':
      return '#2eaadc'
    case 'solarized':
      return '#268bd2'
    case 'nord':
      return '#5e81ac'
    default:
      return fallback
  }
}

// Per-plane fades: the distant planes lose their feet in the haze
const LAYER_MASK: Partial<Record<Layer['id'], string>> = {
  dist: 'url(#journeyDistFade)',
  mid: 'url(#journeyMidFade)',
}

export function Journey({
  primaryColor = '#242539',
  onStage,
}: {
  primaryColor?: string
  // Reports how far the intro has got, so the hero's sky can follow it
  onStage?: (stage: SkyStage) => void
}) {
  const currentTheme = useSelector(
    (state: RootState) => state.theme.currentTheme
  )
  const color = themeColorFor(currentTheme, primaryColor)
  const svgRef = useRef<SVGSVGElement>(null)
  const reduced = useMemo(prefersReducedMotion, [])
  const trail = useMemo(() => buildTrail(MILESTONES, new Date()), [])
  // Everything animated starts hidden, unless motion is reduced
  const hidden = reduced ? 1 : 0
  // Ridgelines draw themselves in: pathLength 1, dash offset 1 -> 0
  const undrawn = reduced ? 0 : 1
  const viewBox = VIEWBOX_ATTR

  // The sky follows the intro: haze rolls in when the way ahead appears,
  // the day-to-night time-lapse starts once everything is drawn
  const onStageRef = useRef(onStage)
  onStageRef.current = onStage
  const loopsRef = useRef<anime.AnimeInstance[]>([])
  const { ref: inViewRef, inView } = useInView()
  const [tabShown, setTabShown] = useState(tabVisible)
  useEffect(() => {
    const onChange = () => setTabShown(tabVisible())
    document.addEventListener('visibilitychange', onChange)
    return () => document.removeEventListener('visibilitychange', onChange)
  }, [])
  const active = inView && tabShown

  useEffect(() => {
    const svg = svgRef.current
    if (!svg || reduced) return
    let alive = true
    const $ = (selector: string) => svg.querySelectorAll(selector)
    const loops: anime.AnimeInstance[] = []
    const timeline = anime.timeline({ easing: 'easeInOutSine' })
    let t = LOAD_DELAY

    // Each plane: ridgelines draw in, then the second pen pass and the
    // shading fade in behind them
    const drawLayers = (ids: string[]) => {
      ids.forEach((id, i) => {
        const start = t + i * LAYER_GAP
        timeline
          .add(
            {
              targets: $(`[data-layer="${id}"] [data-ridge]`),
              strokeDashoffset: [1, 0],
              duration: RIDGE_DRAW,
            },
            start
          )
          .add(
            {
              targets: $(
                `[data-layer="${id}"] [data-echo], [data-layer="${id}"] [data-shade]`
              ),
              opacity: [0, 1],
              duration: 900,
            },
            start + RIDGE_DRAW * 0.7
          )
      })
      t += (ids.length - 1) * LAYER_GAP + RIDGE_DRAW
    }

    // 1. Start ring bounces in, like the original Map, and camp goes up
    timeline.add(
      {
        targets: $('[data-start]'),
        r: [0, START_R],
        duration: BOUNCE,
        easing: 'easeOutBounce',
      },
      t
    )
    timeline.add(
      {
        targets: $('[data-camp]'),
        scale: [0, 1],
        opacity: [0, 1],
        duration: BOUNCE,
        easing: 'easeOutBounce',
      },
      t + 150
    )
    timeline.add(
      { targets: $('[data-ground]'), opacity: [0, 1], duration: 800 },
      t + 150
    )
    t += BOUNCE * 0.6

    // 2. The ground already covered draws itself in
    drawLayers(NEAR_LAYERS)

    // 3. The trail draws to each checkpoint, which bounces in, then carries on
    const dots = Array.from($('[data-trail="dot"]'))
    let drawn = 0
    const drawTo = (end: number) => {
      const targets = dots.slice(drawn, end)
      if (!targets.length) return
      timeline.add(
        {
          targets,
          opacity: [0, 1],
          duration: 120,
          delay: anime.stagger(DOT_STEP),
        },
        t
      )
      t += targets.length * DOT_STEP
      drawn = end
    }
    trail.milestones.forEach((m, i) => {
      if (i === 0) return // the start ring
      drawTo(m.dot + 1)
      timeline.add(
        {
          targets: $(`[data-checkpoint="${i}"]`),
          r: [0, checkpointR(m.scale)],
          duration: CHECKPOINT,
          easing: 'easeOutBounce',
        },
        t
      )
      t += PAUSE
    })
    drawTo(dots.length)

    // 4. You are here
    timeline
      .add(
        {
          targets: $('[data-here-dot]'),
          r: [0, 3.8],
          duration: CHECKPOINT,
          easing: 'easeOutBounce',
        },
        t
      )
      .add(
        { targets: $('[data-legend="here"]'), opacity: [0, 1], duration: 400 },
        t + 200
      )
    t += CHECKPOINT

    // 5. What lies ahead: clouds start flowing in, the middle ridge and the
    // distant peaks draw in, then the way ahead picks its way up to the col
    const aheadStart = t
    timeline.add(
      {
        targets: $('[data-legend="here"]'),
        opacity: 1,
        duration: 1,
        begin: () => alive && onStageRef.current?.('ahead'),
      },
      aheadStart
    )
    drawLayers(AHEAD_LAYERS)
    timeline
      .add(
        {
          targets: $('[data-unknown="dot"]'),
          opacity: [0, 1],
          duration: 300,
          delay: anime.stagger(40),
        },
        aheadStart + 600
      )
      .add(
        {
          targets: $('[data-unknown="mark"], [data-legend="forward"]'),
          opacity: [0, 1],
          duration: 800,
        },
        aheadStart + 600 + trail.unknownDots.length * 40
      )

    // The fire flickers from the moment camp is up
    loops.push(
      anime({
        targets: $('[data-flame]'),
        scaleY: [1, 1.15],
        scaleX: [1, 0.92],
        duration: 420,
        delay: anime.stagger(140),
        easing: 'easeInOutSine',
        direction: 'alternate',
        loop: true,
      })
    )

    timeline.finished.then(() => {
      if (!alive) return
      onStageRef.current?.('cycle')
      loops.push(
        anime({
          targets: $('[data-here-ring]'),
          r: [3, 13],
          opacity: [0.9, 0],
          duration: 1800,
          easing: 'easeOutSine',
          loop: true,
        })
      )
    })
    loopsRef.current = loops

    return () => {
      alive = false
      timeline.pause()
      loops.forEach((l) => l.pause())
    }
  }, [reduced, trail])

  // Pause the endless loops while the art is offscreen or the tab hidden
  useEffect(() => {
    loopsRef.current.forEach((l) => (active ? l.play() : l.pause()))
  }, [active])

  return (
    <div ref={inViewRef} className="journeyArt">
      <svg
        ref={svgRef}
        viewBox={viewBox}
        width="100%"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        role="img"
        aria-label="A pen sketch of a trail winding up a mountain past career milestones, toward distant peaks under drifting clouds"
        // Reset fill/stroke here: the theme gives every svg a fill and stroke,
        // which children would otherwise inherit
        style={{
          height: 'auto',
          overflow: 'visible',
          fill: 'none',
          stroke: 'none',
        }}
      >
        <defs>
          {/* Wobbles every line a little, like ink on paper */}
          <filter id="journeyPen" x="-5%" y="-5%" width="110%" height="110%">
            <feTurbulence
              type="fractalNoise"
              baseFrequency="0.045"
              numOctaves={2}
              seed={4}
            />
            <feDisplacementMap in="SourceGraphic" scale="2.2" />
          </filter>
          {/* Softens the shading so it sits back behind the ridgelines */}
          <filter
            id="journeyShadeSoft"
            x="-5%"
            y="-5%"
            width="110%"
            height="110%"
          >
            <feGaussianBlur stdDeviation={SHADE_BLUR} />
          </filter>
          <radialGradient id="journeyGlow">
            <stop offset="0" stopColor={FIRE} stopOpacity="0.4" />
            <stop offset="1" stopColor={FIRE} stopOpacity="0" />
          </radialGradient>

          {/* Mountains dissolve into the ground instead of ending on a line */}
          <FadeMask id="journeyGround" from={251} to={298} />
          {/* Aerial perspective: farther planes are fainter and lose their feet */}
          <FadeMask
            id="journeyDistFade"
            from={96}
            to={206}
            top={0.78}
            mid={0.5}
          />
          <FadeMask id="journeyMidFade" from={186} to={250} top={0.9} />

          {/* Nearer planes hide the ones behind them. Done with masks rather
            than background fills, so the drawing stays pure linework on
            whatever the page colour is */}
          {LAYERS.map((l, i) => (
            <mask
              key={l.id}
              id={`journeyBehind-${l.id}`}
              maskUnits="userSpaceOnUse"
              x="-40"
              y="0"
              width="560"
              height="420"
            >
              <rect x="-40" y="0" width="560" height="420" fill="white" />
              {LAYERS.slice(i + 1).map((n) => (
                <path key={n.id} d={n.body} fill="black" />
              ))}
            </mask>
          ))}

          {LAYERS.map((l) => (
            <clipPath key={l.id} id={`journeyShade-${l.id}`}>
              {l.shadeClip.map((d) => (
                <path key={d} d={d} />
              ))}
            </clipPath>
          ))}
        </defs>

        <g
          filter="url(#journeyPen)"
          stroke={color}
          strokeLinecap="round"
          strokeLinejoin="round"
          className="journeyLandscape"
        >
          <g mask="url(#journeyGround)">
            {LAYERS.map((l) => (
              <g
                key={l.id}
                data-layer={l.id}
                mask={
                  l.id === 'front' ? undefined : `url(#journeyBehind-${l.id})`
                }
              >
                <g mask={LAYER_MASK[l.id]}>
                  <g
                    data-shade
                    clipPath={`url(#journeyShade-${l.id})`}
                    filter="url(#journeyShadeSoft)"
                    style={{ opacity: hidden }}
                  >
                    {l.shade.map((s, i) => (
                      <path
                        key={i}
                        d={s.d}
                        strokeWidth={s.width}
                        strokeOpacity={s.opacity}
                      />
                    ))}
                  </g>
                  {l.ridges.map((r, i) => (
                    <path
                      key={i}
                      data-ridge
                      d={r.d}
                      strokeWidth={r.width}
                      pathLength={1}
                      strokeDasharray="1"
                      style={{ strokeDashoffset: undrawn }}
                    />
                  ))}
                  {l.echoes.map((r, i) => (
                    <path
                      key={i}
                      data-echo
                      d={r.d}
                      strokeWidth={r.width}
                      strokeOpacity={0.6}
                      style={{ opacity: hidden }}
                    />
                  ))}
                </g>
              </g>
            ))}
          </g>

          <path
            data-ground
            d={MOUNTAIN.ground}
            strokeWidth="0.6"
            strokeOpacity="0.38"
            style={{ opacity: hidden }}
          />
        </g>

        {/* The trail, getting smaller as it climbs away from the viewer */}
        <g fill={color}>
          {trail.dots.map((d, i) => (
            <circle
              key={i}
              data-trail="dot"
              cx={d.x}
              cy={d.y}
              r={d.r}
              style={{ opacity: hidden }}
            />
          ))}
        </g>

        <g fill={FORWARD}>
          {trail.unknownDots.map((d, i) => (
            <circle
              key={i}
              data-unknown="dot"
              cx={d.x}
              cy={d.y}
              r={d.r}
              fillOpacity={d.opacity}
              style={{ opacity: hidden }}
            />
          ))}
        </g>
        <text
          data-unknown="mark"
          x={trail.question.x}
          y={trail.question.y}
          fill={color}
          fontSize="11"
          fontStyle="italic"
          fontFamily="Georgia, 'Times New Roman', serif"
          opacity={0.55}
          style={{ opacity: hidden }}
        >
          ?
        </text>

        {/* Camp right of the start: tent, with a small fire in front of it */}
        <g
          transform={`translate(${trail.milestones[0].x} ${trail.milestones[0].y})`}
        >
          <g
            data-camp
            style={{
              opacity: hidden,
              transformBox: 'fill-box',
              transformOrigin: '50% 100%',
            }}
          >
            <g
              transform="translate(38 5)"
              stroke={color}
              strokeLinecap="round"
              strokeLinejoin="round"
              filter="url(#journeyPen)"
            >
              {/* Hatched shadow side of the tent (light from the left) */}
              <path
                d="M0 -20L13.5 0M0 -20L2 0M1 -18L11 -2M3 -16L9 -3M5 -13L8 -4"
                strokeWidth="0.6"
                strokeOpacity="0.8"
              />
              <path
                d="M-15 .5L0 -20L14 0M0 -20L-3 .5M-19 .5H18M.5 -21L-1 -23M.5 -21L2 -23.5"
                strokeWidth="1.4"
              />
            </g>
            <g transform="translate(64 7)">
              {/* Grows after dark: the fire becomes the night's light */}
              <circle
                r="20"
                cy="-6"
                fill="url(#journeyGlow)"
                className="journeyFireGlow"
              />
              <path
                d="M-6.5 1L6 -2M-6 -2.2L6.5 1.2"
                stroke={color}
                strokeWidth="1.3"
                strokeLinecap="round"
              />
              <path
                data-flame
                d="M0 -14C4 -9 5 -4 3 -1C1.5 .6 -1.5 .6 -3 -1C-5 -4 -3.5 -9 0 -14Z"
                fill={FIRE}
                style={{
                  transformBox: 'fill-box',
                  transformOrigin: '50% 100%',
                }}
              />
              <path
                data-flame
                d="M0 -8C2.2 -5.5 2.6 -3 1.4 -1C.6 -.2 -.6 -.2 -1.4 -1C-2.6 -3 -2 -5.5 0 -8Z"
                fill={FIRE_CORE}
                style={{
                  transformBox: 'fill-box',
                  transformOrigin: '50% 100%',
                }}
              />
            </g>
          </g>
        </g>

        {/* Start ring and checkpoints, spaced by days elapsed */}
        {trail.milestones.map((m, i) => (
          <g key={i}>
            <title>{`${m.label}, ${monthYear(m.date)}`}</title>
            <circle cx={m.x} cy={m.y} r={i ? 8 : 13} fill="transparent" />
            {i === 0 ? (
              <circle
                data-start
                cx={m.x}
                cy={m.y}
                r={reduced ? START_R : 0}
                stroke={color}
                strokeWidth={START_STROKE}
                fill="transparent"
              />
            ) : (
              <circle
                data-checkpoint={i}
                cx={m.x}
                cy={m.y}
                r={reduced ? checkpointR(m.scale) : 0}
                fill={color}
              />
            )}
          </g>
        ))}

        {/* You are here, in its own colour */}
        <g transform={`translate(${trail.here.x} ${trail.here.y})`}>
          <title>{`You are here: ${profile.current.company}, today`}</title>
          <circle r="9" fill="transparent" />
          <circle
            data-here-ring
            r="3"
            stroke={HERE}
            strokeWidth="1"
            opacity="0"
          />
          <circle data-here-dot r={reduced ? 3.8 : 0} fill={HERE} />
        </g>

        {/* Legend */}
        <g
          fontSize="11"
          fontStyle="italic"
          fontFamily="Georgia, 'Times New Roman', serif"
        >
          <g data-legend="here" style={{ opacity: hidden }}>
            <circle cx="300" cy="338" r="3.4" fill={HERE} />
            <text x="310" y="341.5" fill={color}>
              Sitting here on my journey
            </text>
          </g>
          <g data-legend="forward" style={{ opacity: hidden }}>
            <circle cx="300" cy="356" r="3.4" fill={FORWARD} />
            <text x="310" y="359.5" fill={color}>
              Keep moving forward
            </text>
          </g>
        </g>
      </svg>
    </div>
  )
}

// White-to-clear vertical fade, as a mask over the whole drawing
function FadeMask({
  id,
  from,
  to,
  top = 1,
  mid,
}: {
  id: string
  from: number
  to: number
  top?: number
  mid?: number
}) {
  return (
    <>
      <linearGradient
        id={`${id}-g`}
        x1="0"
        y1={from}
        x2="0"
        y2={to}
        gradientUnits="userSpaceOnUse"
      >
        <stop offset="0" stopColor="white" stopOpacity={top} />
        {mid !== undefined && (
          <stop offset="0.55" stopColor="white" stopOpacity={mid} />
        )}
        <stop offset="1" stopColor="white" stopOpacity="0" />
      </linearGradient>
      <mask
        id={id}
        maskUnits="userSpaceOnUse"
        x="-40"
        y="0"
        width="560"
        height="420"
      >
        <rect x="-40" y="0" width="560" height="420" fill={`url(#${id}-g)`} />
      </mask>
    </>
  )
}
