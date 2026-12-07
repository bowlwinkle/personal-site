import { useState } from 'react'
import { NavLink } from 'react-router-dom'
import { Icon } from 'semantic-ui-react'
import { ContactInfo } from '../../components/contact'
import { Journey } from '../../components/animations/journey'
import {
  HeroSky,
  SkyStage,
  initialSkyStage,
} from '../../components/animations/journey-sky'
import { Media } from '../../components/media'
import { ExperienceList } from '../../components/experience-list'
import { ShowcaseGrid } from '../../components/showcase-card'
import { careerStats, profile } from '../../data/profile'
import { projects } from '../../data/projects'
import { publicProjects } from '../../projects/registry'
import { isLooking } from '../../features/site-mode'

function LookingIntro() {
  const { total, ic, manager } = careerStats()
  return (
    <>
      <span className="eyebrow">
        <span className="liveDot" aria-hidden /> Open to new roles
      </span>
      <h1>{profile.name}</h1>
      <p className="tagline">
        Full stack engineer &amp; former engineering manager.
      </p>
      <p className="lede">
        I love to build and fix things. I've spent {total} years building web
        platforms and internal tools: {ic} as an engineer at Intel and Nike and{' '}
        {manager} leading a team at Nike. Today I'm at {profile.current.company}{' '}
        and open to what's next.
      </p>
      <div className="heroActions">
        <NavLink className="btn btnPrimary" to={profile.links.resume}>
          <Icon name="file alternate outline" /> View resume
        </NavLink>
        <a className="btn btnGhost" href={profile.links.email}>
          <Icon name="mail outline" /> Get in touch
        </a>
      </div>
    </>
  )
}

function EmployedIntro() {
  return (
    <>
      <span className="eyebrow">
        <span className="liveDot" aria-hidden /> Currently at{' '}
        {profile.current.company}
      </span>
      <h1>{profile.name}</h1>
      <p className="tagline">I love to build and fix things.</p>
      <p className="lede">
        Lead software engineer, dad, skier, and shop tinkerer in{' '}
        {profile.location}. This is where I keep the things I've built and the
        stuff I think is cool.
      </p>
      <div className="heroActions">
        <NavLink className="btn btnPrimary" to="/showcase">
          <Icon name="star outline" /> See what I'm into
        </NavLink>
        <NavLink className="btn btnGhost" to="/about">
          <Icon name="user outline" /> About me
        </NavLink>
      </div>
    </>
  )
}

function Stats() {
  const { total, ic, manager } = careerStats()
  const stats = [
    { value: total, label: 'Years in tech' },
    { value: ic, label: 'Years as an engineer' },
    { value: manager, label: 'Years managing' },
    { value: projects.length, label: 'Shipped projects' },
  ]
  return (
    <dl className="statRow">
      {stats.map(({ value, label }) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  )
}

export function Home() {
  // The haze across the hero follows the Journey intro
  const [skyStage, setSkyStage] = useState<SkyStage>(initialSkyStage)
  return (
    <div className="home">
      <section className="hero">
        <HeroSky stage={skyStage} />
        <div className="heroText">
          {isLooking ? <LookingIntro /> : <EmployedIntro />}
          <ContactInfo />
        </div>
        <Media greaterThanOrEqual="tablet" className="heroArt">
          <Journey onStage={setSkyStage} />
        </Media>
      </section>

      {isLooking ? (
        <>
          <Stats />
          <section className="homeSection">
            <div className="sectionHeader">
              <h2>Where I've worked</h2>
              <NavLink to="/work">
                Full experience <Icon name="arrow right" />
              </NavLink>
            </div>
            <ExperienceList compact />
          </section>
        </>
      ) : (
        <section className="homeSection">
          <div className="sectionHeader">
            <h2>Things I think are cool</h2>
            {publicProjects.length > 3 && (
              <NavLink to="/showcase">
                See all {publicProjects.length} <Icon name="arrow right" />
              </NavLink>
            )}
          </div>
          <ShowcaseGrid
            projects={publicProjects.slice(0, 3)}
            basePath="/projects"
          />
        </section>
      )}
    </div>
  )
}
