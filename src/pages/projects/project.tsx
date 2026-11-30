import { useParams } from 'react-router-dom'
import { ProjectPage } from '../../projects/project-page'
import { publicProjects } from '../../projects/registry'

// Public project pages: /projects/<slug>. Only the public registry is
// consulted here, so private slugs are a 404.
export function PublicProject() {
  const { slug } = useParams()
  return (
    <ProjectPage
      slug={slug}
      projects={publicProjects}
      backTo="/showcase"
      backLabel="All projects"
    />
  )
}
