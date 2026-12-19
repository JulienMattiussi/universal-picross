import { describe, expect, it } from 'vitest'
import {
  cleanDrawing,
  defaultDrawSettings,
  drawPhoto,
  measureCells,
  otsuThreshold,
  type PhotoGrid,
} from '@/lib/photo/drawing'
import type { Raster } from '@/lib/recognition/types'

/** Image unie `background` avec un rectangle `ink` en [x0, x1[ × [y0, y1[. */
function rectImage(
  width: number,
  height: number,
  rect: [number, number, number, number],
  background: number,
  ink: number,
): Raster {
  const data = new Uint8ClampedArray(width * height * 4)
  const [x0, y0, x1, y1] = rect
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const v = x >= x0 && x < x1 && y >= y0 && y < y1 ? ink : background
      data.set([v, v, v, 255], (y * width + x) * 4)
    }
  }
  return { width, height, data }
}

/** Dessin avec les réglages de départ, comme l'aperçu le montre d'abord. */
function imageToPhotoGrid(image: Raster, gridSize: number): PhotoGrid {
  const cells = measureCells(image, gridSize)
  return drawPhoto(cells, { ...defaultDrawSettings(cells), clean: false })
}

describe('dessin par défaut', () => {
  it('garde le carré centré et remplit les cases du sujet sombre sur fond clair', () => {
    // 40×30 : le carré centré va de x=5 à x=35 ; le sujet en occupe la case du milieu
    const { solution, margin } = imageToPhotoGrid(rectImage(40, 30, [15, 10, 25, 20], 240, 20), 3)
    expect(solution).toEqual([
      [false, false, false],
      [false, true, false],
      [false, false, false],
    ])
    expect(margin[1][1]).toBeGreaterThan(0.3)
  })

  it('remplit le sujet clair sur fond sombre (la classe majoritaire est le fond)', () => {
    const { solution } = imageToPhotoGrid(rectImage(30, 30, [10, 10, 20, 20], 20, 240), 3)
    expect(solution.flat().filter(Boolean)).toHaveLength(1)
    expect(solution[1][1]).toBe(true)
  })

  it('donne une petite marge aux cases à moitié couvertes', () => {
    // Le sujet couvre toute la colonne du milieu et la moitié de la colonne de droite
    const { margin } = imageToPhotoGrid(rectImage(30, 30, [10, 0, 25, 30], 240, 20), 3)
    expect(margin[0][2]).toBeLessThan(margin[0][1])
    expect(margin[0][2]).toBeLessThan(margin[0][0])
  })
})

describe('drawPhoto', () => {
  const cells = [
    [0.9, 0.9, 0.9],
    [0.9, 0.1, 0.4],
    [0.9, 0.9, 0.9],
  ]

  it('remplit les cases sombres ou, inversé, les claires', () => {
    const dark = drawPhoto(cells, { threshold: 0.5, fillDark: true, clean: false })
    expect(dark.solution[1]).toEqual([false, true, true])
    const light = drawPhoto(cells, { threshold: 0.5, fillDark: false, clean: false })
    expect(light.solution[1]).toEqual([true, false, false])
  })

  it('suit le seuil choisi', () => {
    const { solution, margin } = drawPhoto(cells, { threshold: 0.3, fillDark: true, clean: false })
    expect(solution[1]).toEqual([false, true, false])
    expect(margin[1][2]).toBeCloseTo(0.1)
  })
})

describe('cleanDrawing', () => {
  it('efface les points isolés et bouche les trous d’une case', () => {
    expect(
      cleanDrawing([
        [false, false, false, false],
        [false, true, false, false],
        [false, false, true, true],
        [false, true, false, true],
      ]),
    ).toEqual([
      [false, false, false, false],
      [false, false, false, false],
      [false, false, true, true],
      [false, false, true, true],
    ])
  })

  it('garde les traits d’une case de large', () => {
    const line = [
      [false, true, false],
      [false, true, false],
      [false, true, false],
    ]
    expect(cleanDrawing(line)).toEqual(line)
  })
})

describe('otsuThreshold', () => {
  it('sépare deux groupes de valeurs', () => {
    const t = otsuThreshold([0.1, 0.12, 0.15, 0.8, 0.85, 0.9])
    expect(t).toBeGreaterThan(0.15)
    expect(t).toBeLessThan(0.8)
  })
})
