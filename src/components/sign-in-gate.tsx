import { ReactNode } from 'react'
import { Icon } from 'semantic-ui-react'
import { useGoogleAuth } from '../features/google_auth_context'

/**
 * Shows the Google sign-in prompt until the owner is signed in, then renders
 * its children. Used by /me and /hunt.
 */
export function SignInGate({
  title = 'Private',
  children,
}: {
  title?: string
  children: ReactNode
}) {
  const { authState, login } = useGoogleAuth()

  if (!authState.isAuthenticated) {
    return (
      <div className="signInGate">
        <Icon name="lock" size="big" />
        <h1>{title}</h1>
        <p className="muted">
          {authState.isValidating
            ? 'Checking your sign-in…'
            : 'Sign in to continue.'}
        </p>
        {authState.error && <p className="gateError">{authState.error}</p>}
        {!authState.isValidating && (
          <button type="button" className="btn btnPrimary" onClick={login}>
            <Icon name="google" /> Sign in with Google
          </button>
        )}
      </div>
    )
  }

  return <>{children}</>
}
