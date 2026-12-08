import { createBrowserRouter } from 'react-router-dom'

import Skills from './pages/skills/skills'
import { About } from './pages/about/about'
import App from './app'
import { Home } from './pages/home/home'
import { Playground } from './pages/playground/playground'
import { NavbarItem } from './components/navigation/sidebar'
import { config } from './config'
import { WorkHistory } from './pages/work/work'
import { NotFound } from './components/404'
import { DashboardPage } from './pages/dashboard/dashboard'
import { Showcase } from './pages/showcase/showcase'
import { SiteMode, siteMode } from './features/site-mode'
import { PublicProject } from './pages/projects/project'
import { MePage } from './pages/me/me'
import { HuntRoute } from './hunt'

const routeDefinitions = [
  {
    to: '/',
    label: 'Home',
    icon: 'home',
  },
  {
    to: '/showcase',
    label: 'Showcase',
    icon: 'star',
  },
  {
    to: '/work',
    label: 'Work',
    icon: 'wrench',
    enabled: true,
  },
  {
    to: '/skills',
    label: 'Skills',
    icon: 'sliders',
    modes: [SiteMode.Looking],
  },
  {
    to: '/about',
    label: 'About',
    icon: 'info',
  },
  {
    to: '/playground',
    label: 'Playground',
    icon: 'fly',
    enabled: false,
  },
] as NavbarItem[]

// Every page stays reachable by URL in both modes; the mode only decides
// what shows up in the nav.
export const routes = routeDefinitions.filter(
  (route) =>
    (route.enabled !== false || config.nav.showAllRoutes) &&
    (!route.modes || route.modes.includes(siteMode))
)

const childrenRoutes = (prefix = '') => [
  {
    path: `${prefix}/`,
    element: (
      <>
        <title>LG - Home</title>
        <Home />
      </>
    ),
  },
  {
    path: `${prefix}/skills`,
    element: (
      <>
        <title>LG - Skills</title>
        <Skills />
      </>
    ),
  },
  {
    path: `${prefix}/showcase`,
    element: (
      <>
        <title>LG - Showcase</title>
        <Showcase />
      </>
    ),
  },
  {
    path: `${prefix}/projects/:slug`,
    element: (
      <>
        <title>LG - Project</title>
        <PublicProject />
      </>
    ),
  },
  {
    path: `${prefix}/me`,
    element: (
      <>
        <title>LG - Me</title>
        <MePage />
      </>
    ),
  },
  {
    path: `${prefix}/me/:slug`,
    element: (
      <>
        <title>LG - Me</title>
        <MePage />
      </>
    ),
  },
  {
    path: `${prefix}/work`,
    element: (
      <>
        <title>LG - Work</title>
        <WorkHistory />
      </>
    ),
  },
  {
    path: `${prefix}/about`,
    element: (
      <>
        <title>LG - About</title>
        <About />
      </>
    ),
  },
  {
    path: `${prefix}/playground`,
    element: (
      <>
        <title>LG - Playground</title>
        <Playground />
      </>
    ),
  },
  {
    path: `${prefix}/dashboard`,
    element: (
      <>
        <title>LG - Dashboard</title>
        <DashboardPage />
      </>
    ),
  },
]

export const router = createBrowserRouter([
  // The private hunting map is full screen, outside the site layout
  {
    path: '/hunt',
    element: (
      <>
        <title>Ridgeline</title>
        <HuntRoute />
      </>
    ),
  },
  {
    path: '*',
    element: (
      <App>
        <NotFound />
      </App>
    ),
  },
  {
    path: '/',
    element: <App />,
    children: [...childrenRoutes()],
  },
])
