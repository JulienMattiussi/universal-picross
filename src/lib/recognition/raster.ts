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

/** Flou gaussien séparable (bords répétés). */
export function gaussianBlur(
  lum: Float32Array,
  width: number,
  height: number,
  sigma: number,
): Float32Array {
  const radius = Math.ceil(sigma * 3)
  const kernel: number[] = []
  for (let d = -radius; d <= radius; d++) kernel.push(Math.exp(-(d * d) / (2 * sigma * sigma)))
  const total = kernel.reduce((a, b) => a + b, 0)
  const k = kernel.map((v) => v / total)
  const pass = (src: Float32Array, horizontal: boolean) => {
    const out = new Float32Array(src.length)
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        let acc = 0
        for (let d = -radius; d <= radius; d++) {
          const xx = horizontal ? Math.min(width - 1, Math.max(0, x + d)) : x
          const yy = horizontal ? y : Math.min(height - 1, Math.max(0, y + d))
          acc += k[d + radius] * src[yy * width + xx]
        }
        out[y * width + x] = acc
      }
    }
    return out
  }
  return pass(pass(lum, true), false)
}
