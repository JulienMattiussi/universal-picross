import { describe, it, expect } from 'vitest'
import { OCR_FIXTURES, type OcrFixture } from '@/lib/image/benchmarks'
import { decodeClues } from '@/lib/recognition/decode'
import { detectGrid } from '@/lib/recognition/detectGrid'
import { detectGridFromHint } from '@/lib/recognition/hintedLattice'
import { loadRaster } from './loadRaster'
import { writeLatticeOverlay } from './overlay'
import { simulateOcr } from '../helpers/simulateOcr'

/**
 * Banc de reconnaissance (`make bench`) : un tableau par étape du pipeline, sur tout le corpus.
 * L'étape A (détection de la grille) est mesurée sur les images ; B et C (découpage, lecture des
 * chiffres) s'y ajouteront ; l'étape D (décodage sous contraintes) est mesurée sur un OCR simulé.
 */

const print = (text: string) => process.stdout.write(`${text}\n`)

function table(headers: string[], rows: (string | number)[][]): string {
  const cells = [headers, ...rows.map((r) => r.map(String))]
  const widths = headers.map((_, c) => Math.max(...cells.map((r) => r[c].length)))
  const line = (r: string[]) => r.map((v, c) => v.padEnd(widths[c])).join('  ')
  return [line(cells[0]), widths.map((w) => '-'.repeat(w)).join('  '), ...cells.slice(1).map(line)]
    .map((l) => `  ${l}`)
    .join('\n')
}

const same = (a: number[][], b: number[][]) => JSON.stringify(a) === JSON.stringify(b)
const isTruth = (f: OcrFixture, d: { rows: number[][]; cols: number[][] }) =>
  same(d.rows, f.rowClues) && same(d.cols, f.colClues)

describe('banc de reconnaissance', () => {
  it('corpus : toutes les images se décodent', async () => {
    const rows: (string | number)[][] = []
    for (const f of OCR_FIXTURES) {
      const raster = await loadRaster(f.imageUrl)
      expect(raster.data.length).toBe(raster.width * raster.height * 4)
      rows.push([f.id, `${f.size.cols}×${f.size.rows}`, `${raster.width}×${raster.height}`])
    }
    print('\nCorpus')
    print(table(['fixture', 'grille', 'image (px)'], rows))
  })

  it('étape A : détection de la grille', async () => {
    // BENCH_OVERLAY_DIR=/chemin make bench : écrit les traits détectés sur chaque image
    const overlayDir = process.env.BENCH_OVERLAY_DIR
    const rows: (string | number)[][] = []
    let correct = 0
    for (const f of OCR_FIXTURES) {
      const raster = await loadRaster(f.imageUrl)
      const start = performance.now()
      const { rectified, lattice, photoMode } = detectGrid(raster)
      const ms = performance.now() - start
      const expectedLayout = f.clueLayout ?? 'top-left'
      const sizeOk = lattice?.cols === f.size.cols && lattice?.rows === f.size.rows
      const layoutOk = lattice?.clueLayout === expectedLayout
      if (sizeOk && layoutOk) correct++
      rows.push([
        f.id,
        `${f.size.cols}×${f.size.rows}`,
        lattice ? `${lattice.cols}×${lattice.rows}` : 'rien',
        sizeOk ? 'oui' : 'NON',
        lattice ? lattice.clueLayout : '-',
        layoutOk ? 'oui' : 'NON',
        rectified.corrected ? 'oui' : 'non',
        photoMode ? 'photo' : 'nette',
        ms.toFixed(0),
      ])
      if (overlayDir) {
        await writeLatticeOverlay(rectified.raster, lattice, `${overlayDir}/${f.id}.png`)
      }
    }
    print('\nÉtape A : détection de la grille')
    print(
      table(
        [
          'fixture',
          'attendu',
          'détecté',
          'taille ok',
          'indices',
          'côté ok',
          'redressé',
          'lecture',
          'ms',
        ],
        rows,
      ),
    )
    print(`  Grilles correctement détectées : ${correct}/${OCR_FIXTURES.length}`)
  })

  it('étape A avec indication : deux cases touchées (photos)', async () => {
    const overlayDir = process.env.BENCH_OVERLAY_DIR
    const rows: (string | number)[][] = []
    const hinted = OCR_FIXTURES.filter((f) => f.gridHint)
    let correct = 0
    for (const f of hinted) {
      const raster = await loadRaster(f.imageUrl)
      const start = performance.now()
      const { rectified, lattice } = detectGridFromHint(raster, f.gridHint!)
      const ms = performance.now() - start
      const sizeOk = lattice?.cols === f.size.cols && lattice?.rows === f.size.rows
      const layoutOk = lattice?.clueLayout === (f.clueLayout ?? 'top-left')
      if (sizeOk && layoutOk) correct++
      // Doigt imprécis : les deux points décalés d'un quart de case, dans les 4 diagonales
      const { firstCell: a, lastCell: b } = f.gridHint!
      const cellX = Math.abs(b.x - a.x) / (f.size.cols - 1)
      const cellY = Math.abs(b.y - a.y) / (f.size.rows - 1)
      let robust = 0
      for (const [dx, dy] of [
        [1, 1],
        [1, -1],
        [-1, 1],
        [-1, -1],
      ]) {
        const shift = (p: { x: number; y: number }, sign: number) => ({
          x: p.x + sign * dx * cellX * 0.25,
          y: p.y + sign * dy * cellY * 0.25,
        })
        const moved = detectGridFromHint(raster, { firstCell: shift(a, 1), lastCell: shift(b, -1) })
        if (moved.lattice?.cols === f.size.cols && moved.lattice?.rows === f.size.rows) robust++
      }
      rows.push([
        f.id,
        `${f.size.cols}×${f.size.rows}`,
        lattice ? `${lattice.cols}×${lattice.rows}` : 'rien',
        sizeOk ? 'oui' : 'NON',
        layoutOk ? 'oui' : 'NON',
        `${robust}/4`,
        ms.toFixed(0),
      ])
      if (overlayDir) {
        await writeLatticeOverlay(rectified.raster, lattice, `${overlayDir}/${f.id}-hint.png`)
      }
    }
    print('\nÉtape A avec indication')
    print(
      table(
        ['fixture', 'attendu', 'détecté', 'taille ok', 'côté ok', 'points décalés', 'ms'],
        rows,
      ),
    )
    print(`  Grilles correctement détectées : ${correct}/${hinted.length}`)
  })

  it('étape D : décodage sous contraintes sur un OCR simulé', () => {
    const SEEDS = 20
    const ERROR_COUNTS = [1, 3, 6]
    const rows: (string | number)[][] = []
    let wrongVerified = 0

    for (const f of OCR_FIXTURES) {
      for (const nErrors of ERROR_COUNTS) {
        const counts = { verified: 0, reviewTop: 0, reviewAlt: 0, reviewWrong: 0, failed: 0 }
        let solverCalls = 0
        const start = performance.now()
        for (let seed = 1; seed <= SEEDS; seed++) {
          const result = decodeClues(simulateOcr(f, nErrors, seed).hypotheses)
          solverCalls += result.stats.solverCalls
          if (result.status === 'verified') {
            if (isTruth(f, result.best!)) counts.verified++
            else wrongVerified++
          } else if (result.status === 'needs-review' && isTruth(f, result.best!)) {
            counts.reviewTop++
          } else if (
            result.status === 'needs-review' &&
            result.alternatives.some((d) => isTruth(f, d))
          ) {
            counts.reviewAlt++
          } else if (result.status === 'needs-review') {
            counts.reviewWrong++
          } else {
            counts.failed++
          }
        }
        const ms = (performance.now() - start) / SEEDS
        rows.push([
          f.id,
          nErrors,
          counts.verified,
          counts.reviewTop,
          counts.reviewAlt,
          counts.reviewWrong,
          counts.failed,
          (solverCalls / SEEDS).toFixed(1),
          ms.toFixed(1),
        ])
      }
    }

    print(`\nÉtape D : décodage sous contraintes (OCR simulé, ${SEEDS} tirages par case)`)
    print(
      table(
        [
          'fixture',
          'erreurs',
          'validé juste',
          'à confirmer, vrai en tête',
          'à confirmer, vrai proposé',
          'à confirmer, vrai absent',
          'aucune grille',
          'appels solveur',
          'ms / grille',
        ],
        rows,
      ),
    )
    print(`  Lectures fausses validées comme sûres : ${wrongVerified} (doit rester à 0)\n`)
    expect(wrongVerified).toBe(0)
  })
})
