import { StrictMode } from 'react'
import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { MePage } from './me'
import { useGoogleAuth } from '../../features/google_auth_context'

jest.mock('../../features/google_auth_context', () => ({
  useGoogleAuth: jest.fn(),
}))

const mockAuth = (isAuthenticated: boolean) =>
  (useGoogleAuth as jest.Mock).mockReturnValue({
    authState: { isAuthenticated, isValidating: false, error: null },
    login: jest.fn(),
  })

// StrictMode like src/index.tsx, so effects run twice as they do in dev
const renderAt = (path: string) =>
  render(
    <StrictMode>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/me" element={<MePage />} />
          <Route path="/me/:slug" element={<MePage />} />
        </Routes>
      </MemoryRouter>
    </StrictMode>
  )

test('signed out: shows the sign-in gate and no private projects', () => {
  mockAuth(false)
  renderAt('/me/template')
  expect(screen.getByRole('heading', { name: 'Private' })).toBeInTheDocument()
  expect(screen.queryByText('Project template')).not.toBeInTheDocument()
})

test('signed in: lists private and public projects', async () => {
  mockAuth(true)
  renderAt('/me')
  expect(await screen.findByText('Project template')).toBeInTheDocument()
  expect(screen.getByText('The trail map')).toBeInTheDocument()
})

test('signed in: opens a private project inside the shared frame', async () => {
  mockAuth(true)
  renderAt('/me/template')
  expect(
    await screen.findByRole('heading', { name: 'Project template' })
  ).toBeInTheDocument()
  // Content from the lazily loaded project, and the outline built from it
  expect(
    await screen.findByRole('heading', { name: 'What it is' })
  ).toBeInTheDocument()
  expect(screen.getByRole('navigation', { name: 'On this page' })).toBeInTheDocument()
})
