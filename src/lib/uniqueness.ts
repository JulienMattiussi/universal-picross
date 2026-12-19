import { computeClues } from './clues'
import { countSolutions, deduce } from './solver'
import type { PicrossPuzzle, SolutionGrid } from './types'

export interface UniquenessOptions {
  /** Nombre maximal de cases inversées. */
  maxFlips: number
  /**
   * Coût visuel d'inverser chaque case : la case indécise la moins chère est inversée d'abord.
   * Sans lui, le choix est aléatoire.
   */
  margin?: number[][]
  /**
   * S'arrêter dès que le solveur complet ne trouve qu'une solution (moins de cases inversées,
   * mais lent sur les grandes grilles très ambiguës). Sinon, continuer jusqu'à ce que la logique
   * ligne par ligne suffise : rapide, et le puzzle se résout sans deviner.
   */
  stopWhenUnique: boolean
}

export interface UniquenessResult {
  solution: SolutionGrid
  unique: boolean
  /** Cases inversées par rapport à la grille d'origine. */
  flipped: [number, number][]
}

function toPuzzle(solution: SolutionGrid): PicrossPuzzle {
  return { rows: solution.length, cols: solution[0].length, clues: computeClues(solution) }
}

/**
 * Retouche une grille pour que son picross ait une solution unique. À chaque tour, la logique
 * ligne par ligne laisse des cases indécises : l'ambiguïté est là. On en inverse une (la moins
 * chère selon `margin`, jamais deux fois la même), ce qui change les indices autour d'elle, et on
 * recommence.
 */
export function adjustForUniqueness(
  original: SolutionGrid,
  options: UniquenessOptions,
): UniquenessResult {
  const { maxFlips, margin, stopWhenUnique } = options
  const solution = original.map((row) => [...row])
  const flipped: [number, number][] = []
  const touched = new Set<string>()

  for (;;) {
    const puzzle = toPuzzle(solution)
    const deduced = deduce(puzzle)
    if (!deduced) throw new Error('Indices incohérents avec leur propre grille')

    const candidates: [number, number][] = []
    let undecided = 0
    for (let r = 0; r < deduced.length; r++) {
      for (let c = 0; c < deduced[r].length; c++) {
        if (deduced[r][c] !== null) continue
        undecided++
        if (!touched.has(`${r},${c}`)) candidates.push([r, c])
      }
    }

    if (undecided === 0) return { solution, unique: true, flipped }
    const unique = stopWhenUnique && countSolutions(puzzle) === 1
    if (unique || candidates.length === 0 || flipped.length >= maxFlips) {
      // Sans le solveur complet, une grille encore indécise est tenue pour ambiguë
      return { solution, unique, flipped }
    }
    const [r, c] = margin
      ? candidates.reduce((best, cell) =>
          margin[cell[0]][cell[1]] < margin[best[0]][best[1]] ? cell : best,
        )
      : candidates[Math.floor(Math.random() * candidates.length)]
    solution[r][c] = !solution[r][c]
    touched.add(`${r},${c}`)
    flipped.push([r, c])
  }
}
