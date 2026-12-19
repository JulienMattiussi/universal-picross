import { describe, it, expect } from 'vitest'
import { decodeClues } from '@/lib/recognition/decode'
import { countSolutions } from '@/lib/solver'
import { computeClues } from '@/lib/clues'
import { OCR_FIXTURES } from '@/lib/image/benchmarks'
import { freePicross2c } from '@/lib/image/benchmarks/fixtures/freePicross2c'
import { easyPicross10x10 } from '@/lib/image/benchmarks/fixtures/easyPicross10x10'
import type { ClueHypotheses, LineHypothesis } from '@/lib/recognition/types'
import { makeRng, simulateOcr } from '../helpers/simulateOcr'

const certain = (clues: number[][]): LineHypothesis[][] =>
  clues.map((clue) => [{ clue, logProb: 0 }])

const perfectReading: ClueHypotheses = {
  size: freePicross2c.size,
  rows: certain(freePicross2c.rowClues),
  cols: certain(freePicross2c.colClues),
}

describe('decodeClues', () => {
  it('valide une lecture parfaite sans rien corriger', () => {
    const result = decodeClues(perfectReading)
    expect(result.status).toBe('verified')
    expect(result.corrections).toEqual([])
    expect(result.best?.rows).toEqual(freePicross2c.rowClues)
  })

  it('corrige un chiffre mal lu grâce aux totaux et à l\u2019unicité (L1 : "2" lu au lieu de "6")', () => {
    const rows = certain(freePicross2c.rowClues)
    rows[0] = [
      { clue: [2], logProb: -0.05 },
      { clue: [6], logProb: -1.6 },
    ]
    const result = decodeClues({ ...perfectReading, rows })
    // Corrigé, mais à faire confirmer : la correction vient des règles, pas de l'OCR
    expect(result.status).toBe('needs-review')
    expect(result.best?.rows[0]).toEqual([6])
    expect(result.corrections).toEqual([{ axis: 'row', index: 0 }])
    expect(result.doubtfulLines).toEqual([{ axis: 'row', index: 0 }])
  })

  it('écarte une lecture qui ne tient pas dans la ligne ("22" sur 15 cases)', () => {
    const rows = certain(freePicross2c.rowClues)
    rows[10] = [
      { clue: [22], logProb: -0.01 },
      { clue: [2, 2], logProb: -2 },
    ]
    const result = decodeClues({ ...perfectReading, rows })
    expect(result.status).toBe('verified')
    expect(result.best?.rows[10]).toEqual([2, 2])
  })

  it('fait confirmer quand la recherche est interrompue avant d\u2019écarter les rivales proches', () => {
    const rows = certain(freePicross2c.rowClues)
    // Rivale assez proche pour devoir être examinée, assez loin pour laisser la ligne sûre
    rows[0] = [
      { clue: [6], logProb: 0 },
      { clue: [2], logProb: -2.5 },
    ]
    const reading = { ...perfectReading, rows }
    expect(decodeClues(reading).status).toBe('verified')
    const interrupted = decodeClues(reading, { maxSolverCalls: 1 })
    expect(interrupted.status).toBe('needs-review')
    expect(interrupted.best?.rows[0]).toEqual([6])
  })

  it('échoue quand la bonne lecture n\u2019est proposée nulle part', () => {
    const rows = certain(freePicross2c.rowClues)
    rows[0] = [{ clue: [5], logProb: 0 }]
    const result = decodeClues({ ...perfectReading, rows })
    expect(result.status).toBe('failed')
    expect(result.best).toBeNull()
  })

  it('signale une ambiguïté quand deux lectures proches donnent chacune un puzzle valide', () => {
    // 2×2 : [[2],[1]] / [[2],[1]] et [[1],[2]] / [[1],[2]] sont deux puzzles valides.
    const result = decodeClues({
      size: { rows: 2, cols: 2 },
      rows: [
        [
          { clue: [2], logProb: -0.1 },
          { clue: [1], logProb: -0.3 },
        ],
        [
          { clue: [1], logProb: -0.1 },
          { clue: [2], logProb: -0.3 },
        ],
      ],
      cols: [
        [
          { clue: [2], logProb: -0.1 },
          { clue: [1], logProb: -0.3 },
        ],
        [
          { clue: [1], logProb: -0.1 },
          { clue: [2], logProb: -0.3 },
        ],
      ],
    })
    expect(result.status).toBe('needs-review')
    expect(result.alternatives.length).toBeGreaterThan(0)
  })

  it('fait confirmer des lignes peu sûres même quand leurs erreurs se compensent', () => {
    // Cas réel du banc : trois colonnes mal lues dont les écarts (+1, -2, +1) s'annulent et
    // qui forment, par hasard, un autre puzzle à solution unique.
    const cols = certain(easyPicross10x10.colClues)
    cols[1] = [
      { clue: [3, 2], logProb: -0.1 },
      { clue: [2, 2], logProb: -1.73 },
    ]
    cols[3] = [
      { clue: [1, 1], logProb: -0.1 },
      { clue: [2, 1, 1], logProb: -1.13 },
    ]
    cols[4] = [
      { clue: [3, 5], logProb: -0.13 },
      { clue: [2, 5], logProb: -1.98 },
    ]
    const result = decodeClues({
      size: easyPicross10x10.size,
      rows: certain(easyPicross10x10.rowClues),
      cols,
    })
    expect(result.status).toBe('needs-review')
    expect(result.doubtfulLines).toEqual([
      { axis: 'col', index: 1 },
      { axis: 'col', index: 3 },
      { axis: 'col', index: 4 },
    ])
  })

  it('trouve la même combinaison qu\u2019une recherche exhaustive (petites grilles aléatoires)', () => {
    const rng = makeRng(7)
    for (let t = 0; t < 30; t++) {
      const size = 3 + (t % 2)
      const solution = Array.from({ length: size }, () =>
        Array.from({ length: size }, () => rng() < 0.6),
      )
      const truth = computeClues(solution)
      const noisy = (clue: number[]): LineHypothesis[] => {
        const alt = clue[0] === 0 ? [1] : clue.map((n) => (rng() < 0.5 ? Math.max(1, n - 1) : n))
        return [
          { clue, logProb: -rng() * 2 },
          { clue: alt, logProb: -rng() * 2 },
        ]
      }
      const input: ClueHypotheses = {
        size: { rows: size, cols: size },
        rows: truth.rows.map(noisy),
        cols: truth.cols.map(noisy),
      }

      // Recherche exhaustive : meilleure combinaison à solution unique
      const lines = [...input.rows, ...input.cols]
      let best: { logProb: number } | null = null
      for (let mask = 0; mask < 1 << lines.length; mask++) {
        const pickH = lines.map((h, i) => h[(mask >> i) & 1])
        const rows = pickH.slice(0, size).map((h) => h.clue)
        const cols = pickH.slice(size).map((h) => h.clue)
        const fitsAll = [...rows, ...cols].every(
          (c) => c[0] === 0 || c.reduce((a, b) => a + b, 0) + c.length - 1 <= size,
        )
        if (!fitsAll) continue
        if (countSolutions({ rows: size, cols: size, clues: { rows, cols } }) !== 1) continue
        const logProb = pickH.reduce((a, h) => a + h.logProb, 0)
        if (!best || logProb > best.logProb) best = { logProb }
      }

      const result = decodeClues(input, {
        maxSolverCalls: 10_000,
        maxStates: 100_000,
        maxMs: Infinity,
      })
      if (best === null) {
        expect(result.status).toBe('failed')
      } else {
        expect(result.best?.logProb).toBeCloseTo(best.logProb, 9)
      }
    }
  })
})

// Avec l'OCR simulé, un résultat « vérifié » est toujours juste. Sinon le décodeur doit faire
// confirmer, avec la bonne lecture en tête ou parmi les alternatives.
describe.each(OCR_FIXTURES)('decodeClues sur la fixture $id avec 3 erreurs simulées', (fixture) => {
  it('ne valide jamais une lecture fausse', () => {
    const same = (a: number[][], b: number[][]) => JSON.stringify(a) === JSON.stringify(b)
    const isTruth = (d: { rows: number[][]; cols: number[][] }) =>
      same(d.rows, fixture.rowClues) && same(d.cols, fixture.colClues)

    for (const seed of [1, 2, 3, 4, 5]) {
      const { hypotheses } = simulateOcr(fixture, 3, seed)
      const result = decodeClues(hypotheses)
      expect(result.status).not.toBe('failed')
      if (result.status === 'verified') {
        expect(isTruth(result.best!)).toBe(true)
      } else {
        expect([result.best!, ...result.alternatives].some(isTruth)).toBe(true)
      }
    }
  })
})
