/**
 * Site "mode" controls what the public site is for right now:
 *
 * - Employed: not looking. The home page leads with where I work and things
 *   I think are cool (public projects in src/projects/registry.ts); resume
 *   and self-rated skills step back.
 * - Looking: resume-forward. Experience, projects, skills, resume, and a
 *   clear "open to new roles" call to action.
 *
 * The owner-only page (/me) is separate: it appears in either
 * mode once the owner signs in.
 *
 * Resolution order (first match wins):
 *   1. `?mode=employed|looking` in the URL. Remembered for the browser tab so
 *      you can preview the other mode and click around. `?mode=reset` clears it.
 *   2. `REACT_APP_SITE_MODE` at build time (set it in .github/workflows/deploy.yml).
 *   3. DEFAULT_SITE_MODE below.
 */
export enum SiteMode {
  Employed = 'employed',
  Looking = 'looking',
}

export const DEFAULT_SITE_MODE = SiteMode.Employed

const STORAGE_KEY = 'siteModePreview'

function parseMode(value: string | null | undefined): SiteMode | undefined {
  return Object.values(SiteMode).find((mode) => mode === value)
}

function resolveSiteMode(): SiteMode {
  try {
    const param = new URLSearchParams(window.location.search).get('mode')
    if (param === 'reset') {
      sessionStorage.removeItem(STORAGE_KEY)
    } else if (parseMode(param)) {
      sessionStorage.setItem(STORAGE_KEY, param as string)
    }
    const preview = parseMode(sessionStorage.getItem(STORAGE_KEY))
    if (preview) return preview
  } catch {
    // sessionStorage can throw in locked-down browsers; fall through
  }

  return parseMode(process.env.REACT_APP_SITE_MODE) ?? DEFAULT_SITE_MODE
}

// The mode is fixed for the lifetime of the page, so resolve it once.
export const siteMode: SiteMode = resolveSiteMode()

export const isLooking = siteMode === SiteMode.Looking
export const isEmployed = siteMode === SiteMode.Employed

/** Render-time helper: pick a value for the active mode. */
export function byMode<T>(values: Record<SiteMode, T>): T {
  return values[siteMode]
}
