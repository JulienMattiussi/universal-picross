import { downscale } from '@/lib/recognition/resample'
import type { Raster } from '@/lib/recognition/types'

/** Carré centré de l'image, la partie que photo vers puzzle transforme en dessin. */
export function centerSquare(image: Raster): Raster {
  const side = Math.min(image.width, image.height)
  const ox = Math.floor((image.width - side) / 2)
  const oy = Math.floor((image.height - side) / 2)
  const data = new Uint8ClampedArray(side * side * 4)
  for (let y = 0; y < side; y++) {
    const from = ((oy + y) * image.width + ox) * 4
    data.set(image.data.subarray(from, from + side * 4), y * side * 4)
  }
  return { width: side, height: side, data }
}

/**
 * Vignette JPEG (data URL) de l'image, plus grand côté `maxSide`. Passe par un canvas : rend une
 * chaîne vide là où il n'y en a pas (tests, vieux navigateurs).
 */
export function makeThumbnail(image: Raster, maxSide = 160): string {
  try {
    const small = downscale(image, maxSide).raster
    const canvas = document.createElement('canvas')
    canvas.width = small.width
    canvas.height = small.height
    const ctx = canvas.getContext('2d')
    if (!ctx) return ''
    ctx.putImageData(new ImageData(new Uint8ClampedArray(small.data), small.width), 0, 0)
    return canvas.toDataURL('image/jpeg', 0.7)
  } catch {
    return ''
  }
}
