import { ComponentType, lazy, LazyExoticComponent, Suspense } from 'react'
import { NotFound } from '../components/404'
import { ProjectFrame } from './template/project-frame'
import { HostedProject, isHosted, ProjectEntry } from './types'

// One lazy component per project, created the first time it's opened
const lazyCache = new Map<string, LazyExoticComponent<ComponentType>>()

function lazyProject(project: HostedProject) {
  let component = lazyCache.get(project.slug)
  if (!component) {
    component = lazy(project.load)
    lazyCache.set(project.slug, component)
  }
  return component
}

type ProjectPageProps = {
  slug: string | undefined
  projects: ProjectEntry[]
  backTo: string
  backLabel: string
  privateSlugs?: Set<string>
}

export function ProjectPage({
  slug,
  projects,
  backTo,
  backLabel,
  privateSlugs,
}: ProjectPageProps) {
  const project = projects.find((p) => p.slug === slug)
  if (!project || !isHosted(project)) return <NotFound />

  const Content = lazyProject(project)
  return (
    <ProjectFrame
      key={project.slug} // fresh outline per project
      meta={project}
      backTo={backTo}
      backLabel={backLabel}
      isPrivate={privateSlugs?.has(project.slug)}
    >
      <Suspense fallback={<p className="muted">Loading…</p>}>
        <Content />
      </Suspense>
    </ProjectFrame>
  )
}
