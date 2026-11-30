import { NavLink } from 'react-router-dom'
import { Icon, Popup, SemanticICONS } from 'semantic-ui-react'
import { profile } from '../data/profile'
import { isLooking } from '../features/site-mode'

type ContactLink = {
  label: string
  icon: SemanticICONS
  href: string
  internal?: boolean
}

const links: ContactLink[] = [
  { label: 'Email', icon: 'mail', href: profile.links.email },
  { label: 'LinkedIn', icon: 'linkedin', href: profile.links.linkedin },
  { label: 'GitHub', icon: 'github', href: profile.links.github },
  ...(isLooking
    ? [
        {
          label: 'Resume',
          icon: 'file alternate' as SemanticICONS,
          href: profile.links.resume,
          internal: true,
        },
      ]
    : []),
]

export function ContactInfo({ className = '' }: { className?: string }) {
  return (
    <ul className={`contactLinks ${className}`}>
      {links.map(({ label, icon, href, internal }) => {
        const content = <Icon name={icon} />
        const link = internal ? (
          <NavLink to={href} aria-label={label}>
            {content}
          </NavLink>
        ) : (
          <a
            href={href}
            aria-label={label}
            target={href.startsWith('http') ? '_blank' : undefined}
            rel="noreferrer"
          >
            {content}
          </a>
        )
        return (
          <li key={label} className="contactLink">
            <Popup
              trigger={link}
              content={label}
              position="bottom center"
              size="mini"
              inverted
            />
          </li>
        )
      })}
    </ul>
  )
}
