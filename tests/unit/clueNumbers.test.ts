import { describe, expect, it } from 'vitest'
import type { ClueGlyphs } from '@/lib/recognition/clueGlyphs'
import type { ClueInk } from '@/lib/recognition/clueInk'
import { groupClueNumbers, segmentClues } from '@/lib/recognition/clueNumbers'
import type { GridLattice } from '@/lib/recognition/gridLattice'
import { blackTopHat, maxFilter, minFilter } from '@/lib/recognition/morphology'
import { drawGrid, makeImage } from '../helpers/syntheticGrid'

describe('morphologie', () => {
  it('minimum et maximum glissants égaux au calcul direct', () => {
    const [w, h, r] = [7, 5, 2]
    const lum = Float32Array.from({ length: w * h }, (_, i) => (i * 37) % 11)
    const direct = (pick: (a: number, b: number) => number, init: number) =>
      Float32Array.from({ length: w * h }, (_, i) => {
        let v = init
        for (let dy = -r; dy <= r; dy++) {
          for (let dx = -r; dx <= r; dx++) {
            const x = Math.min(w - 1, Math.max(0, (i % w) + dx))
            const y = Math.min(h - 1, Math.max(0, Math.floor(i / w) + dy))
            v = pick(v, lum[y * w + x])
          }
        }
        return v
      })
    expect(minFilter(lum, w, h, r)).toEqual(direct(Math.min, Infinity))
    expect(maxFilter(lum, w, h, r)).toEqual(direct(Math.max, -Infinity))
  })

  it('le chapeau haut-de-forme noir garde un trait fin, pas un changement de fond', () => {
    const [w, h] = [40, 10]
    // Fond clair à gauche, plus sombre à droite, trait sombre de 2 px au milieu de la partie claire
    const lum = Float32Array.from({ length: w * h }, (_, i) => {
      const x = i % w
      if (x === 10 || x === 11) return 40
      return x < 25 ? 200 : 100
    })
    const ink = blackTopHat(lum, w, h, 3)
    expect(ink[5 * w + 10]).toBeCloseTo(160)
    expect(Math.max(...ink.slice(5 * w + 20, 5 * w + 30))).toBe(0)
  })
})

describe('segmentClues', () => {
  // Grille 10×10, cases de 24 px ; faux chiffres de 8×14 px (hauteur de chiffre 14)
  const g = { x0: 140, y0: 140, rows: 10, cols: 10, cell: 24 }
  const { raster, rect } = makeImage(400, 400)
  drawGrid(rect, g)
  const rowY = (r: number) => g.y0 + r * g.cell + 5
  const colX = (c: number) => g.x0 + c * g.cell + 8
  const digit = (x: number, y: number) => rect(x, y, 8, 14)
  // Lignes : « 1 2 » (centres à 24 px), « 12 » (centres à 10 px), « 3.4 » (point entre les deux),
  // ligne vide, puis un chiffre seul
  digit(g.x0 - 40, rowY(0))
  digit(g.x0 - 16, rowY(0))
  digit(g.x0 - 26, rowY(1))
  digit(g.x0 - 16, rowY(1))
  digit(g.x0 - 30, rowY(2))
  rect(g.x0 - 20, rowY(2) + 11, 3, 3)
  digit(g.x0 - 14, rowY(2))
  for (let r = 4; r < g.rows; r++) digit(g.x0 - 16, rowY(r))
  // Colonnes : deux nombres empilés, puis « 10 » côte à côte, puis un chiffre seul
  digit(colX(0), g.y0 - 40)
  digit(colX(0), g.y0 - 20)
  digit(colX(1) - 5, g.y0 - 20)
  digit(colX(1) + 5, g.y0 - 20)
  for (let c = 2; c < g.cols; c++) digit(colX(c), g.y0 - 20)

  const lines = (from: number) => Array.from({ length: 11 }, (_, i) => from + i * g.cell)
  const lattice: GridLattice = {
    rows: 10,
    cols: 10,
    colLines: lines(g.x0),
    rowLines: lines(g.y0),
    clueLayout: 'top-left',
    score: 1,
  }
  const { numbers, glyphs } = segmentClues(raster, lattice)
  const top = (l: (typeof numbers.rows)[number]) =>
    l.segmentations[0].numbers.map((n) => n.length).join(',')

  it('mesure la hauteur des chiffres', () => {
    expect(glyphs.glyphHeight).toBe(14)
  })

  it('sépare les nombres espacés ou séparés par un point, regroupe les chiffres serrés', () => {
    expect(numbers.rows.map(top)).toEqual(['1,1', '2', '1,1', '', '1', '1', '1', '1', '1', '1'])
  })

  it('lit une colonne par rangées : nombres empilés, chiffres côte à côte', () => {
    expect(numbers.cols.map(top).slice(0, 3)).toEqual(['1,1', '2', '1'])
  })

  it('garde l’autre découpage comme hypothèse moins probable', () => {
    const second = numbers.rows[1].segmentations[1]
    expect(second.numbers.map((n) => n.length)).toEqual([1, 1])
    expect(second.logProb).toBeLessThan(numbers.rows[1].segmentations[0].logProb)
  })
})

describe('groupClueNumbers : restes de trait', () => {
  // Une ligne de 5 cases : un « 3 » (8 px de large), puis une tache collée au bord de la bande
  // côté grille, mince ou de la largeur d'un chiffre (bout de cadre épargné par le retrait des traits)
  const ink = { width: 200, mask: new Uint8Array(200 * 70) } as ClueInk
  const strip = { x0: 0, x1: 90, y0: 50, y1: 66 }
  const glyph = (x0: number, x1: number) => ({
    kind: 'glyph' as const,
    box: { x0, x1, y0: 55, y1: 65 },
  })
  const glyphs = (restWidth: number): ClueGlyphs => ({
    glyphHeight: 10,
    step: 16,
    rows: [
      {
        line: { axis: 'row', index: 0 },
        box: strip,
        alongX: true,
        marks: [glyph(70, 78), glyph(90 - restWidth, 90)],
      },
    ],
    cols: Array.from({ length: 5 }, (_, i) => ({
      line: { axis: 'col' as const, index: i },
      box: { x0: 100 + 16 * i, x1: 114 + 16 * i, y0: 0, y1: 46 },
      alongX: false,
      marks: [
        { kind: 'glyph' as const, box: { x0: 103 + 16 * i, x1: 111 + 16 * i, y0: 36, y1: 46 } },
      ],
    })),
  })
  const counts = (restWidth: number) =>
    groupClueNumbers(glyphs(restWidth), ink).rows[0].segmentations.map((s) =>
      s.numbers.map((n) => n.length).join(','),
    )

  it('propose de l’écarter, plus volontiers si elle est mince', () => {
    const thin = groupClueNumbers(glyphs(3), ink).rows[0].segmentations
    const wide = groupClueNumbers(glyphs(6), ink).rows[0].segmentations
    const dropped = (segs: typeof thin) => segs.find((s) => s.numbers.length === 1)!.logProb
    expect(counts(3)).toContain('1')
    expect(counts(6)).toContain('1')
    expect(dropped(thin)).toBeGreaterThan(dropped(wide))
  })
})
