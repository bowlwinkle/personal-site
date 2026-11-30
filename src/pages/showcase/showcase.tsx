import { ShowcaseGrid } from '../../components/showcase-card'
import { publicProjects } from '../../projects/registry'

export function Showcase() {
  return (
    <div className="showcasePage">
      <header className="pageHeader">
        <h1>Things I think are cool</h1>
        <p className="lede">
          Stuff I've built, setups I keep coming back to, and whatever else has
          caught my attention lately.
        </p>
      </header>
      <ShowcaseGrid projects={publicProjects} basePath="/projects" />
    </div>
  )
}
