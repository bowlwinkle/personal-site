import { lazy, Suspense } from 'react'
import { SignInGate } from '../components/sign-in-gate'
import { config } from '../config'
import { GoogleAuthProvider } from '../features/google_auth_context'
import { setLocalOnly } from './data/drive-sync'

// /hunt: the private hunting map ("Ridgeline").
//
// It renders full screen, outside the site's nav layout, so it has its own
// GoogleAuthProvider. Like private projects, the app code (and MapLibre) is
// behind a dynamic import that only runs after the owner signs in. Your data
// lives in your Google Drive app folder and on this device, never in the code.
//
// The sign-in is remembered on the device, so the map also opens with no
// signal; Drive sync waits until you're back online.
const HuntApp = lazy(() => import('./hunt-app'))

// Local shortcut: on the dev server with no REACT_APP_GOOGLE_CLIENT_ID set,
// skip sign-in and keep data in this browser only. NODE_ENV is fixed to
// 'production' in builds, so the deployed site always requires sign-in.
const LOCAL_DEV_NO_AUTH =
  process.env.NODE_ENV === 'development' && !config.googleClientId

export function HuntRoute() {
  const app = (
    <Suspense fallback={<p className="muted huntLoading">Loading map…</p>}>
      <HuntApp />
    </Suspense>
  )

  if (LOCAL_DEV_NO_AUTH) {
    setLocalOnly(true)
    return (
      <GoogleAuthProvider audience="hunt">
        <div className="huntGate">{app}</div>
      </GoogleAuthProvider>
    )
  }

  return (
    <GoogleAuthProvider audience="hunt">
      <div className="huntGate">
        <SignInGate title="Ridgeline">{app}</SignInGate>
      </div>
    </GoogleAuthProvider>
  )
}
