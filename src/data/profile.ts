// Single source of truth for who I am and where I'm at.
// Update `current` when anything changes and the whole site follows.

export const profile = {
  name: 'Lucas Gansberg',
  headline: 'Full Stack Engineer',
  location: 'Central Oregon',
  current: {
    company: 'Les Schwab',
    // Leave title empty to show only the company name.
    title: 'Lead Software Engineer, Research Architecture & Development',
    startDate: 'February 2025',
    url: 'https://www.lesschwab.com',
  },
  links: {
    email: 'mailto:lucas.gansberg@gmail.com',
    linkedin: 'https://www.linkedin.com/in/lucas-gansberg/',
    github: 'https://github.com/bowlwinkle',
    resume: '/work?tab=Resume',
    resumePdf: '/LucasGansbergResume.pdf',
  },
}

const joinedIndustry = new Date('2011-06-18T00:00:00')
const managerStart = new Date('2021-05-01T00:00:00')
const managerEnd = new Date('2024-03-01T00:00:00')

const YEAR_MS = 365.25 * 24 * 60 * 60 * 1000

export function careerStats() {
  const total = Math.floor((Date.now() - joinedIndustry.getTime()) / YEAR_MS)
  // A finished span, so round (May '21 – Mar '24 reads as 3 years)
  const manager = Math.round(
    (managerEnd.getTime() - managerStart.getTime()) / YEAR_MS
  )
  return { total, manager, ic: total - manager }
}
