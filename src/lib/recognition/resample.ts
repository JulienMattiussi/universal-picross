import type { Raster } from '@/lib/recognition/types'

/**
 * Homographie 3×3, ligne par ligne : le point (x, y) devient
 * ((m0 x + m1 y + m2) / w, (m3 x + m4 y + m5) / w) avec w = m6 x + m7 y + m8.
 */
export type Homography = [number, number, number, number, number, number, number, number, number]

export const IDENTITY: Homography = [1, 0, 0, 0, 1, 0, 0, 0, 1]

export function applyHomography(m: Homography, x: number, y: number): [number, number] {
  const w = m[6] * x + m[7] * y + m[8]
  return [(m[0] * x + m[1] * y + m[2]) / w, (m[3] * x + m[4] * y + m[5]) / w]
}

export function invertHomography(m: Homography): Homography {
  const [a, b, c, d, e, f, g, h, i] = m
  const A = e * i - f * h
  const B = -(d * i - f * g)
  const C = d * h - e * g
  const det = a * A + b * B + c * C
  return [
    A / det,
    -(b * i - c * h) / det,
    (b * f - c * e) / det,
    B / det,
    (a * i - c * g) / det,
    -(a * f - c * d) / det,
    C / det,
    -(a * h - b * g) / det,
    (a * e - b * d) / det,
  ]
}

/** Composition : le point passe d'abord par `b`, puis par `a`. */
export function composeHomographies(a: Homography, b: Homography): Homography {
  const out = new Array<number>(9)
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      out[r * 3 + c] = a[r * 3] * b[c] + a[r * 3 + 1] * b[3 + c] + a[r * 3 + 2] * b[6 + c]
    }
  }
  return out as Homography
}

/**
 * Réduit l'image pour que son plus grand côté ne dépasse pas `maxSide`, par moyenne des pixels
 * couverts (pas d'échantillonnage ponctuel : il ferait réapparaître le moiré des photos d'écran).
 * Rend l'image et son facteur d'échelle (taille réduite / taille d'origine).
 */
export function downscale(raster: Raster, maxSide: number): { raster: Raster; scale: number } {
  const factor = Math.max(raster.width, raster.height) / maxSide
  if (factor <= 1) return { raster, scale: 1 }
  const outW = Math.max(1, Math.round(raster.width / factor))
  const outH = Math.max(1, Math.round(raster.height / factor))
  return { raster: resize(raster, outW, outH), scale: outW / raster.width }
}

/**
 * Image de taille outW × outH : chaque pixel est la moyenne de la zone qu'il couvre dans `raster`
 * (au moins un pixel, ce qui revient au plus proche voisin pour un agrandissement).
 */
export function resize(raster: Raster, outW: number, outH: number): Raster {
  const { width, height, data } = raster
  const out = new Uint8ClampedArray(outW * outH * 4)
  for (let v = 0; v < outH; v++) {
    const y0 = Math.floor((v * height) / outH)
    const y1 = Math.max(y0 + 1, Math.floor(((v + 1) * height) / outH))
    for (let u = 0; u < outW; u++) {
      const x0 = Math.floor((u * width) / outW)
      const x1 = Math.max(x0 + 1, Math.floor(((u + 1) * width) / outW))
      const acc = [0, 0, 0, 0]
      for (let y = y0; y < y1; y++) {
        for (let x = x0; x < x1; x++) {
          const p = (y * width + x) * 4
          for (let k = 0; k < 4; k++) acc[k] += data[p + k]
        }
      }
      const n = (x1 - x0) * (y1 - y0)
      const q = (v * outW + u) * 4
      for (let k = 0; k < 4; k++) out[q + k] = acc[k] / n
    }
  }
  return { width: outW, height: outH, data: out }
}

/** Carré centré de l'image (côté : la plus petite dimension). */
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
 * Image de taille outW × outH dont le pixel (u, v) est lu dans `raster` au point
 * `toSource(u, v)`, par interpolation bilinéaire. Hors de l'image, on répète le bord le plus
 * proche : pas de faux contraste au bord.
 */
export function warpPerspective(
  raster: Raster,
  toSource: Homography,
  outW: number,
  outH: number,
): Raster {
  const { width, height, data } = raster
  const out = new Uint8ClampedArray(outW * outH * 4)
  for (let v = 0; v < outH; v++) {
    for (let u = 0; u < outW; u++) {
      let [x, y] = applyHomography(toSource, u + 0.5, v + 0.5)
      x = Math.min(width - 1, Math.max(0, x - 0.5))
      y = Math.min(height - 1, Math.max(0, y - 0.5))
      const xi = Math.min(width - 2, Math.floor(x))
      const yi = Math.min(height - 2, Math.floor(y))
      const fx = width > 1 ? x - xi : 0
      const fy = height > 1 ? y - yi : 0
      const p00 = (Math.max(0, yi) * width + Math.max(0, xi)) * 4
      const p10 = p00 + (width > 1 ? 4 : 0)
      const p01 = p00 + (height > 1 ? width * 4 : 0)
      const p11 = p01 + (width > 1 ? 4 : 0)
      const q = (v * outW + u) * 4
      for (let k = 0; k < 4; k++) {
        const top = data[p00 + k] * (1 - fx) + data[p10 + k] * fx
        const bottom = data[p01 + k] * (1 - fx) + data[p11 + k] * fx
        out[q + k] = top * (1 - fy) + bottom * fy
      }
    }
  }
  return { width: outW, height: outH, data: out }
}
