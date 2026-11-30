import { ReactNode } from 'react'
import { Container } from 'semantic-ui-react'
import { useSearchParams } from 'react-router-dom'
import { Projects } from './projects'
import { ExperienceList } from '../../components/experience-list'
import { isLooking } from '../../features/site-mode'
import { profile } from '../../data/profile'

type Pane = { id: string; label: string; render: () => ReactNode }

const panes: Pane[] = [
  { id: 'Experience', label: 'Experience', render: () => <ExperienceList /> },
  { id: 'Projects', label: 'Projects', render: () => <Projects /> },
  ...(isLooking
    ? [
        {
          id: 'Resume',
          label: 'Resume',
          render: () => (
            <div className="resumePane">
              <a
                className="btn btnGhost"
                href={profile.links.resumePdf}
                download
              >
                Download PDF
              </a>
              <embed
                src={profile.links.resumePdf}
                width="100%"
                height="1300px"
                type="application/pdf"
              />
            </div>
          ),
        },
      ]
    : []),
]

const tabKey = 'tab'

export function WorkHistory() {
  const [queryParams, setQueryParams] = useSearchParams()
  const active =
    panes.find((pane) => pane.id === queryParams.get(tabKey)) ?? panes[0]

  return (
    <Container className="workContent">
      <header className="pageHeader">
        <h1>Work</h1>
        <p className="lede">
          {isLooking
            ? 'Where I have been, what I built there, and the resume to go with it.'
            : 'Where I have been and some of what I built along the way.'}
        </p>
      </header>

      <div className="tabBar" role="tablist">
        {panes.map((pane) => (
          <button
            key={pane.id}
            type="button"
            role="tab"
            id={`tab-${pane.id}`}
            aria-selected={pane === active}
            aria-controls="work-panel"
            className={pane === active ? 'active' : ''}
            onClick={() =>
              setQueryParams({ [tabKey]: pane.id }, { replace: true })
            }
          >
            {pane.label}
          </button>
        ))}
      </div>
      <div role="tabpanel" id="work-panel" aria-labelledby={`tab-${active.id}`}>
        {active.render()}
      </div>
    </Container>
  )
}
