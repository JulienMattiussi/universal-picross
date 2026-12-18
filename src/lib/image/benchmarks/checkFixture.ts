import { countSolutions, solve } from '@/lib/solver'
import type { Clue, PicrossPuzzle, SolutionGrid } from '@/lib/types'
import type { OcrFixture } from '@/lib/image/benchmarks/types'

export interface FixtureCheck {
  /** Nombre de lignes et de colonnes d'indices conforme à `size`. */
  sizeMatches: boolean
  rowTotal: number
  colTotal: number
  /** Lignes (L1…) et colonnes (C1…) dont les indices ne tiennent pas dans la grille. */
  overlongLines: string[]
  /** 0 = aucune solution, 1 = unique, 2 = au moins deux. */
  solutionCount: number
  solution: SolutionGrid | null
  /** Vrai seulement si tout est cohérent et la solution unique. */
  ok: boolean
}

const sum = (clue: Clue) => clue.reduce((a, b) => a + b, 0)

/** Place minimale occupée par un indice : ses blocs plus un blanc entre chaque. */
const minLength = (clue: Clue) => (sum(clue) === 0 ? 0 : sum(clue) + clue.length - 1)

export function fixtureToPuzzle(fixture: OcrFixture): PicrossPuzzle {
  return {
    rows: fixture.size.rows,
    cols: fixture.size.cols,
    clues: { rows: fixture.rowClues, cols: fixture.colClues },
  }
}

/**
 * Vérifie qu'une solution transcrite à la main est plausible : une faute de lecture rend
 * presque toujours les totaux incohérents ou le puzzle insoluble / ambigu.
 */
export function checkFixture(fixture: OcrFixture): FixtureCheck {
  const { rows, cols } = fixture.size
  const sizeMatches = fixture.rowClues.length === rows && fixture.colClues.length === cols
  const rowTotal = fixture.rowClues.reduce((acc, c) => acc + sum(c), 0)
  const colTotal = fixture.colClues.reduce((acc, c) => acc + sum(c), 0)
  const overlongLines = [
    ...fixture.rowClues.flatMap((c, i) => (minLength(c) > cols ? [`L${i + 1}`] : [])),
    ...fixture.colClues.flatMap((c, j) => (minLength(c) > rows ? [`C${j + 1}`] : [])),
  ]

  const consistent = sizeMatches && rowTotal === colTotal && overlongLines.length === 0
  const puzzle = fixtureToPuzzle(fixture)
  const solutionCount = consistent ? countSolutions(puzzle, 2) : 0
  const solution = solutionCount > 0 ? solve(puzzle) : null

  return {
    sizeMatches,
    rowTotal,
    colTotal,
    overlongLines,
    solutionCount,
    solution,
    ok: consistent && solutionCount === 1,
  }
}
