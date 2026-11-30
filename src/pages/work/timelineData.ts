import NikeLogo from '../../assets/company-logos/nike.png'
import IntelLogo from '../../assets/company-logos/intel.png'
import { profile } from '../../data/profile'

export type WorkExperience = {
  logo?: string
  company: string
  // Optional: when empty, only the company name is shown
  title?: string
  current?: boolean
  startDate: string
  endDate: string
  summary?: string
  highlights: string[]
}

export const TimeLineData: Array<WorkExperience> = [
  {
    company: profile.current.company,
    title: profile.current.title,
    current: true,
    startDate: profile.current.startDate,
    endDate: 'Present',
    highlights: [],
  },
  {
    logo: NikeLogo,
    company: 'Nike',
    title: 'Software Engineering Manager',
    startDate: 'May 2021',
    endDate: 'March 2024',
    highlights: [
      'Managed a team of 4 engineers.',
      'Led cross-functional engagements.',
      'Collaborated with designers, engineers, teams, product, and program.',
      'Developed the engineering roadmap as well as team tasks.',
    ],
  },
  {
    logo: NikeLogo,
    company: 'Nike',
    title: 'Senior Software Engineer III',
    startDate: 'May 2019',
    endDate: 'March 2021',
    highlights: [
      'Built an internal AWS-style platform for internal offerings for engineers to leverage.',
      'Worked on greenfield projects from design to production.',
      'Developed and maintained 5 internal platforms.',
    ],
  },
  {
    logo: IntelLogo,
    company: 'Intel',
    title: 'Senior Software Engineer II',
    startDate: 'March 2016',
    endDate: 'May 2019',
    highlights: [
      'Directed Acyclic Graph (DAG) scheduler leveraging gRPC for communication, accessed by either API or UI.',
      "Designed a UI to manage a server rack's physical resources based on workload requirements for compute, storage, and memory.",
    ],
  },
  {
    logo: IntelLogo,
    company: 'Intel',
    title: 'Software Engineer',
    startDate: 'July 2011',
    endDate: 'March 2016',
    summary:
      'Focused on test automation, validating wireless standards/protocols, wireless certifications, and the automation tools team.',
    highlights: [
      'Worked on internal testing IDE and reporting tools.',
      'Wrapped native Intel wireless libraries using C# .NET for automated testing.',
      'Customer engagements to help leverage wireless features, along with OS integration: Microsoft, HP, Panasonic, and ActionTec.',
    ],
  },
]
