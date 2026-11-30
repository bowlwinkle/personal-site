import { useState } from 'react'
import { Icon } from 'semantic-ui-react'
import { Map } from '../../components/animations/map'
import { Section } from '../template/project-frame'

export default function TrailMap() {
  // Changing the key remounts the map, which replays its animation
  const [run, setRun] = useState(0)

  return (
    <>
      <Section title="The map">
        <div className="trailMapStage">
          <Map key={run} />
        </div>
        <button
          type="button"
          className="btn btnGhost"
          onClick={() => setRun((n) => n + 1)}
        >
          <Icon name="redo" /> Replay
        </button>
      </Section>

      <Section title="How it's built">
        <p>
          The whole thing is one hand-drawn SVG: a start ring, two dashed trail
          segments, a mountain with a few birds, and an X at the finish.
        </p>
        <ul>
          <li>
            <a href="https://animejs.com/" target="_blank" rel="noreferrer">
              anime.js
            </a>{' '}
            runs a timeline: the ring bounces in, each trail segment draws
            itself, and the mountain fades in between them.
          </li>
          <li>
            Each trail segment is drawn by animating the stroke offset of a
            mask over the dashed path, so the dashes appear in order.
          </li>
          <li>
            It picks up its colors from the theme you choose in the top right.
            Try switching themes and replaying.
          </li>
        </ul>
      </Section>
    </>
  )
}
