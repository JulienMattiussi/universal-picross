import { describe, expect, it } from 'vitest'
import { computeClues } from '@/lib/clues'
import { generateUniquePuzzle } from '@/lib/generator'
import { countSolutions, deduce } from '@/lib/solver'
import { adjustForUniqueness } from '@/lib/uniqueness'

describe('adjustForUniqueness', () => {
  it('ne touche pas un dessin déjà unique', () => {
    const solution = [
      [false, true, false],
      [true, true, true],
      [false, true, false],
    ]
    const result = adjustForUniqueness(solution, {
      maxFlips: 10,
      margin: solution.map((r) => r.map(() => 0.5)),
      stopWhenUnique: true,
    })
    expect(result).toEqual({ solution, unique: true, flipped: [] })
  })

  it('inverse la case indécise la plus proche du seuil', () => {
    const diagonal = [
      [true, false],
      [false, true],
    ]
    const margin = [
      [0.4, 0.3],
      [0.05, 0.4],
    ]
    const result = adjustForUniqueness(diagonal, { maxFlips: 10, margin, stopWhenUnique: true })
    expect(result.flipped).toEqual([[1, 0]])
    expect(result.unique).toBe(true)
    expect(result.solution).toEqual([
      [true, false],
      [true, true],
    ])
  })

  it('rend uniques des dessins aléatoires en ne changeant que les cases annoncées', () => {
    let seed = 7
    const random = () => (seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31
    for (let k = 0; k < 5; k++) {
      const solution = Array.from({ length: 10 }, () =>
        Array.from({ length: 10 }, () => random() < 0.5),
      )
      const margin = solution.map((row) => row.map(() => random()))
      const result = adjustForUniqueness(solution, { maxFlips: 40, margin, stopWhenUnique: true })

      const puzzle = { rows: 10, cols: 10, clues: computeClues(result.solution) }
      expect(result.unique).toBe(countSolutions(puzzle) === 1)
      expect(result.unique).toBe(true)
      const changed = result.solution.flatMap((row, r) =>
        row.flatMap((cell, c) => (cell !== solution[r][c] ? [[r, c]] : [])),
      )
      expect(changed.sort()).toEqual([...result.flipped].sort())
    }
  })
})

describe('deduce', () => {
  it('laisse indécises les cases que la logique ligne par ligne ne fixe pas', () => {
    const clues = computeClues([
      [true, false],
      [false, true],
    ])
    expect(deduce({ rows: 2, cols: 2, clues })).toEqual([
      [null, null],
      [null, null],
    ])
  })
})

describe('generateUniquePuzzle', () => {
  it('rend des puzzles à solution unique, résolubles ligne par ligne', () => {
    for (const [size, difficulty] of [
      [10, 'easy'],
      [15, 'medium'],
      [20, 'hard'],
    ] as const) {
      const puzzle = generateUniquePuzzle(size, difficulty, 20)
      expect(computeClues(puzzle.solution!)).toEqual(puzzle.clues)
      expect(deduce(puzzle)!.flat()).not.toContain(null)
      expect(countSolutions(puzzle)).toBe(1)
    }
  })
})

describe('adjustForUniqueness sans solveur complet', () => {
  it('retouche jusqu’à ce que la logique ligne par ligne suffise', () => {
    const diagonal = [
      [true, false, false],
      [false, true, false],
      [false, false, true],
    ]
    const result = adjustForUniqueness(diagonal, { maxFlips: 9, stopWhenUnique: false })
    expect(result.unique).toBe(true)
    const puzzle = { rows: 3, cols: 3, clues: computeClues(result.solution) }
    expect(deduce(puzzle)!.flat()).not.toContain(null)
  })
})
