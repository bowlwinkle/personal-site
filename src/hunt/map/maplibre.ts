import type * as MapLibre from 'maplibre-gl'
import type Contour from 'maplibre-contour'
import maplibrePackage from 'maplibre-gl/package.json'

// MapLibre is NOT bundled by webpack. scripts/copy-maplibre.js copies its
// prebuilt files into public/vendor/maplibre-gl/ (on yarn start / build), and
// the browser loads them directly. Two reasons:
//   - Create React App runs every library through Babel and source-map-loader;
//     MapLibre is big enough that it made every dev compile crawl.
//   - MapLibre 6 finds its web worker next to itself via import.meta.url,
//     which only works when it's loaded from a real URL.
// maplibre-contour is loaded the same way (its package.json "exports" order
// breaks webpack 5). Type-only imports from either are fine anywhere.

export type MapLibreModule = typeof MapLibre

const version = maplibrePackage.version
const BASE = `${process.env.PUBLIC_URL}/vendor/maplibre-gl`

let loading: Promise<MapLibreModule> | null = null

export function loadMapLibre(): Promise<MapLibreModule> {
  if (!loading) {
    const href = `${BASE}/maplibre-gl.css?v=${version}`
    if (!document.querySelector(`link[href="${href}"]`)) {
      const link = Object.assign(document.createElement('link'), {
        rel: 'stylesheet',
        href,
      })
      document.head.appendChild(link)
    }
    loading = import(
      /* webpackIgnore: true */ `${BASE}/maplibre-gl.mjs?v=${version}`
    ) as Promise<MapLibreModule>
    loading.catch(() => (loading = null)) // allow a retry
  }
  return loading
}

export type ContourModule = typeof Contour

let loadingContour: Promise<ContourModule> | null = null

/** maplibre-contour, from public/vendor (see scripts/copy-maplibre.js). */
export function loadContour(): Promise<ContourModule> {
  if (!loadingContour) {
    loadingContour = import(
      /* webpackIgnore: true */ `${process.env.PUBLIC_URL}/vendor/maplibre-contour/index.mjs`
    ).then((m: { default: ContourModule }) => m.default)
    loadingContour.catch(() => (loadingContour = null))
  }
  return loadingContour
}
