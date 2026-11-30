import { ComponentType } from 'react'

// A hosted project. Two registries list them:
//   - registry.ts          public: shown on the site and at /projects/<slug>
//   - private/registry.ts  private: only loaded after the owner signs in,
//                          shown at /me/<slug>
// Making a project public = moving its entry from the private registry to the
// public one. Nothing else changes.

export type ProjectMeta = {
  slug: string // URL segment and folder name: src/projects/<slug>/
  title: string
  description: string // one or two sentences for the card
  tags?: string[]
  date?: string // free-form, e.g. 'Nov 2026'
  image?: string
}

// A page hosted on this site. `load` must be a dynamic import so each project
// becomes its own chunk that is only fetched when someone opens it.
export type HostedProject = ProjectMeta & {
  load: () => Promise<{ default: ComponentType }>
}

// A card that points somewhere else (a GitHub repo, a video, a write-up).
export type LinkedProject = ProjectMeta & {
  url: string
  linkLabel?: string
}

export type ProjectEntry = HostedProject | LinkedProject

export function isHosted(entry: ProjectEntry): entry is HostedProject {
  return 'load' in entry
}
