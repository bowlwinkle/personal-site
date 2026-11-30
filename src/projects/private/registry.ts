// PRIVATE projects: only visible at /me after the owner signs in.
//
// This file is itself loaded with a dynamic import() from the signed-in
// /me page, so neither these entries nor the projects they load are
// part of the main bundle. Never import it statically from shared code.
//
// New projects start here (the `host-project` skill adds them). To make one
// public, move its entry to ../registry.ts.

import { ProjectEntry } from '../types'

export const privateProjects: ProjectEntry[] = [
  {
    slug: 'template',
    title: 'Project template',
    description:
      'The starter every new project is copied from. Open it to see the shared layout: header, outline, and a free-form content area.',
    tags: ['Template'],
    load: () => import('../_template'),
  },
]
