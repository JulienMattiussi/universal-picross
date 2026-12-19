import { computeClues } from './clues'
import { runWorker } from './runWorker'
import { adjustForUniqueness } from './uniqueness'
import type { PicrossPuzzle, SolutionGrid } from './types'

export type Difficulty = 'easy' | 'medium' | 'hard'

/**
 * Génère un puzzle picross avec solution unique dans un Web Worker.
 * Le thread UI reste libre. L'annulation via `signal` termine le worker immédiatement.
 */
export function generatePuzzle(
  size: number,
  difficulty: Difficulty = 'medium',
  maxAttempts = 100,
  signal?: AbortSignal,
): Promise<PicrossPuzzle> {
  return runWorker(
    () => new Worker(new URL('./generatorWorker.ts', import.meta.url), { type: 'module' }),
    { size, difficulty, maxAttempts },
    signal,
  )
}

const DENSITY: Record<Difficulty, [number, number]> = {
  easy: [0.45, 0.6],
  medium: [0.35, 0.65],
  hard: [0.25, 0.75],
}

/**
 * Tire une grille au hasard puis la retouche jusqu'à ce que la logique ligne par ligne suffise à
 * la résoudre : la solution est unique et se trouve sans deviner. Recommence avec une autre grille
 * si la retouche n'aboutit pas (rare). Synchrone : à lancer dans le worker.
 */
export function generateUniquePuzzle(
  size: number,
  difficulty: Difficulty,
  maxAttempts: number,
): PicrossPuzzle {
  const [minDensity, maxDensity] = DENSITY[difficulty]
  let last: SolutionGrid = []
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const density = minDensity + Math.random() * (maxDensity - minDensity)
    const grid = Array.from({ length: size }, () =>
      Array.from({ length: size }, () => Math.random() < density),
    )
    const { solution, unique } = adjustForUniqueness(grid, {
      maxFlips: size * size,
      stopWhenUnique: false,
    })
    last = solution
    if (unique) break
  }
  return puzzleFromSolution(last)
}

/**
 * Crée un puzzle depuis une grille solution existante (ex: import image).
 */
export function puzzleFromSolution(solution: SolutionGrid): PicrossPuzzle {
  const rows = solution.length
  const cols = solution[0]?.length ?? 0
  const clues = computeClues(solution)
  return { rows, cols, clues, solution }
}
