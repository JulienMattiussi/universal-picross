import type { Raster } from '@/lib/recognition/types'

/** Luminance (0 à 255) de chaque pixel, ligne par ligne. Coefficients Rec. 601. */
export function toLuminance(raster: Raster): Float32Array {
  const { width, height, data } = raster
  const out = new Float32Array(width * height)
  for (let i = 0, p = 0; i < out.length; i++, p += 4) {
    out[i] = 0.299 * data[p] + 0.587 * data[p + 1] + 0.114 * data[p + 2]
  }
  return out
}
