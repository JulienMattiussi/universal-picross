import { describe, expect, it } from 'vitest'
import { fitComb, detectGridFromHint } from '@/lib/recognition/hintedLattice'
import { fitConvergence, rectifyScreen } from '@/lib/recognition/rectify'
import {
  IDENTITY,
  applyHomography,
  composeHomographies,
  downscale,
  invertHomography,
  warpPerspective,
  type Homography,
} from '@/lib/recognition/resample'
import { drawClues, drawGrid, makeImage } from '../helpers/syntheticGrid'

const KEYSTONE: Homography = [1, 0.06, -12, 0.03, 1, -8, 0.0004, 0.0002, 1]

describe('homographies et rééchantillonnage', () => {
  it('inverse une homographie', () => {
    const back = composeHomographies(invertHomography(KEYSTONE), KEYSTONE)
    const [x, y] = applyHomography(back, 123, 45)
    expect(x).toBeCloseTo(123, 6)
    expect(y).toBeCloseTo(45, 6)
  })

  it('réduit une image par moyenne des pixels couverts', () => {
    const { raster, rect } = makeImage(4, 4)
    rect(0, 0, 1, 1, 0) // un pixel noir dans le bloc 2×2 en haut à gauche
    const { raster: small, scale } = downscale(raster, 2)
    expect(scale).toBe(0.5)
    expect(small.data[0]).toBe(Math.round((255 * 3) / 4))
    expect(small.data[4]).toBe(255)
  })

  it('recopie l’image avec l’homographie identité', () => {
    const { raster, rect } = makeImage(20, 10)
    rect(5, 2, 3, 4, 30)
    const copy = warpPerspective(raster, IDENTITY, 20, 10)
    expect(Array.from(copy.data)).toEqual(Array.from(raster.data))
  })
})

describe('fitConvergence', () => {
  const line = (a: number, s: number, votes = 100) => ({ a, s, votes })

  it('trouve des traits parallèles', () => {
    const fit = fitConvergence([100, 200, 300, 400].map((a) => line(a, 0.05)))
    expect(fit.p).toBeCloseTo(0.05, 4)
    expect(fit.q).toBeCloseTo(0, 6)
  })

  it('retrouve une forte convergence malgré un trait aberrant', () => {
    const lines = [100, 200, 300, 400, 500, 600].map((a) => line(a, -0.05 + 0.0004 * a))
    lines.push(line(350, 0.4, 150))
    const fit = fitConvergence(lines)
    expect(fit.q).toBeCloseTo(0.0004, 5)
    expect(fit.p).toBeCloseTo(-0.05, 3)
  })
})

describe('fitComb', () => {
  it('trouve le pas malgré des traits épais toutes les 5 cases, et place les bords', () => {
    const profile = new Float32Array(300)
    for (let k = 0; k <= 10; k++) profile[50 + 20 * k] = k % 5 === 0 ? 30 : 10
    // Points touchés au milieu de la première et de la dernière case
    const comb = fitComb(profile, 60.5, 240.5)
    expect(comb?.lines.map(Math.round)).toEqual([
      50, 70, 90, 110, 130, 150, 170, 190, 210, 230, 250,
    ])
  })
})

describe('redressement', () => {
  function screenshot() {
    const { raster, rect } = makeImage(420, 360)
    const g = { x0: 120, y0: 100, rows: 6, cols: 8, cell: 30, thick: 2 }
    drawGrid(rect, g)
    drawClues(rect, g, 'top-left')
    return { raster, g }
  }

  it('laisse une capture d’écran droite inchangée', () => {
    const { raster } = screenshot()
    expect(rectifyScreen(raster).corrected).toBe(false)
  })

  it('trouve la grille d’une photo de biais à partir des deux cases touchées', () => {
    const { raster, g } = screenshot()
    // « Photo » : la capture vue en perspective
    const photo = warpPerspective(raster, KEYSTONE, 420, 360)
    const toPhoto = invertHomography(KEYSTONE)
    const cellCenter = (c: number, r: number) => {
      const [x, y] = applyHomography(toPhoto, g.x0 + (c + 0.5) * g.cell, g.y0 + (r + 0.5) * g.cell)
      return { x, y }
    }
    const { rectified, lattice } = detectGridFromHint(photo, {
      firstCell: cellCenter(0, 0),
      lastCell: cellCenter(g.cols - 1, g.rows - 1),
    })
    expect(rectified.corrected).toBe(true)
    expect(lattice).toMatchObject({ cols: 8, rows: 6, clueLayout: 'top-left' })
  })
})
