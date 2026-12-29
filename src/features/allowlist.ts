// Who may sign in, without writing anyone's email into the code.
//
// The site is static, so this check runs in the browser and its list ships
// with the page. The list therefore holds one-way fingerprints (SHA-256 of a
// site-specific prefix plus the lowercased email), not addresses. Make one
// with `node scripts/email-hash.js you@example.com` and put it in the build
// secrets (see docs/google_setup.md):
//
//   REACT_APP_OWNER_HASH   the owner: /me, /dashboard and /hunt
//   REACT_APP_HUNT_HASHES  optional, comma separated: extra people for /hunt.
//                          Leave it empty to let in anyone Google lets in,
//                          i.e. the consent screen's test users.
//
// This keeps strangers out of the UI. What actually protects data is Google:
// every request carries the signed-in person's own token, so each account
// only ever reaches its own Tasks, Calendar and Drive.

export type AuthAudience = 'site' | 'hunt'

// Must match scripts/email-hash.js
const PREFIX = 'lg-personal-site:'

const parse = (value?: string) =>
  (value ?? '')
    .split(/[\s,]+/)
    .map((h) => h.trim().toLowerCase())
    .filter(Boolean)

const OWNER = parse(process.env.REACT_APP_OWNER_HASH)
const HUNT = parse(process.env.REACT_APP_HUNT_HASHES)

export async function emailHash(email: string): Promise<string> {
  const data = new TextEncoder().encode(PREFIX + email.trim().toLowerCase())
  const digest = await crypto.subtle.digest('SHA-256', data)
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
}

export async function isAllowed(
  email: string,
  audience: AuthAudience
): Promise<boolean> {
  const hash = await emailHash(email)
  if (OWNER.includes(hash)) return true
  if (audience === 'hunt') return HUNT.length === 0 || HUNT.includes(hash)
  return false
}
