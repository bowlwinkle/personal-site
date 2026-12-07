import { useEffect, useMemo, useRef } from 'react'
import anime from 'animejs'
import { useSelector } from 'react-redux'
import { RootState } from '../../store/store'
import { profile } from '../../data/profile'
import {
  VIEWBOX,
  Milestone,
  buildMountain,
  buildTrail,
} from './journey-geometry'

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

// Timing (ms), matched to the original Map
const LOAD_DELAY = 500
const BOUNCE = 1000 // start ring
const PHASE = 350 // each mountain phase
const DOT_STEP = 28 // trail drawing speed, per dot
const CHECKPOINT = 600 // checkpoint bounce
const PAUSE = 250 // trail waits this long at each checkpoint

// Start ring, same style as the original Map's, scaled to this drawing
const START_R = 9
const START_STROKE = 3.5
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

const prefersReducedMotion = () =>
  typeof window !== 'undefined' &&
  !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

export function Journey({
  primaryColor = '#242539',
}: {
  primaryColor?: string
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

  useEffect(() => {
    const svg = svgRef.current
    if (!svg || reduced) return
    const $ = (selector: string) => svg.querySelectorAll(selector)
    const loops: anime.AnimeInstance[] = []
    const timeline = anime.timeline({ easing: 'easeInOutSine' })
    let t = LOAD_DELAY

    // 1. Start ring bounces in, like the original Map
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
    t += BOUNCE

    // 2. The mountain phases in, one part at a time
    const phases = [
      ...MOUNTAIN.sections.map((s) => `[data-section="${s.id}"]`),
      '[data-shade="face"]',
      '[data-shade="deep"]',
    ]
    phases.forEach((selector) => {
      timeline.add(
        { targets: $(selector), opacity: [0, 1], duration: PHASE },
        t
      )
      t += PHASE
    })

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
          r: [0, 3.6],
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

    // 5. The unknown fades in ahead
    timeline
      .add(
        {
          targets: $('[data-unknown="range"], [data-unknown="hill"]'),
          opacity: [0, 1],
          duration: 1200,
        },
        t
      )
      .add(
        {
          targets: $('[data-unknown="dot"]'),
          opacity: [0, 1],
          duration: 300,
          delay: anime.stagger(45),
        },
        t + 300
      )
      .add(
        {
          targets: $('[data-unknown="mark"], [data-legend="forward"]'),
          opacity: [0, 1],
          duration: 800,
        },
        t + 300 + trail.unknownDots.length * 45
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
      loops.push(
        anime({
          targets: $('[data-here-ring]'),
          r: [3, 13],
          opacity: [0.9, 0],
          duration: 1800,
          easing: 'easeOutSine',
          loop: true,
        }),
        anime({
          targets: $('[data-mist]'),
          translateX: (_el: unknown, i: number) => (i % 2 ? -10 : 10),
          duration: 6000,
          easing: 'easeInOutSine',
          direction: 'alternate',
          loop: true,
        })
      )
    })

    return () => {
      timeline.pause()
      loops.forEach((l) => l.pause())
    }
  }, [reduced, trail])

  return (
    <svg
      ref={svgRef}
      viewBox={`${VIEWBOX.x} ${VIEWBOX.y} ${VIEWBOX.width} ${VIEWBOX.height}`}
      width="100%"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label="A trail winding up a mountain past career milestones, toward an unknown range in the mist"
      // Reset fill/stroke here: the theme gives every svg a fill and stroke,
      // which children would otherwise inherit
      style={{
        maxWidth: 440,
        height: 'auto',
        overflow: 'visible',
        fill: 'none',
        stroke: 'none',
      }}
    >
      <defs>
        <clipPath id="journeyShadowFace">
          <path d={MOUNTAIN.shadowFace.clip} />
        </clipPath>
        <clipPath id="journeyDeepShadow">
          <path d={MOUNTAIN.deepShadow.clip} />
        </clipPath>
        {/* Shading gets heavier toward the foot of the ridge */}
        <linearGradient
          id="journeyShadeFade"
          x1="0"
          y1="124"
          x2="0"
          y2="326"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0" stopColor="white" stopOpacity="0.6" />
          <stop offset="0.8" stopColor="white" stopOpacity="1" />
          <stop offset="1" stopColor="white" stopOpacity="0" />
        </linearGradient>
        <mask id="journeyShadeMask">
          <rect
            x="-60"
            y="0"
            width="520"
            height="500"
            fill="url(#journeyShadeFade)"
          />
        </mask>
        {/* Back-peak shadows: darkest under the ridge, fading downhill */}
        {MOUNTAIN.sections.map(
          ({ id, shade }) =>
            shade && (
              <g key={id}>
                <clipPath id={`journeyShade-${id}`}>
                  <path d={shade.clip} />
                </clipPath>
                <linearGradient
                  id={`journeyShadeFade-${id}`}
                  x1="0"
                  y1={shade.fade[0]}
                  x2="0"
                  y2={shade.fade[1]}
                  gradientUnits="userSpaceOnUse"
                >
                  <stop offset="0" stopColor="white" stopOpacity="1" />
                  <stop offset="1" stopColor="white" stopOpacity="0.15" />
                </linearGradient>
                <mask id={`journeyShadeMask-${id}`}>
                  <rect
                    x="-60"
                    width="520"
                    height="500"
                    fill={`url(#journeyShadeFade-${id})`}
                  />
                </mask>
              </g>
            )
        )}
        {/* The far range thins out into the background */}
        <linearGradient
          id="journeyFarFade"
          x1="0"
          y1="70"
          x2="0"
          y2="235"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0" stopColor="white" stopOpacity="0.95" />
          <stop offset="0.5" stopColor="white" stopOpacity="0.5" />
          <stop offset="1" stopColor="white" stopOpacity="0" />
        </linearGradient>
        <mask id="journeyBehindFront">
          <rect x="-60" y="0" width="520" height="500" fill="white" />
          <path d={MOUNTAIN.frontSilhouette} fill="black" />
        </mask>
        <mask id="journeyFarMask">
          <rect
            x="-60"
            y="0"
            width="520"
            height="500"
            fill="url(#journeyFarFade)"
          />
          <path d={MOUNTAIN.frontSilhouette} fill="black" />
        </mask>
        <filter id="journeyHaze">
          <feGaussianBlur stdDeviation="0.6" />
        </filter>
        {/* Softens shading strokes so they read as pencil, not wire */}
        <filter id="journeyInk" x="-10%" y="-10%" width="120%" height="120%">
          <feGaussianBlur stdDeviation="0.4" />
        </filter>
        <filter
          id="journeyMistBlur"
          x="-50%"
          y="-200%"
          width="200%"
          height="500%"
        >
          <feGaussianBlur stdDeviation="7" />
        </filter>
      </defs>

      {/* The unknown: a far range in the mist, behind everything */}
      <g data-unknown="range" style={{ opacity: hidden }}>
        <g opacity="0.5" mask="url(#journeyFarMask)" filter="url(#journeyHaze)">
          <path
            d={MOUNTAIN.farRange.ridge}
            stroke={color}
            strokeWidth="0.75"
            strokeLinejoin="round"
          />
          {MOUNTAIN.farRange.strokes.map((s, i) => (
            <path
              key={i}
              d={s.d}
              stroke={color}
              strokeWidth={s.width}
              strokeOpacity={s.opacity}
              strokeLinecap="round"
            />
          ))}
        </g>
        <g mask="url(#journeyBehindFront)">
          <g filter="url(#journeyMistBlur)" fill={FORWARD}>
            <ellipse
              data-mist
              cx="335"
              cy="168"
              rx="80"
              ry="12"
              opacity="0.16"
            />
            <ellipse
              data-mist
              cx="372"
              cy="132"
              rx="46"
              ry="9"
              opacity="0.12"
            />
            <ellipse
              data-mist
              cx="320"
              cy="205"
              rx="70"
              ry="11"
              opacity="0.14"
            />
          </g>
        </g>
      </g>

      {/* The low ridge the trail into the unknown walks along */}
      <g data-unknown="hill" style={{ opacity: hidden }}>
        <g>
          <path
            d={MOUNTAIN.hill.ridge}
            stroke={color}
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <g filter="url(#journeyInk)">
            {MOUNTAIN.hill.strokes.map((s, i) => (
              <path
                key={i}
                d={s.d}
                stroke={color}
                strokeWidth={s.width}
                strokeOpacity={s.opacity}
                strokeLinecap="round"
              />
            ))}
          </g>
        </g>
      </g>

      {/* The mountain: static linework, fading in a section at a time */}
      {MOUNTAIN.sections.map((s) => (
        <g key={s.id} data-section={s.id} style={{ opacity: hidden }}>
          {s.shade && (
            <g
              clipPath={`url(#journeyShade-${s.id})`}
              filter="url(#journeyInk)"
              mask={`url(#journeyShadeMask-${s.id})`}
            >
              {s.shade.strokes.map((st, i) => (
                <path
                  key={i}
                  d={st.d}
                  stroke={color}
                  strokeWidth={st.width}
                  strokeOpacity={st.opacity}
                  strokeLinecap="round"
                />
              ))}
            </g>
          )}
          <g filter="url(#journeyInk)">
            {s.strokes.map((st, i) => (
              <path
                key={i}
                d={st.d}
                stroke={color}
                strokeWidth={st.width}
                strokeOpacity={st.opacity}
                strokeLinecap="round"
              />
            ))}
          </g>
          {s.spurs.map((d) => (
            <path
              key={d}
              d={d}
              stroke={color}
              strokeWidth="1"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          ))}
          {s.ridges.map((d) => (
            <path
              key={d}
              d={d}
              stroke={color}
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          ))}
        </g>
      ))}
      <g
        data-shade="face"
        filter="url(#journeyInk)"
        clipPath="url(#journeyShadowFace)"
        mask="url(#journeyShadeMask)"
        style={{ opacity: hidden }}
      >
        {MOUNTAIN.shadowFace.strokes.map((s, i) => (
          <path
            key={i}
            d={s.d}
            stroke={color}
            strokeWidth={s.width}
            strokeOpacity={s.opacity}
            strokeLinecap="round"
          />
        ))}
      </g>
      <g
        data-shade="deep"
        filter="url(#journeyInk)"
        clipPath="url(#journeyDeepShadow)"
        mask="url(#journeyShadeMask)"
        style={{ opacity: hidden }}
      >
        {MOUNTAIN.deepShadow.strokes.map((s, i) => (
          <path
            key={i}
            d={s.d}
            stroke={color}
            strokeWidth={s.width}
            strokeOpacity={s.opacity}
            strokeLinecap="round"
          />
        ))}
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
        fontSize="16"
        fontStyle="italic"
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
          <g transform="translate(40 -2)">
            {/* Shadow side of the tent (light from the left) */}
            <path d="M0 -18L13 0H2Z" fill={color} fillOpacity="0.35" />
            <path
              d="M-14 0L0 -18L13 0M0 -18L-3 0M0 -18L2 0M-18 0H17"
              stroke={color}
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </g>
          <g transform="translate(52 7) scale(0.75)">
            <circle r="13" cy="-5" fill={FIRE} opacity="0.14" />
            <path
              d="M-7 2L7 -2M-7 -2L7 2"
              stroke={color}
              strokeWidth="1.5"
              strokeLinecap="round"
            />
            <path
              data-flame
              d="M0 -15C5 -9 6 -4 3.5 -0.5C1.5 1 -1.5 1 -3.5 -0.5C-6 -4 -4 -9 0 -15Z"
              fill={FIRE}
              style={{ transformBox: 'fill-box', transformOrigin: '50% 100%' }}
            />
            <path
              data-flame
              d="M0 -9C2.6 -6 3 -3 1.6 -0.8C0.6 0 -0.6 0 -1.6 -0.8C-3 -3 -2.4 -6 0 -9Z"
              fill={FIRE_CORE}
              style={{ transformBox: 'fill-box', transformOrigin: '50% 100%' }}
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
        <circle data-here-dot r={reduced ? 3.6 : 0} fill={HERE} />
      </g>

      {/* Legend */}
      <g fontSize="10" fontStyle="italic">
        <g data-legend="here" style={{ opacity: hidden }}>
          <circle cx="262" cy="352" r="3.6" fill={HERE} />
          <text x="270" y="355.5" fill={color}>
            Sitting here on my journey
          </text>
        </g>
        <g data-legend="forward" style={{ opacity: hidden }}>
          <circle cx="262" cy="367" r="3.6" fill={FORWARD} />
          <text x="270" y="370.5" fill={color}>
            Keep moving forward
          </text>
        </g>
      </g>
    </svg>
  )
}
