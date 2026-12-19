import { describe, expect, it } from 'vitest'
import { centerSquare, resize } from '@/lib/recognition/resample'
import type { Raster } from '@/lib/recognition/types'

/** Image en niveaux de gris, une valeur par pixel. */
function gray(width: number, values: number[]): Raster {
  const data = new Uint8ClampedArray(values.flatMap((v) => [v, v, v, 255]))
  return { width, height: values.length / width, data }
}

describe('centerSquare', () => {
  it('garde le carré centré', () => {
    const square = centerSquare(gray(3, [10, 20, 30]))
    expect(square.width).toBe(1)
    expect(Array.from(square.data)).toEqual([20, 20, 20, 255])
  })
})

describe('resize', () => {
  it('fait la moyenne de la zone couverte par chaque pixel', () => {
    const small = resize(gray(4, [0, 100, 200, 200, 0, 100, 200, 200]), 2, 1)
    expect([small.data[0], small.data[4]]).toEqual([50, 200])
  })

  it('agrandit au plus proche voisin', () => {
    const big = resize(gray(1, [42]), 2, 2)
    expect(Array.from({ length: 4 }, (_, i) => big.data[i * 4])).toEqual([42, 42, 42, 42])
  })
})
