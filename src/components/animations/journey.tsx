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

// Timing (ms)
const START = 300
const SECTION_GAP = 500
const SECTION_FADE = 900
const DOT_STEP = 22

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

    const sections = MOUNTAIN.sections.length
    const shadeAt = START + sections * SECTION_GAP
    const trailAt = shadeAt + 2 * SECTION_GAP + 300
    const hereAt = trailAt + trail.dots.length * DOT_STEP
    const unknownAt = hereAt + 500

    const timeline = anime.timeline({ easing: 'easeInOutSine', autoplay: true })

    MOUNTAIN.sections.forEach((s, i) => {
      timeline.add(
        {
          targets: $(`[data-section="${s.id}"]`),
          opacity: [0, 1],
          duration: SECTION_FADE,
        },
        START + i * SECTION_GAP
      )
    })
    timeline
      .add(
        { targets: $('[data-shade="face"]'), opacity: [0, 1], duration: 900 },
        shadeAt
      )
      .add(
        { targets: $('[data-shade="deep"]'), opacity: [0, 1], duration: 900 },
        shadeAt + SECTION_GAP
      )
      .add(
        {
          targets: $('[data-trail="dot"]'),
          opacity: [0, 1],
          duration: 200,
          delay: anime.stagger(DOT_STEP),
        },
        trailAt
      )

    trail.milestones.forEach((m, i) => {
      timeline.add(
        {
          targets: $(`[data-milestone="${i}"]`),
          opacity: [0, 1],
          scale: [0, 1],
          duration: 500,
          easing: 'easeOutBack',
        },
        trailAt + m.dot * DOT_STEP
      )
    })

    timeline
      .add(
        {
          targets: $('[data-here]'),
          opacity: [0, 1],
          scale: [0, 1],
          duration: 500,
          easing: 'easeOutBack',
        },
        hereAt
      )
      .add(
        {
          targets: $('[data-unknown="range"]'),
          opacity: [0, 1],
          duration: 1600,
        },
        unknownAt
      )
      .add(
        {
          targets: $('[data-unknown="dot"]'),
          opacity: [0, 1],
          duration: 300,
          delay: anime.stagger(45),
        },
        unknownAt + 300
      )
      .add(
        { targets: $('[data-unknown="mark"]'), opacity: [0, 1], duration: 800 },
        unknownAt + 300 + trail.unknownDots.length * 45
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

  const popIn = {
    opacity: hidden,
    transformBox: 'fill-box' as const,
    transformOrigin: '50% 100%',
  }

  return (
    <svg
      ref={svgRef}
      viewBox={`${VIEWBOX.x} ${VIEWBOX.y} ${VIEWBOX.width} ${VIEWBOX.height}`}
      width="100%"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label="A trail winding up a mountain past career milestones, toward an unknown range in the mist"
      style={{ maxWidth: 440, height: 'auto', overflow: 'visible' }}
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
          <rect width="400" height="500" fill="url(#journeyShadeFade)" />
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
                    width="400"
                    height="500"
                    fill={`url(#journeyShadeFade-${id})`}
                  />
                </mask>
              </g>
            )
        )}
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
        <g opacity="0.45">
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
        <g filter="url(#journeyMistBlur)" fill={color}>
          <ellipse data-mist cx="330" cy="214" rx="72" ry="11" opacity="0.14" />
          <ellipse data-mist cx="365" cy="186" rx="44" ry="8" opacity="0.12" />
          <ellipse data-mist cx="300" cy="244" rx="56" ry="9" opacity="0.1" />
        </g>
      </g>

      {/* The mountain: static linework, fading in a section at a time */}
      {MOUNTAIN.sections.map((s) => (
        <g key={s.id} data-section={s.id} style={{ opacity: hidden }}>
          {s.shade && (
            <g
              clipPath={`url(#journeyShade-${s.id})`}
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

      <g fill={color}>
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

      {/* Milestones, spaced by days elapsed */}
      {trail.milestones.map((m, i) => (
        <g key={i} transform={`translate(${m.x} ${m.y}) scale(${m.scale})`}>
          <g data-milestone={i} style={popIn}>
            <title>{`${m.label}, ${monthYear(m.date)}`}</title>
            <rect x="-6" y="-18" width="18" height="22" fill="transparent" />
            <path
              d="M0 0V-15"
              stroke={color}
              strokeWidth="1.5"
              strokeLinecap="round"
            />
            <path d="M0 -15L9 -12L0 -9Z" fill={color} />
            <circle r="1.8" fill={color} />
          </g>
        </g>
      ))}

      {/* You are here */}
      <g transform={`translate(${trail.here.x} ${trail.here.y})`}>
        <circle
          data-here-ring
          r="3"
          stroke={color}
          strokeWidth="1"
          opacity="0"
        />
        <g data-here style={{ ...popIn, transformOrigin: '50% 50%' }}>
          <title>{`You are here: ${profile.current.company}, today`}</title>
          <circle r="9" fill="transparent" />
          <circle r="3.2" fill={color} />
          <text
            x="-5"
            y="14"
            textAnchor="end"
            fill={color}
            fontSize="9"
            fontStyle="italic"
          >
            you are here
          </text>
        </g>
      </g>
    </svg>
  )
}
