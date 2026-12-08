import { lazy, Suspense } from 'react'
import { SignInGate } from '../../components/sign-in-gate'

// The private registry and every private project are behind this import.
// It only runs once the owner is signed in, so signed-out visitors never
// download or execute that code.
//
// This hides code; it doesn't protect it. The site is static, so the chunk
// files still exist on GitHub Pages for anyone who finds their URLs. What IS
// protected is data fetched from Google with the owner's token (like the
// dashboard): another account only ever gets its own data. So private
// projects keep secrets in the owner's Google account, never in code. See
// src/projects/_template/index.tsx.
const MeArea = lazy(() => import('../../projects/private/me-area'))

export function MePage() {
  return (
    <SignInGate>
      <Suspense fallback={<p className="muted">Loading…</p>}>
        <MeArea />
      </Suspense>
    </SignInGate>
  )
}
