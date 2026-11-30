// PUBLIC projects: shown on the site (home + /showcase) and served at
// /projects/<slug>. Order here is the order on the site.
//
// Only list a project here once it's meant to be public. New projects start
// in ./private/registry.ts, and anything listed there is never imported
// unless the owner is signed in.
//
// Each `load` must stay a dynamic import(), so the project's code is a
// separate chunk fetched only when someone opens it.

import { ProjectEntry } from './types'

export const publicProjects: ProjectEntry[] = [
  {
    slug: 'trail-map',
    title: 'The trail map',
    description:
      'The hand-drawn SVG trail from the home page, on its own page: anime.js draws it step by step in whatever theme you pick.',
    tags: ['SVG', 'anime.js'],
    load: () => import('./trail-map'),
  },
  {
    slug: 'mimic',
    title: 'mimic',
    description:
      'Describe your data once and get a fake REST API, fixture files, or a seeded backend. Imports OpenAPI, JSON Schema, or zod, and picks realistic values from field names.',
    tags: ['Node', 'CLI', 'Mock data'],
    url: 'https://github.com/bowlwinkle/mimic',
    linkLabel: 'mimic on GitHub',
  },
  {
    slug: 'github-accounts',
    title: 'Two GitHub accounts, one machine',
    description:
      'Work and personal GitHub on the same laptop without pushing with the wrong key or committing as the wrong person.',
    tags: ['git', 'SSH'],
    load: () => import('./github-accounts'),
  },
  {
    slug: 'machine-bootstrap',
    title: 'A new machine in one command',
    description:
      'A re-runnable bootstrap script that sets up macOS, Ubuntu, or WSL: packages, shell, Node, dotfiles, SSH, and repos.',
    tags: ['bash', 'dotfiles'],
    load: () => import('./machine-bootstrap'),
  },
  {
    slug: 'agent-config',
    title: 'One brain for every coding agent',
    description:
      'Keep Claude Code and Codex on the same instructions and skills by writing them once and linking them everywhere.',
    tags: ['Claude Code', 'Codex', 'Skills'],
    load: () => import('./agent-config'),
  },
  {
    slug: 'this-site',
    title: 'This site',
    description:
      'A React + TypeScript playground that doubles as my corner of the internet, with nine color themes and a mode for when I am (or am not) looking for work.',
    tags: ['React', 'TypeScript', 'GitHub Pages'],
    url: 'https://github.com/bowlwinkle/personal-site',
    linkLabel: 'Source on GitHub',
  },
]
