import { describe, it, expect } from 'vitest'
import { GRID_SHAPE_LABELS, OCR_FIXTURES, type OcrFixture } from '@/lib/corpus'
import { segmentClues, type LineSegmentations } from '@/lib/recognition/clueNumbers'
import { decodeClues } from '@/lib/recognition/decode'
import { detectGrid } from '@/lib/recognition/detectGrid'
import { classifyDigit } from '@/lib/recognition/digitNet'
import { detectGridFromHint } from '@/lib/recognition/hintedLattice'
import { clueHypotheses, shippedDigitNet } from '@/lib/recognition/readClues'
import { corpusGlyphs } from './digits/corpusGlyphs'
import { loadRaster } from './loadRaster'
import { writeLatticeOverlay } from './overlay'
import { print, ShapeTally, table } from './report'
import { simulateOcr } from '../helpers/simulateOcr'

/**
 * Banc de reconnaissance (`make bench`) : un tableau par étape du pipeline, sur tout le corpus.
 * Les étapes A (détection de la grille) et B (découpage des indices) sont mesurées sur les images ;
 * C (lecture des chiffres) et la chaîne complète aussi ; l'étape D (décodage sous contraintes) est mesurée sur un
 * OCR simulé.
 */

/** Rempli par chaque mesure, affiché à la fin : réussite selon la forme de la grille. */
const byShape = new ShapeTally()

/** Nombre de chiffres de chaque nombre d'un indice ; une ligne vide peut s'écrire « 0 », « □ » ou rien. */
const structures = (clue: number[]) =>
  clue[0] === 0 ? ['', '1'] : [clue.map((n) => String(n).length).join(',')]
const structure = (numbers: unknown[][]) => numbers.map((n) => n.length).join(',')

const shapeOf = (fixtureId: string) => OCR_FIXTURES.find((f) => f.id === fixtureId)!.grid

const same = (a: number[][], b: number[][]) => JSON.stringify(a) === JSON.stringify(b)
const isTruth = (f: OcrFixture, d: { rows: number[][]; cols: number[][] }) =>
  same(d.rows, f.rowClues) && same(d.cols, f.colClues)

describe('banc de reconnaissance', () => {
  it('corpus : toutes les images se décodent', async () => {
    const rows: (string | number)[][] = []
    for (const f of OCR_FIXTURES) {
      const raster = await loadRaster(f.imageUrl)
      expect(raster.data.length).toBe(raster.width * raster.height * 4)
      rows.push([
        f.id,
        GRID_SHAPE_LABELS[f.grid],
        `${f.size.cols}×${f.size.rows}`,
        `${raster.width}×${raster.height}`,
      ])
    }
    print('\nCorpus')
    print(table(['fixture', 'forme', 'grille', 'image (px)'], rows))
  })

  it('étape A : détection de la grille', async () => {
    // BENCH_OVERLAY_DIR=/chemin make bench : écrit les traits détectés sur chaque image
    const overlayDir = process.env.BENCH_OVERLAY_DIR
    const rows: (string | number)[][] = []
    let correct = 0
    for (const f of OCR_FIXTURES) {
      const raster = await loadRaster(f.imageUrl)
      const start = performance.now()
      const { rectified, lattice } = detectGrid(raster)
      const ms = performance.now() - start
      const expectedLayout = f.clueLayout ?? 'top-left'
      const sizeOk = lattice?.cols === f.size.cols && lattice?.rows === f.size.rows
      const layoutOk = lattice?.clueLayout === expectedLayout
      if (sizeOk && layoutOk) correct++
      byShape.add('A sans clic : grille trouvée', f.grid, sizeOk && layoutOk)
      rows.push([
        f.id,
        `${f.size.cols}×${f.size.rows}`,
        lattice ? `${lattice.cols}×${lattice.rows}` : 'rien',
        sizeOk ? 'oui' : 'NON',
        lattice ? lattice.clueLayout : '-',
        layoutOk ? 'oui' : 'NON',
        rectified.corrected ? 'oui' : 'non',
        ms.toFixed(0),
      ])
      if (overlayDir) {
        await writeLatticeOverlay(rectified.raster, lattice, `${overlayDir}/${f.id}.png`)
      }
    }
    print('\nÉtape A : détection de la grille')
    print(
      table(
        ['fixture', 'attendu', 'détecté', 'taille ok', 'indices', 'côté ok', 'redressé', 'ms'],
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
      byShape.add('A avec deux cases touchées : grille trouvée', f.grid, sizeOk && layoutOk)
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

  it('étape B : découpage des indices en nombres', async () => {
    const rows: (string | number)[][] = []
    const totals = { lines: 0, digits: 0, top: 0, proposed: 0 }
    for (const f of OCR_FIXTURES) {
      const raster = await loadRaster(f.imageUrl)
      // Grille de l'étape A (avec indication pour les photos) ; l'étape B suppose une grille juste
      const { rectified, lattice } = f.gridHint
        ? detectGridFromHint(raster, f.gridHint)
        : detectGrid(raster)
      if (lattice?.cols !== f.size.cols || lattice?.rows !== f.size.rows) {
        rows.push([f.id, '-', 'grille fausse', '', '', '', ''])
        const lines = f.size.rows + f.size.cols
        byShape.add('B : lignes au bon découpage (en tête)', f.grid, 0, lines)
        byShape.add('B : lignes au bon découpage (proposé)', f.grid, 0, lines)
        continue
      }
      const start = performance.now()
      const { numbers } = segmentClues(rectified.raster, lattice)
      const ms = performance.now() - start
      const score = { digits: 0, top: 0, proposed: 0, hypotheses: 0 }
      const check = (lines: LineSegmentations[], truth: number[][]) =>
        lines.forEach((l, i) => {
          const expected = structures(truth[i])
          const digits = l.segmentations[0].numbers.flat().length
          if (expected.some((e) => e.split(',').reduce((a, b) => a + Number(b), 0) === digits))
            score.digits++
          if (expected.includes(structure(l.segmentations[0].numbers))) score.top++
          if (l.segmentations.some((s) => expected.includes(structure(s.numbers)))) score.proposed++
          score.hypotheses += l.segmentations.length
        })
      check(numbers.rows, f.rowClues)
      check(numbers.cols, f.colClues)
      const lines = f.size.rows + f.size.cols
      byShape.add('B : lignes au bon découpage (en tête)', f.grid, score.top, lines)
      byShape.add('B : lignes au bon découpage (proposé)', f.grid, score.proposed, lines)
      totals.lines += lines
      totals.digits += score.digits
      totals.top += score.top
      totals.proposed += score.proposed
      rows.push([
        f.id,
        lines,
        `${score.digits}`,
        `${score.top}`,
        `${score.proposed}`,
        (score.hypotheses / lines).toFixed(1),
        ms.toFixed(0),
      ])
    }
    print('\nÉtape B : découpage des indices en nombres (lignes et colonnes)')
    print(
      table(
        [
          'fixture',
          'lignes',
          'chiffres comptés justes',
          'découpage en tête',
          'découpage proposé',
          'hypothèses / ligne',
          'ms',
        ],
        rows,
      ),
    )
    print(
      `  Total : ${totals.digits}/${totals.lines} lignes au bon nombre de chiffres, découpage juste en tête ${totals.top}, proposé ${totals.proposed}`,
    )
  })

  it('étape C : lecture des chiffres (modèle livré)', async () => {
    const net = shippedDigitNet()
    const byFixture = new Map<string, { right: number; total: number }>()
    for (const g of await corpusGlyphs()) {
      const lp = classifyDigit(net, g.features)
      const read = [...lp.keys()].reduce((a, b) => (lp[b] > lp[a] ? b : a))
      const score = byFixture.get(g.fixture) ?? { right: 0, total: 0 }
      score.total++
      if (read === g.label) score.right++
      byFixture.set(g.fixture, score)
      byShape.add(
        'C : chiffres lus justes (modèle livré, optimiste)',
        shapeOf(g.fixture),
        read === g.label,
      )
    }
    const all = [...byFixture.values()]
    print('\nÉtape C : chiffres lus en tête par le modèle livré')
    print('  (optimiste : il a appris sur ces images ; mesure honnête dans `make train-digits`)')
    print(
      table(
        ['fixture', 'chiffres justes'],
        [...byFixture].map(([id, s]) => [id, `${s.right}/${s.total}`]),
      ),
    )
    print(
      `  Total : ${all.reduce((a, s) => a + s.right, 0)}/${all.reduce((a, s) => a + s.total, 0)}`,
    )
  })

  it('chaîne complète : grille, indices, chiffres, décodage', async () => {
    const rows: (string | number)[][] = []
    let right = 0
    let wrongVerified = 0
    for (const f of OCR_FIXTURES) {
      const raster = await loadRaster(f.imageUrl)
      const start = performance.now()
      const { rectified, lattice } = f.gridHint
        ? detectGridFromHint(raster, f.gridHint)
        : detectGrid(raster)
      if (lattice?.cols !== f.size.cols || lattice?.rows !== f.size.rows) {
        rows.push([f.id, 'grille fausse', '', '', (performance.now() - start).toFixed(0)])
        byShape.add('chaîne : grille juste', f.grid, false)
        byShape.add('chaîne : juste et validée sans confirmation', f.grid, false)
        continue
      }
      const { ink, numbers } = segmentClues(rectified.raster, lattice)
      const result = decodeClues(clueHypotheses(numbers, ink))
      const ms = performance.now() - start
      const truth = result.best !== null && isTruth(f, result.best)
      if (truth) right++
      if (result.status === 'verified' && !truth) wrongVerified++
      byShape.add('chaîne : grille juste', f.grid, truth)
      byShape.add(
        'chaîne : juste et validée sans confirmation',
        f.grid,
        truth && result.status === 'verified',
      )
      byShape.add(
        'chaîne : fausse validée comme sûre',
        f.grid,
        result.status === 'verified' && !truth,
      )
      const doubtful = result.status === 'needs-review' ? result.doubtfulLines.length : ''
      rows.push([f.id, result.status, truth ? 'oui' : 'non', doubtful, ms.toFixed(0)])
    }
    print('\nChaîne complète (A, B, C avec le modèle livré, D)')
    print(table(['fixture', 'statut', 'grille juste', 'lignes à confirmer', 'ms'], rows))
    print(`  Grilles justes : ${right}/${OCR_FIXTURES.length}`)
    print(`  Lectures fausses validées comme sûres : ${wrongVerified} (doit rester à 0)`)
    expect(wrongVerified).toBe(0)
  })

  it('étape D : décodage sous contraintes sur un OCR simulé', () => {
    const SEEDS = 20
    const ERROR_COUNTS = [1, 3, 6]
    const rows: (string | number)[][] = []
    const wrongByErrors = new Map(ERROR_COUNTS.map((n) => [n, 0]))

    for (const f of OCR_FIXTURES) {
      for (const nErrors of ERROR_COUNTS) {
        const counts = {
          verified: 0,
          wrongVerified: 0,
          reviewTop: 0,
          reviewAlt: 0,
          reviewWrong: 0,
          failed: 0,
        }
        let solverCalls = 0
        const start = performance.now()
        for (let seed = 1; seed <= SEEDS; seed++) {
          const result = decodeClues(simulateOcr(f, nErrors, seed).hypotheses)
          solverCalls += result.stats.solverCalls
          if (result.status === 'verified') {
            if (isTruth(f, result.best!)) counts.verified++
            else counts.wrongVerified++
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
        wrongByErrors.set(nErrors, wrongByErrors.get(nErrors)! + counts.wrongVerified)
        rows.push([
          f.id,
          nErrors,
          counts.verified,
          counts.wrongVerified,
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
          'validé faux',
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
    const total = SEEDS * OCR_FIXTURES.length
    for (const [n, wrong] of wrongByErrors) {
      print(`  ${n} erreur(s) : ${wrong} lecture(s) fausse(s) validée(s) sur ${total}`)
    }
    print('')
    // Une seule erreur de lecture n'est jamais validée à tort ; avec plusieurs, des erreurs qui se
    // compensent peuvent former un autre puzzle valide : rare, toléré (au plus 1 %)
    expect(wrongByErrors.get(1)).toBe(0)
    for (const wrong of wrongByErrors.values()) expect(wrong).toBeLessThanOrEqual(total / 100)
  })

  it('bilan par forme de grille', () => {
    print('\nBilan par forme de grille (sur les mesures lancées)')
    print(byShape.table())
  })
})
