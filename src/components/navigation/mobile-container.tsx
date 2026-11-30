import { Sidebar, Menu, Container, Icon } from 'semantic-ui-react'
import { Media } from '../media'
import { Key, ReactNode, useMemo, useState } from 'react'
import { NavbarItem } from './sidebar'
import { NavLink, useLocation } from 'react-router-dom'
import { LGSVG } from '../logo'
import { ThemeSelector } from '../theme-selector'

type MobileContainerProps = {
  routes: NavbarItem[]
  children?: ReactNode
}

export function MobileContainer({ children, routes }: MobileContainerProps) {
  const [sideBarOpen, toggleSidebar] = useState(false)
  const path = useLocation().pathname.replace('/', '')

  const menuItems = useMemo(
    () =>
      routes.map((route: NavbarItem) => (
        <Menu.Item
          as={NavLink}
          to={route.to}
          key={route.to as Key}
          onClick={() => toggleSidebar(false)}
        >
          {route.label}
        </Menu.Item>
      )),
    routes
  )

  return (
    <Media at="mobile" style={{ position: 'relative' }}>
      <Sidebar.Pushable style={{ minHeight: '100vh' }}>
        <Sidebar
          id="nav"
          as={Menu}
          animation="overlay"
          inverted
          onHide={() => toggleSidebar(false)}
          vertical
          visible={sideBarOpen}
        >
          {menuItems}
          <Menu.Item>
            <ThemeSelector />
          </Menu.Item>
        </Sidebar>

        <Sidebar.Pusher dimmed={sideBarOpen}>
          <header className="mobileHeader">
            <NavLink to="/" aria-label="Home" className="logoPNG">
              <LGSVG className={path} />
            </NavLink>
            <button
              type="button"
              className="menuToggle"
              aria-label="Open menu"
              onClick={() => toggleSidebar(true)}
            >
              <Icon name="sidebar" size="large" />
            </button>
          </header>
          <Container className="mobileContainer fadeIn">
            <div className="pageContent">{children}</div>
          </Container>
        </Sidebar.Pusher>
      </Sidebar.Pushable>
    </Media>
  )
}
