import { downscale } from '@/lib/recognition/resample'
import type { Raster } from '@/lib/recognition/types'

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
