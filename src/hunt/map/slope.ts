import type { MapLibreModule } from './maplibre'
import {
  decodeTerrarium,
  terrariumUrl,
  TERRARIUM_MAX_ZOOM,
} from '../geo/elevation'

// Slope-angle tiles, computed on the device from terrain tiles:
// slope://{z}/{x}/{y} -> a transparent PNG tinted by steepness.

const STOPS: [number, [number, number, number, number]][] = [
  [45, [126, 34, 206, 230]],
  [35, [220, 38, 38, 220]],
  [30, [249, 115, 22, 210]],
  [25, [251, 191, 36, 200]],
  [15, [253, 224, 71, 170]],
]

let registered = false

export function registerSlopeProtocol(ml: MapLibreModule) {
  if (registered) return
  registered = true
  ml.addProtocol('slope', async (params, abort) => {
    const [z, x, y] = params.url.replace('slope://', '').split('/').map(Number)
    const res = await fetch(terrariumUrl(z, x, y), { signal: abort.signal })
    if (!res.ok) throw new Error(`terrain ${res.status}`)
    const elev = await decodeTerrarium(await res.blob())

    // Ground size of one pixel at this tile's latitude
    const n = 2 ** z
    const latRad = Math.atan(Math.sinh(Math.PI * (1 - (2 * (y + 0.5)) / n)))
    const cell = (40075016.686 * Math.cos(latRad)) / (256 * n)

    const canvas = Object.assign(document.createElement('canvas'), {
      width: 256,
      height: 256,
    })
    const ctx = canvas.getContext('2d')!
    const img = ctx.createImageData(256, 256)
    const at = (px: number, py: number) =>
      elev[
        Math.min(255, Math.max(0, py)) * 256 + Math.min(255, Math.max(0, px))
      ]

    for (let py = 0; py < 256; py++) {
      for (let px = 0; px < 256; px++) {
        // Horn's method
        const a = at(px - 1, py - 1),
          b = at(px, py - 1),
          c = at(px + 1, py - 1)
        const d = at(px - 1, py),
          f = at(px + 1, py)
        const g = at(px - 1, py + 1),
          h = at(px, py + 1),
          i = at(px + 1, py + 1)
        const dzdx = (c + 2 * f + i - (a + 2 * d + g)) / (8 * cell)
        const dzdy = (g + 2 * h + i - (a + 2 * b + c)) / (8 * cell)
        const slope =
          (Math.atan(Math.sqrt(dzdx * dzdx + dzdy * dzdy)) * 180) / Math.PI
        const stop = STOPS.find(([min]) => slope >= min)
        if (stop) img.data.set(stop[1], (py * 256 + px) * 4)
      }
    }
    ctx.putImageData(img, 0, 0)
    const blob = await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error('encode failed'))),
        'image/png'
      )
    )
    return { data: await blob.arrayBuffer() }
  })
}

export const SLOPE_MAX_ZOOM = TERRARIUM_MAX_ZOOM
