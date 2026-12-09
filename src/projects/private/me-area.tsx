// The owner-only /me page. This module (and the private registry it imports)
// is only loaded through React.lazy from pages/me, after the owner has
// signed in.

import { NavLink, useParams } from 'react-router-dom'
import { Icon } from 'semantic-ui-react'
import { ShowcaseGrid } from '../../components/showcase-card'
import { ProjectPage } from '../project-page'
import { publicProjects } from '../registry'
import { privateProjects } from './registry'

const privateSlugs = new Set(privateProjects.map((p) => p.slug))
const allProjects = [...privateProjects, ...publicProjects]

export default function MeArea() {
  const { slug } = useParams()

  if (slug) {
    return (
      <ProjectPage
        slug={slug}
        projects={allProjects}
        backTo="/me"
        backLabel="Me"
        privateSlugs={privateSlugs}
      />
    )
  }

  return (
    <div className="mePage">
      <header className="pageHeader">
        <h1>Me</h1>
        <p className="lede">
          Everything I'm hosting. Private projects only load for you; move one
          to the public registry when it's ready to share.
        </p>
        <NavLink className="btn btnGhost" to="/dashboard">
          <Icon name="dashboard" /> Dashboard
        </NavLink>{' '}
        <NavLink className="btn btnGhost" to="/hunt">
          <Icon name="map outline" /> Hunting map
        </NavLink>
      </header>

      <section className="homeSection">
        <div className="sectionHeader">
          <h2>Private</h2>
        </div>
        {privateProjects.length > 0 ? (
          <ShowcaseGrid
            projects={privateProjects}
            basePath="/me"
            privateSlugs={privateSlugs}
          />
        ) : (
          <p className="muted">Nothing private yet.</p>
        )}
      </section>

      <section className="homeSection">
        <div className="sectionHeader">
          <h2>Public</h2>
        </div>
        <ShowcaseGrid projects={publicProjects} basePath="/me" />
      </section>
    </div>
  )
}
