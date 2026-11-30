import { NavLink } from 'react-router-dom'
import { isLooking } from '../features/site-mode'
import { careerStats, profile } from './profile'

export function AboutContent() {
  const { total, ic, manager } = careerStats()
  return (
    <>
      <p>
        I'm Lucas and I've been in the tech industry for <b>{total}</b> years
        and counting: <b>{ic}</b> as an individual contributor and <b>{manager}</b>{' '}
        as an engineering manager, at Intel and Nike. These days I'm building
        at <b>{profile.current.company}</b>.
      </p>
      {isLooking ? (
        <p>
          Check out my <NavLink to="/work?tab=Resume">resume</NavLink>, my{' '}
          <NavLink to="/skills">skills</NavLink>, and a little bit about me!
        </p>
      ) : (
        <p>
          This site is where I share the things I've built and the stuff I
          think is cool. Take a look at the{' '}
          <NavLink to="/showcase">showcase</NavLink>.
        </p>
      )}
      <p>
        During the summer of 2023, my daughter was born! I finally see what
        every parent has told me before... yada yada yada, <b>"you'll see"</b>.
        I see and love her so much!
      </p>
      <p>
        After plenty of moves, my family and I made it to Central Oregon, where
        I joined {profile.current.company}.
      </p>
      <p>
        Born in southern Oregon, attended Oregon Institute of Technology,
        obtained my B.S. in Software Engineering, before I relocated to Portland
        Oregon to work for my first company, Intel.
      </p>
      <p>
        I love hanging out with my family, skiing, being outside, and tinkering
        on something in the shop.
      </p>
    </>
  )
}
