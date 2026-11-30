import {
  createContext,
  ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react'
import { NavLink } from 'react-router-dom'
import { Icon } from 'semantic-ui-react'
import { ProjectMeta } from '../types'

// ---------- Outline ----------

type OutlineItem = { id: string; title: string }
type OutlineContextValue = {
  register: (item: OutlineItem) => () => void
}

const OutlineContext = createContext<OutlineContextValue | null>(null)

const slugify = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')

/**
 * A titled block of project content. Every Section shows up in the outline
 * beside the content, in the order they render. Content inside is anything.
 */
export function Section({
  title,
  id,
  children,
}: {
  title: string
  id?: string
  children: ReactNode
}) {
  const outline = useContext(OutlineContext)
  const sectionId = id ?? slugify(title)

  useEffect(
    () => outline?.register({ id: sectionId, title }),
    [outline, sectionId, title]
  )

  return (
    <section id={sectionId} className="projectSection">
      <h2>{title}</h2>
      {children}
    </section>
  )
}

// ---------- Frame ----------

type ProjectFrameProps = {
  meta: ProjectMeta
  backTo: string
  backLabel: string
  isPrivate?: boolean
  children: ReactNode
}

/**
 * The consistent shell around every hosted project: back link, title,
 * description, tags, and an outline built from the project's Sections.
 */
export function ProjectFrame({
  meta,
  backTo,
  backLabel,
  isPrivate = false,
  children,
}: ProjectFrameProps) {
  const [outline, setOutline] = useState<OutlineItem[]>([])

  const register = useCallback((item: OutlineItem) => {
    setOutline((items) =>
      items.some((i) => i.id === item.id) ? items : [...items, item]
    )
    return () => setOutline((items) => items.filter((i) => i.id !== item.id))
  }, [])

  // Must be stable: Sections re-register whenever this value changes, and a
  // new object each render would loop forever (register -> render -> new
  // value -> re-register).
  const outlineContext = useMemo(() => ({ register }), [register])

  return (
    <OutlineContext.Provider value={outlineContext}>
      <article className="projectFrame">
        <NavLink to={backTo} className="backLink">
          <Icon name="arrow left" /> {backLabel}
        </NavLink>

        <header className="projectHeader">
          <div className="projectHeaderMeta">
            {isPrivate && (
              <span className="privatePill">
                <Icon name="lock" /> Private
              </span>
            )}
            {meta.date && <span className="muted">{meta.date}</span>}
          </div>
          <h1>{meta.title}</h1>
          <p className="lede">{meta.description}</p>
          {meta.tags && meta.tags.length > 0 && (
            <ul className="tagList">
              {meta.tags.map((tag) => (
                <li key={tag}>{tag}</li>
              ))}
            </ul>
          )}
        </header>

        <div className={`projectBody ${outline.length > 1 ? 'withOutline' : ''}`}>
          {outline.length > 1 && (
            <nav className="projectOutline" aria-label="On this page">
              <span className="outlineLabel">On this page</span>
              <ol>
                {outline.map((item) => (
                  <li key={item.id}>
                    <a href={`#${item.id}`}>{item.title}</a>
                  </li>
                ))}
              </ol>
            </nav>
          )}
          <div className="projectContent">{children}</div>
        </div>
      </article>
    </OutlineContext.Provider>
  )
}
