import { CSSProperties, useEffect, useRef, useState } from 'react'
import anime from 'animejs'
import { useInView } from 'react-intersection-observer'

// Where the Journey intro is, so the sky can follow it:
// intro  - mountains and trail drawing in, no haze yet
// ahead  - the way ahead appears: the haze rolls in
// cycle  - intro done: the day-to-night time-lapse runs
// still  - reduced motion: haze in place, daytime, nothing moves
export type SkyStage = 'intro' | 'ahead' | 'cycle' | 'still'

export const prefersReducedMotion = () =>
  typeof window !== 'undefined' &&
  !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

export const initialSkyStage = (): SkyStage =>
  prefersReducedMotion() ? 'still' : 'intro'

// One full day -> dusk -> night -> dawn -> day, in ms
const CYCLE_MS = 90000

// Soft blurred bands of haze drifting across the whole hero, left to right,
// in front of everything. They gather at the height of the peaks (about
// 24-38% down the haze area, the far ridge near 47%) so they pass over the
// mountains. No outlines: weather in a pen sketch, not drawn clouds.
// top/height/width: % of the haze area; dur: seconds to cross;
// offset: how far through its first crossing a band starts (0..1)
type Band = {
  top: number
  height: number
  width: number
  opacity: number
  blur: number
  dur: number
  offset: number
}
const BANDS: Band[] = [
  // High, above the summits
  {
    top: 8,
    height: 12,
    width: 44,
    opacity: 0.05,
    blur: 22,
    dur: 120,
    offset: 0.45,
  },
  {
    top: 17,
    height: 10,
    width: 40,
    opacity: 0.07,
    blur: 18,
    dur: 90,
    offset: 0.15,
  },
  // Across the peaks
  {
    top: 23,
    height: 9,
    width: 32,
    opacity: 0.09,
    blur: 14,
    dur: 75,
    offset: 0.6,
  },
  {
    top: 29,
    height: 8,
    width: 36,
    opacity: 0.08,
    blur: 14,
    dur: 100,
    offset: 0.85,
  },
  {
    top: 34,
    height: 7,
    width: 28,
    opacity: 0.09,
    blur: 12,
    dur: 65,
    offset: 0.35,
  },
  // Low, along the far ridge
  {
    top: 41,
    height: 7,
    width: 34,
    opacity: 0.07,
    blur: 12,
    dur: 85,
    offset: 0.05,
  },
]

const smoothstep = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

// Progress 0..1 through the day, as --tl-night (0 = day, 1 = night) on the
// hero section. The art and the haze both read it, so they stay in step.
function setNight(el: HTMLElement, p: number) {
  const night = smoothstep(0.38, 0.5, p) * (1 - smoothstep(0.66, 0.78, p))
  el.style.setProperty('--tl-night', night.toFixed(3))
}

// Haze across the whole hero, plus the day-to-night clock. Place it as a
// direct child of the hero section: the clock writes its variables on the
// parent element.
export function HeroSky({ stage }: { stage: SkyStage }) {
  const elRef = useRef<HTMLDivElement | null>(null)
  const { ref: inViewRef, inView } = useInView()
  const [tabShown, setTabShown] = useState(
    () => typeof document === 'undefined' || !document.hidden
  )
  useEffect(() => {
    const onChange = () => setTabShown(!document.hidden)
    document.addEventListener('visibilitychange', onChange)
    return () => document.removeEventListener('visibilitychange', onChange)
  }, [])
  const active = inView && tabShown
  const clockRef = useRef<anime.AnimeInstance | null>(null)

  useEffect(() => {
    const section = elRef.current?.parentElement
    if (!section) return
    if (stage !== 'cycle') {
      setNight(section, 0)
      return
    }
    const clock = { p: 0 }
    const run = anime({
      targets: clock,
      p: [0, 1],
      duration: CYCLE_MS,
      easing: 'linear',
      loop: true,
      update: () => setNight(section, clock.p),
    })
    clockRef.current = run
    return () => {
      run.pause()
      clockRef.current = null
      setNight(section, 0)
    }
  }, [stage])

  useEffect(() => {
    const run = clockRef.current
    if (!run) return
    if (active) run.play()
    else run.pause()
  }, [active, stage])

  const shown = stage !== 'intro'
  return (
    <div
      ref={(el) => {
        elRef.current = el
        inViewRef(el)
      }}
      className={[
        'heroHaze',
        shown ? 'isIn' : '',
        stage === 'still' ? 'isStill' : '',
        active ? '' : 'isPaused',
      ].join(' ')}
      aria-hidden
    >
      {BANDS.map((b, i) => (
        <div
          key={i}
          className="heroHazeBand"
          style={
            {
              top: `${b.top}%`,
              height: `${b.height}%`,
              animationDuration: `${b.dur}s`,
              // Negative delay: each band starts partway across
              animationDelay: `${-b.offset * b.dur}s`,
              '--still-x': `${b.offset * 140 - 45}%`,
            } as CSSProperties
          }
        >
          <div
            className="heroHazePatch"
            style={{
              width: `${b.width}%`,
              opacity: b.opacity,
              filter: `blur(${b.blur}px)`,
            }}
          />
        </div>
      ))}
    </div>
  )
}
