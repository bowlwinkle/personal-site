import { ReactElement, ReactNode } from 'react'
import { Container } from 'semantic-ui-react'
import { NavLink, useLocation } from 'react-router-dom'
import { Media } from '../media'
import { NavbarItem } from './sidebar'
import { LGSVG } from '../logo'
import { ThemeSelector } from '../theme-selector'

type DesktopContainerProps = {
  routes: NavbarItem[]
  children?: ReactNode
}

export function DesktopContainer({
  routes,
  children,
}: DesktopContainerProps): ReactElement {
  const path = useLocation().pathname.replace('/', '')

  return (
    <Media greaterThan="mobile">
      <header id="nav" className="desktopNav">
        <Container className="desktopNavInner">
          <NavLink to="/" className="logoPNG" aria-label="Home">
            <LGSVG className={path} />
          </NavLink>
          <nav className="navLinks">
            {routes.map((route) => (
              <NavLink key={String(route.to)} to={route.to} end={route.to === '/'}>
                {route.label}
              </NavLink>
            ))}
          </nav>
          <ThemeSelector />
        </Container>
      </header>
      <Container className="fadeIn">
        <div className="pageContent">{children}</div>
      </Container>
    </Media>
  )
}
