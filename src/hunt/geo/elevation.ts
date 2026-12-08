import { LngLat } from '../data/types'

// Elevation from the free AWS "terrarium" terrain tiles (Mapzen / AWS Open
// Data, built from USGS 3DEP and other public sources). Each pixel encodes
// meters as (R * 256 + G + B / 256) - 32768.

export const TERRARIUM_URL =
  'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'
export const TERRARIUM_MAX_ZOOM = 15
const SAMPLE_ZOOM = 13

const cache = new Map<string, Promise<Float32Array | null>>()

export function terrariumUrl(z: number, x: number, y: number) {
  return TERRARIUM_URL.replace('{z}', String(z))
    .replace('{x}', String(x))
    .replace('{y}', String(y))
}

export async function decodeTerrarium(blob: Blob): Promise<Float32Array> {
  const bitmap = await createImageBitmap(blob)
  const canvas =
    typeof OffscreenCanvas !== 'undefined'
      ? new OffscreenCanvas(256, 256)
      : Object.assign(document.createElement('canvas'), {
          width: 256,
          height: 256,
        })
  const ctx = canvas.getContext('2d') as
    | CanvasRenderingContext2D
    | OffscreenCanvasRenderingContext2D
  ctx.drawImage(bitmap, 0, 0)
  const { data } = ctx.getImageData(0, 0, 256, 256)
  const out = new Float32Array(256 * 256)
  for (let i = 0; i < out.length; i++) {
    out[i] = data[i * 4] * 256 + data[i * 4 + 1] + data[i * 4 + 2] / 256 - 32768
  }
  return out
}

function tile(z: number, x: number, y: number) {
  const key = `${z}/${x}/${y}`
  let p = cache.get(key)
  if (!p) {
    p = fetch(terrariumUrl(z, x, y))
      .then((r) =>
        r.ok ? r.blob() : Promise.reject(new Error(String(r.status)))
      )
      .then(decodeTerrarium)
      .catch(() => {
        cache.delete(key)
        return null
      })
    cache.set(key, p)
    if (cache.size > 80) cache.delete(cache.keys().next().value as string)
  }
  return p
}

function tileCoords([lng, lat]: LngLat, z: number) {
  const n = 2 ** z
  const x = ((lng + 180) / 360) * n
  const latR = (lat * Math.PI) / 180
  const y =
    ((1 - Math.log(Math.tan(latR) + 1 / Math.cos(latR)) / Math.PI) / 2) * n
  return {
    tx: Math.floor(x),
    ty: Math.floor(y),
    px: (x % 1) * 256,
    py: (y % 1) * 256,
  }
}

/** Elevation in meters at a point, or null if the tile can't be loaded. */
export async function elevationAt(point: LngLat): Promise<number | null> {
  const { tx, ty, px, py } = tileCoords(point, SAMPLE_ZOOM)
  const data = await tile(SAMPLE_ZOOM, tx, ty)
  if (!data) return null
  // Bilinear between the four nearest pixels
  const x0 = Math.min(254, Math.floor(px))
  const y0 = Math.min(254, Math.floor(py))
  const fx = px - x0
  const fy = py - y0
  const at = (x: number, y: number) => data[y * 256 + x]
  const top = at(x0, y0) * (1 - fx) + at(x0 + 1, y0) * fx
  const bottom = at(x0, y0 + 1) * (1 - fx) + at(x0 + 1, y0 + 1) * fx
  return top * (1 - fy) + bottom * fy
}

export async function elevations(points: LngLat[]): Promise<(number | null)[]> {
  return Promise.all(points.map(elevationAt))
}

/** Total climb and descent along a list of elevations, ignoring small noise. */
export function gainLoss(elev: (number | null)[], threshold = 3) {
  let gain = 0
  let loss = 0
  let last: number | null = null
  for (const e of elev) {
    if (e === null) continue
    if (last === null) {
      last = e
      continue
    }
    const d = e - last
    if (Math.abs(d) >= threshold) {
      if (d > 0) gain += d
      else loss -= d
      last = e
    }
  }
  return { gain, loss }
}
