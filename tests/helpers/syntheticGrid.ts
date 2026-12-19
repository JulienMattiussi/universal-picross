import type { Raster } from '@/lib/recognition/types'

/**
 * Images synthétiques pour les tests de reconnaissance : grille de picross dessinée, faux
 * chiffres dans les bandes d'indices.
 */

/** Image grise synthétique : fond blanc, rectangles dessinés en niveaux de gris. */
export function makeImage(width: number, height: number) {
  const data = new Uint8ClampedArray(width * height * 4).fill(255)
  const raster: Raster = { width, height, data }
  const rect = (x: number, y: number, w: number, h: number, lum = 0) => {
    for (let j = Math.max(0, y); j < Math.min(height, y + h); j++) {
      for (let i = Math.max(0, x); i < Math.min(width, x + w); i++) {
        const p = (j * width + i) * 4
        data[p] = data[p + 1] = data[p + 2] = lum
      }
    }
  }
  return { raster, rect }
}

export interface GridSpec {
  x0: number
  y0: number
  rows: number
  cols: number
  cell: number
  /** Épaisseur des traits toutes les 5 cases (et du cadre). */
  thick?: number
}

export function drawGrid(rect: ReturnType<typeof makeImage>['rect'], g: GridSpec) {
  const w = g.cols * g.cell
  const h = g.rows * g.cell
  for (let c = 0; c <= g.cols; c++) {
    const t = g.thick && (c % 5 === 0 || c === g.cols) ? g.thick : 1
    rect(g.x0 + c * g.cell, g.y0, t, h + 1, 40)
  }
  for (let r = 0; r <= g.rows; r++) {
    const t = g.thick && (r % 5 === 0 || r === g.rows) ? g.thick : 1
    rect(g.x0, g.y0 + r * g.cell, w + 1, t, 40)
  }
}

/** Faux chiffres : petits pavés sombres dans chaque bande d'indices. */
export function drawClues(
  rect: ReturnType<typeof makeImage>['rect'],
  g: GridSpec,
  side: 'top-left' | 'bottom-right',
) {
  for (let r = 0; r < g.rows; r++) {
    const y = g.y0 + r * g.cell + Math.floor(g.cell / 2) - 4
    const x = side === 'top-left' ? g.x0 - 14 : g.x0 + g.cols * g.cell + 6
    rect(x, y, 5, 8)
  }
  for (let c = 0; c < g.cols; c++) {
    const x = g.x0 + c * g.cell + Math.floor(g.cell / 2) - 2
    const y = side === 'top-left' ? g.y0 - 14 : g.y0 + g.rows * g.cell + 6
    rect(x, y, 5, 8)
  }
}
