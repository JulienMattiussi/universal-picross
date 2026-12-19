import { OCR_FIXTURES, type OcrFixture } from '@/lib/image/benchmarks'
import { segmentClues } from '@/lib/recognition/clueNumbers'
import { detectGrid } from '@/lib/recognition/detectGrid'
import { glyphFeatures } from '@/lib/recognition/glyphFeatures'
import { detectGridFromHint } from '@/lib/recognition/hintedLattice'
import type { Box } from '@/lib/recognition/types'
import { loadRaster } from '../loadRaster'

/** Un chiffre du corpus, étiqueté par la transcription de sa fixture. */
export interface LabeledGlyph {
  fixture: string
  /** Chiffre lu (0 à 9) ; une ligne vide écrite « 0 » ou « □ » donne 0. */
  label: number
  features: Float32Array
  box: Box
}

/**
 * Chiffres étiquetés du corpus : sur chaque ligne dont le découpage de l'étape B (en tête) a la
 * même forme que l'indice transcrit, le k-ième chiffre reçoit le k-ième chiffre de l'indice.
 */
export async function corpusGlyphs(fixtures: OcrFixture[] = OCR_FIXTURES) {
  const glyphs: LabeledGlyph[] = []
  for (const f of fixtures) {
    const raster = await loadRaster(f.imageUrl)
    const { rectified, lattice } = f.gridHint
      ? detectGridFromHint(raster, f.gridHint)
      : detectGrid(raster)
    if (lattice?.cols !== f.size.cols || lattice?.rows !== f.size.rows) continue
    const { ink, numbers } = segmentClues(rectified.raster, lattice)
    const label = (lines: typeof numbers.rows, truth: number[][]) =>
      lines.forEach((l, i) => {
        const found = l.segmentations[0].numbers
        const digits =
          truth[i][0] === 0 ? [[0]] : truth[i].map((n) => String(n).split('').map(Number))
        if (found.length !== digits.length) return
        if (found.some((n, k) => n.length !== digits[k].length)) return
        found.forEach((n, k) =>
          n.forEach((box, d) =>
            glyphs.push({
              fixture: f.id,
              label: digits[k][d],
              features: glyphFeatures(ink.ink, ink.mask, ink.width, box),
              box,
            }),
          ),
        )
      })
    label(numbers.rows, f.rowClues)
    label(numbers.cols, f.colClues)
  }
  return glyphs
}

/** Jeu d'une fixture : deux images du même écran (marquée, réduite) comptent pour un seul jeu. */
export const gameOf = (fixtureId: string) => fixtureId.replace(/-(marked|small)$/, '')
