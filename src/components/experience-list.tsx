import { TimeLineData, WorkExperience } from '../pages/work/timelineData'

function CompanyMark({ job }: { job: WorkExperience }) {
  if (job.logo) {
    return <img className="companyMark" src={job.logo} alt={job.company} />
  }
  const initials = job.company
    .split(/\s+/)
    .map((word) => word[0])
    .join('')
    .slice(0, 2)
  return (
    <span className="companyMark companyInitials" aria-hidden>
      {initials}
    </span>
  )
}

function dateRange({ startDate, endDate }: WorkExperience) {
  return startDate ? `${startDate} – ${endDate}` : endDate
}

type ExperienceListProps = {
  // Compact hides the bullet details (used on the home page)
  compact?: boolean
}

export function ExperienceList({ compact = false }: ExperienceListProps) {
  return (
    <ol className={`experienceList ${compact ? 'compact' : ''}`}>
      {TimeLineData.map((job) => (
        <li
          key={`${job.company}-${job.title}-${job.startDate}`}
          className={job.current ? 'current' : ''}
        >
          <CompanyMark job={job} />
          <div className="experienceBody">
            <div className="experienceHeader">
              <h3>{job.title || job.company}</h3>
              <span className="experienceDates">
                {job.current && <span className="liveDot" aria-hidden />}
                {dateRange(job)}
              </span>
            </div>
            {job.title && <div className="experienceCompany">{job.company}</div>}
            {!compact && (job.summary || job.highlights.length > 0) && (
              <div className="experienceDetails">
                {job.summary && <p>{job.summary}</p>}
                {job.highlights.length > 0 && (
                  <ul>
                    {job.highlights.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>
        </li>
      ))}
    </ol>
  )
}
