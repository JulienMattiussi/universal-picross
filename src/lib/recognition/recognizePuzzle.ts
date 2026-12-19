import { puzzleFromSolution } from '@/lib/generator'
import { countSolutions, solve } from '@/lib/solver'
import type { PicrossPuzzle } from '@/lib/types'
import { segmentClues } from '@/lib/recognition/clueNumbers'
import { decodeClues } from '@/lib/recognition/decode'
import { detectGrid } from '@/lib/recognition/detectGrid'
import type { GridLattice } from '@/lib/recognition/gridLattice'
import { detectGridFromHint } from '@/lib/recognition/hintedLattice'
import { clueHypotheses } from '@/lib/recognition/readClues'
import type { Box, DecodeResult, GridHint, LineRef, Raster } from '@/lib/recognition/types'

/**
 * Les étapes de la reconnaissance telles que l'interface les enchaîne : trouver la grille (seule,
 * ou d'après les deux cases touchées), la faire confirmer, lire les indices, faire confirmer les
 * lignes douteuses, puis vérifier les indices corrigés.
 */

export interface LocatedGrid {
  /** Image redressée : la grille y est droite, les traits de `lattice` sont dans ses pixels. */
  rectified: Raster
  lattice: GridLattice | null
  ms: number
}

export function locateGrid(raster: Raster, hint?: GridHint): LocatedGrid {
  const start = performance.now()
  const { rectified, lattice } = hint ? detectGridFromHint(raster, hint) : detectGrid(raster)
  return { rectified: rectified.raster, lattice, ms: performance.now() - start }
}

/** Une ligne ou une colonne telle que l'interface la montre pour confirmation. */
export interface ReviewLine {
  line: LineRef
  /** Zone de ses indices dans l'image redressée. */
  box: Box
  /** Lectures proposées, la retenue en premier. */
  proposals: number[][]
}

export interface PuzzleReading {
  decode: DecodeResult
  /** Toutes les lignes, puis toutes les colonnes. */
  lines: ReviewLine[]
  ms: number
}

/** Lectures proposées par ligne : la retenue, celles des combinaisons rivales, puis l'OCR. */
const PROPOSALS = 4

export function readPuzzle(rectified: Raster, lattice: GridLattice): PuzzleReading {
  const start = performance.now()
  const { ink, numbers } = segmentClues(rectified, lattice)
  const hypotheses = clueHypotheses(numbers, ink)
  const decode = decodeClues(hypotheses)
  const proposals = (axis: 'rows' | 'cols', index: number) => {
    const all = [
      ...(decode.best ? [decode.best[axis][index]] : []),
      ...decode.alternatives.map((a) => a[axis][index]),
      ...hypotheses[axis][index].map((h) => h.clue),
    ]
    const seen = new Set<string>()
    return all
      .filter((clue) => {
        const key = clue.join(' ')
        if (seen.has(key)) return false
        seen.add(key)
        return true
      })
      .slice(0, PROPOSALS)
  }
  const lines = [
    ...ink.rows.map((s, i) => ({ line: s.line, box: s.box, proposals: proposals('rows', i) })),
    ...ink.cols.map((s, i) => ({ line: s.line, box: s.box, proposals: proposals('cols', i) })),
  ]
  return { decode, lines, ms: performance.now() - start }
}

/** Lignes à faire confirmer : douteuses, ou qui diffèrent d'une combinaison rivale ; toutes en cas d'échec. */
export function linesToReview(reading: PuzzleReading): LineRef[] {
  const { decode, lines } = reading
  if (decode.status === 'failed') return lines.map((l) => l.line)
  const refs = [...decode.doubtfulLines, ...decode.alternatives.flatMap((a) => a.differingLines)]
  return lines
    .map((l) => l.line)
    .filter((ref) => refs.some((r) => r.axis === ref.axis && r.index === ref.index))
}

/** Indice saisi à la main : nombres séparés par des espaces (ou virgules) ; vide ou « 0 » : ligne vide. */
export function parseClue(text: string): number[] | null {
  const parts = text.split(/[\s,;.]+/).filter(Boolean)
  if (parts.length === 0) return [0]
  if (!parts.every((p) => /^\d+$/.test(p))) return null
  const clue = parts.map(Number)
  if (clue.length === 1 && clue[0] === 0) return [0]
  return clue.includes(0) ? null : clue
}

export const formatClue = (clue: number[]) => clue.join(' ')

export type CluesCheck =
  { ok: true; puzzle: PicrossPuzzle } | { ok: false; reason: 'no-solution' | 'several-solutions' }

/** Puzzle jouable seulement si les indices ont une solution, et une seule. */
export function puzzleFromClues(rows: number[][], cols: number[][]): CluesCheck {
  const puzzle = puzzleFromSolution(
    Array.from({ length: rows.length }, () => Array<boolean>(cols.length).fill(false)),
  )
  puzzle.clues = { rows, cols }
  const count = countSolutions(puzzle, 2)
  if (count === 0) return { ok: false, reason: 'no-solution' }
  if (count > 1) return { ok: false, reason: 'several-solutions' }
  const solution = solve(puzzle)
  if (!solution) return { ok: false, reason: 'no-solution' }
  puzzle.solution = solution
  return { ok: true, puzzle }
}
