import { useDeferredValue, useMemo, useState } from 'react'
import { Icon } from 'semantic-ui-react'
import Fuse from 'fuse.js'
import { projects, Project } from '../../data/projects'

const fuse = new Fuse<Project>(projects, {
  keys: ['name', 'overview', 'builtWith', 'builtFor', 'workType'],
  threshold: 0.3,
  ignoreLocation: true,
})

function ProjectCard({ project }: { project: Project }) {
  return (
    <article className="projectCard">
      <header>
        <img
          className="companyMark"
          src={project.icon}
          alt={project.builtFor}
          title={project.builtFor}
        />
        <div>
          <h3>
            {project.redacted ? (
              <span className="redacted" title="Internal project name">
                <Icon name="lock" /> Internal project
              </span>
            ) : (
              project.name
            )}
          </h3>
          <span className="projectMeta">
            {project.builtFor} · {project.year.replace(/'/g, '’')} ·{' '}
            {project.workType.join(' / ')}
          </span>
        </div>
      </header>
      <p>{project.overview}</p>
      <ul className="tagList">
        {project.builtWith
          .filter((skill) => skill !== 'Other')
          .map((skill) => (
            <li key={skill}>{skill}</li>
          ))}
      </ul>
    </article>
  )
}

export function Projects() {
  const [query, setQuery] = useState('')
  const deferredQuery = useDeferredValue(query.trim())

  const results = useMemo(
    () =>
      deferredQuery
        ? fuse.search(deferredQuery).map((r) => r.item)
        : projects,
    [deferredQuery]
  )

  return (
    <div className="projects">
      <div className="projectsToolbar">
        <label className="searchBox">
          <Icon name="search" />
          <input
            type="search"
            placeholder="Search by name, tech, or company..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Search projects"
          />
        </label>
        <span className="resultCount">
          {results.length} of {projects.length} projects
        </span>
      </div>
      <p className="muted">
        Timelines overlap: I usually had more than one of these going at once.
      </p>

      {results.length > 0 ? (
        <div className="projectGrid">
          {results.map((project) => (
            <ProjectCard key={project.name} project={project} />
          ))}
        </div>
      ) : (
        <p className="emptyState">No projects match “{query}”.</p>
      )}
    </div>
  )
}
