import { computeClues } from './clues'
import type { PhotoGrid } from './photoToPuzzle'
import { countSolutions, deduce } from './solver'
import type { PicrossPuzzle, SolutionGrid } from './types'

export interface UniquenessResult {
  solution: SolutionGrid
  unique: boolean
  /** Cases inversées par rapport au dessin d'origine. */
  flipped: [number, number][]
}

function toPuzzle(solution: SolutionGrid): PicrossPuzzle {
  return { rows: solution.length, cols: solution[0].length, clues: computeClues(solution) }
}

/**
 * Retouche un dessin pour que son picross ait une solution unique, en changeant le dessin le moins
 * visiblement possible. À chaque tour, la logique ligne par ligne laisse des cases indécises :
 * l'ambiguïté est là. On inverse celle dont la luminosité était la plus proche du seuil (jamais
 * deux fois la même), ce qui change les indices autour d'elle, et on recommence, jusqu'à ce que
 * le solveur complet ne trouve plus qu'une solution.
 */
export function adjustForUniqueness(photo: PhotoGrid, maxFlips: number): UniquenessResult {
  const solution = photo.solution.map((row) => [...row])
  const flipped: [number, number][] = []
  const touched = new Set<string>()

  for (;;) {
    const puzzle = toPuzzle(solution)
    const deduced = deduce(puzzle)
    if (!deduced) throw new Error('Indices incohérents avec leur propre grille')

    let best: [number, number] | null = null
    let bestMargin = Infinity
    let undecided = 0
    for (let r = 0; r < deduced.length; r++) {
      for (let c = 0; c < deduced[r].length; c++) {
        if (deduced[r][c] !== null) continue
        undecided++
        if (!touched.has(`${r},${c}`) && photo.margin[r][c] < bestMargin) {
          best = [r, c]
          bestMargin = photo.margin[r][c]
        }
      }
    }

    if (undecided === 0) return { solution, unique: true, flipped }
    const unique = countSolutions(puzzle) === 1
    if (unique || best === null || flipped.length >= maxFlips) return { solution, unique, flipped }
    const [r, c] = best
    solution[r][c] = !solution[r][c]
    touched.add(`${r},${c}`)
    flipped.push([r, c])
  }
}
