import { NavLink } from 'react-router-dom'
import { Icon } from 'semantic-ui-react'
import { isHosted, ProjectEntry } from '../projects/types'

type CardProps = {
  project: ProjectEntry
  // Where hosted projects open: '/projects' (public) or '/me'
  basePath: string
  isPrivate?: boolean
}

function CardLink({ project, basePath }: CardProps) {
  if (isHosted(project)) {
    return (
      <NavLink className="cardLink" to={`${basePath}/${project.slug}`}>
        Open <Icon name="arrow right" />
      </NavLink>
    )
  }
  return (
    <a className="cardLink" href={project.url} target="_blank" rel="noreferrer">
      {project.linkLabel ?? 'Take a look'} <Icon name="external alternate" />
    </a>
  )
}

export function ShowcaseCard(props: CardProps) {
  const { project, isPrivate } = props
  return (
    <article className="showcaseCard">
      {project.image && (
        <img className="showcaseImage" src={project.image} alt="" loading="lazy" />
      )}
      <div className="showcaseMeta">
        <span className="kindPill">
          {isPrivate ? (
            <>
              <Icon name="lock" /> Private
            </>
          ) : isHosted(project) ? (
            'On this site'
          ) : (
            'Elsewhere'
          )}
        </span>
        {project.date && <span className="showcaseDate">{project.date}</span>}
      </div>
      <h3>{project.title}</h3>
      <p>{project.description}</p>
      {project.tags && project.tags.length > 0 && (
        <ul className="tagList">
          {project.tags.map((tag) => (
            <li key={tag}>{tag}</li>
          ))}
        </ul>
      )}
      <CardLink {...props} />
    </article>
  )
}

type GridProps = {
  projects: ProjectEntry[]
  basePath: string
  privateSlugs?: Set<string>
}

export function ShowcaseGrid({ projects, basePath, privateSlugs }: GridProps) {
  return (
    <div className="showcaseGrid">
      {projects.map((project) => (
        <ShowcaseCard
          key={project.slug}
          project={project}
          basePath={basePath}
          isPrivate={privateSlugs?.has(project.slug)}
        />
      ))}
    </div>
  )
}
