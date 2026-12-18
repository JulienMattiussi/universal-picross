import { describe, expect, it } from 'vitest'
import { detectGridLattice, linePositions, regularChains } from '@/lib/recognition/gridLattice'
import type { Raster } from '@/lib/recognition/types'

/** Image grise synthétique : fond blanc, rectangles dessinés en niveaux de gris. */
function makeImage(width: number, height: number) {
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

interface GridSpec {
  x0: number
  y0: number
  rows: number
  cols: number
  cell: number
  /** Épaisseur des traits toutes les 5 cases (et du cadre). */
  thick?: number
}

function drawGrid(rect: ReturnType<typeof makeImage>['rect'], g: GridSpec) {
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
function drawClues(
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

function expectLines(lines: number[], start: number, step: number, count: number) {
  expect(lines).toHaveLength(count)
  lines.forEach((pos, i) => expect(Math.abs(pos - (start + i * step))).toBeLessThanOrEqual(2))
}

describe('linePositions', () => {
  it('fusionne les deux bords d’un trait épais et sépare un cadre plus long collé à lui', () => {
    const profile = new Float32Array(40)
    profile[10] = profile[13] = 100 // deux bords d'un trait de 3 px
    profile[25] = 100
    profile[28] = 200 // cadre plus long, voisin du trait précédent
    expect(linePositions(profile, 50)).toEqual([12, 25.5, 28.5])
  })
})

describe('regularChains', () => {
  it('suit un pas régulier malgré une dérive et ignore les traits parasites', () => {
    const lines = [10, 30, 51, 70, 76, 91, 110]
    expect(regularChains(lines)[0]).toEqual([10, 30, 51, 70, 91, 110])
  })

  it('ne propose pas de suite à pas plus fin que la taille de case minimale', () => {
    expect(regularChains([0, 6, 12])).toEqual([])
  })
})

describe('detectGridLattice', () => {
  it('trouve une grille 5×5 et ses indices en haut à gauche', () => {
    const { raster, rect } = makeImage(160, 160)
    const g = { x0: 40, y0: 40, rows: 5, cols: 5, cell: 20 }
    drawGrid(rect, g)
    drawClues(rect, g, 'top-left')
    const lattice = detectGridLattice(raster)
    expect(lattice).not.toBeNull()
    expect(lattice!.clueLayout).toBe('top-left')
    expectLines(lattice!.colLines, 40.5, 20, 6)
    expectLines(lattice!.rowLines, 40.5, 20, 6)
  })

  it('traverse les traits épais toutes les 5 cases sur une grille 15×10', () => {
    const { raster, rect } = makeImage(260, 200)
    const g = { x0: 30, y0: 30, rows: 10, cols: 15, cell: 14, thick: 3 }
    drawGrid(rect, g)
    drawClues(rect, g, 'top-left')
    const lattice = detectGridLattice(raster)
    expect(lattice).toMatchObject({ rows: 10, cols: 15 })
  })

  it('repère des indices à droite et en bas', () => {
    const { raster, rect } = makeImage(160, 160)
    const g = { x0: 10, y0: 10, rows: 5, cols: 5, cell: 20 }
    drawGrid(rect, g)
    drawClues(rect, g, 'bottom-right')
    expect(detectGridLattice(raster)).toMatchObject({
      rows: 5,
      cols: 5,
      clueLayout: 'bottom-right',
    })
  })

  it('ignore un quadrillage décoratif plus fin au-dessus de la grille', () => {
    const { raster, rect } = makeImage(200, 260)
    for (let i = 0; i <= 30; i++) {
      rect(i * 6, 0, 1, 80, 120)
      if (i <= 13) rect(0, i * 6, 200, 1, 120)
    }
    const g = { x0: 60, y0: 120, rows: 5, cols: 5, cell: 24 }
    drawGrid(rect, g)
    drawClues(rect, g, 'top-left')
    const lattice = detectGridLattice(raster)
    expect(lattice).toMatchObject({ rows: 5, cols: 5 })
    expectLines(lattice!.rowLines, 120.5, 24, 6)
  })

  it('ne trouve rien sur une image sans grille', () => {
    const { raster, rect } = makeImage(100, 100)
    rect(20, 20, 30, 30)
    expect(detectGridLattice(raster)).toBeNull()
  })
})
