import type { Clue, PicrossPuzzle, SolutionGrid } from './types'

// Valeur interne d'une case : true = remplie, false = vide, null = inconnu
type MaybeCell = boolean | null
type WorkGrid = MaybeCell[][]

/**
 * Détermine les cases certaines d'une ligne : une case est sûre si elle a la même valeur dans
 * tous les placements compatibles des blocs. Retourne null si aucun placement n'est possible.
 *
 * Programmation dynamique en O(blocs × longueur × taille de bloc) au lieu d'énumérer les
 * placements (combinatoire : ~10^5 pour une ligne de 30 cases à 10 blocs).
 * Un état (j, i) signifie : les j premiers blocs sont posés, la prochaine case libre est i.
 */
export function solveLine(clue: Clue, line: MaybeCell[]): MaybeCell[] | null {
  const n = line.length
  const blocks = clue.length === 1 && clue[0] === 0 ? [] : clue
  const k = blocks.length

  // Fin du bloc j posé en i : position suivante, ou -1 si le bloc ne peut pas être posé là.
  const placeAt = (j: number, i: number): number => {
    const end = i + blocks[j]
    if (end > n) return -1
    for (let p = i; p < end; p++) if (line[p] === false) return -1
    if (end === n) return n
    return line[end] === true ? -1 : end + 1
  }

  // canFinish[j][i] : depuis l'état (j, i), on peut poser les blocs restants.
  const canFinish = Array.from({ length: k + 1 }, () => Array<boolean>(n + 2).fill(false))
  for (let i = n; i >= 0; i--)
    canFinish[k][i] = i === n || (line[i] !== true && canFinish[k][i + 1])
  for (let j = k - 1; j >= 0; j--) {
    for (let i = n - 1; i >= 0; i--) {
      const next = placeAt(j, i)
      canFinish[j][i] =
        (line[i] !== true && canFinish[j][i + 1]) || (next >= 0 && canFinish[j + 1][next])
    }
  }
  if (!canFinish[0][0]) return null

  // Parcours avant des seuls états atteignables ET menant à une solution.
  const reached = Array.from({ length: k + 1 }, () => Array<boolean>(n + 1).fill(false))
  reached[0][0] = true
  const canFill = Array<boolean>(n).fill(false)
  const canEmpty = Array<boolean>(n).fill(false)
  for (let i = 0; i <= n; i++) {
    for (let j = 0; j <= k; j++) {
      if (!reached[j][i] || !canFinish[j][i] || i === n) continue
      if (line[i] !== true && canFinish[j][i + 1]) {
        canEmpty[i] = true
        reached[j][i + 1] = true
      }
      if (j < k) {
        const next = placeAt(j, i)
        if (next >= 0 && canFinish[j + 1][next]) {
          for (let p = i; p < i + blocks[j]; p++) canFill[p] = true
          if (next > i + blocks[j]) canEmpty[i + blocks[j]] = true
          reached[j + 1][next] = true
        }
      }
    }
  }

  return Array.from({ length: n }, (_, i) => {
    if (canFill[i] && !canEmpty[i]) return true
    if (canEmpty[i] && !canFill[i]) return false
    return line[i]
  })
}

/**
 * Résout un picross par propagation de contraintes itérative + backtracking.
 * Retourne la grille solution ou null si impossible.
 */
export function solve(puzzle: PicrossPuzzle): SolutionGrid | null {
  const { rows, cols } = puzzle
  const grid: WorkGrid = Array.from({ length: rows }, () => Array<MaybeCell>(cols).fill(null))
  return propagateAndSolve(grid, puzzle)
}

/**
 * Ce que la seule logique ligne par ligne déduit d'un picross : `null` pour une case indécise.
 * Retourne null si les indices se contredisent.
 */
export function deduce(puzzle: PicrossPuzzle): (boolean | null)[][] | null {
  const { rows, cols } = puzzle
  const grid: WorkGrid = Array.from({ length: rows }, () => Array<MaybeCell>(cols).fill(null))
  return propagate(grid, puzzle) ? grid : null
}

/**
 * Compte les solutions d'un picross, en s'arrêtant dès `limit` atteint.
 * `countSolutions(p) === 1` signifie que le puzzle a une solution unique.
 */
export function countSolutions(puzzle: PicrossPuzzle, limit = 2): number {
  const { rows, cols } = puzzle
  const grid: WorkGrid = Array.from({ length: rows }, () => Array<MaybeCell>(cols).fill(null))
  return countFrom(grid, puzzle, limit)
}

function countFrom(grid: WorkGrid, puzzle: PicrossPuzzle, limit: number): number {
  if (!propagate(grid, puzzle)) return 0
  const unknownCell = findUnknown(grid, puzzle.rows, puzzle.cols)
  if (!unknownCell) return 1
  const [r, c] = unknownCell
  let total = 0
  for (const value of [true, false] as const) {
    const newGrid = cloneGrid(grid)
    newGrid[r][c] = value
    total += countFrom(newGrid, puzzle, limit - total)
    if (total >= limit) break
  }
  return total
}

/**
 * Propagation de contraintes ligne par ligne, en place, jusqu'à stabilité.
 * Retourne false si une ligne devient impossible.
 */
function propagate(grid: WorkGrid, puzzle: PicrossPuzzle): boolean {
  const { rows, cols, clues } = puzzle
  let changed = true

  while (changed) {
    changed = false

    for (let r = 0; r < rows; r++) {
      const result = solveLine(clues.rows[r], grid[r])
      if (!result) return false
      for (let c = 0; c < cols; c++) {
        if (grid[r][c] === null && result[c] !== null) {
          grid[r][c] = result[c]
          changed = true
        }
      }
    }

    for (let c = 0; c < cols; c++) {
      const col: MaybeCell[] = grid.map((row) => row[c])
      const result = solveLine(clues.cols[c], col)
      if (!result) return false
      for (let r = 0; r < rows; r++) {
        if (grid[r][c] === null && result[r] !== null) {
          grid[r][c] = result[r]
          changed = true
        }
      }
    }
  }
  return true
}

function propagateAndSolve(grid: WorkGrid, puzzle: PicrossPuzzle): SolutionGrid | null {
  if (!propagate(grid, puzzle)) return null

  const unknownCell = findUnknown(grid, puzzle.rows, puzzle.cols)
  if (unknownCell) {
    return backtrack(grid, puzzle, unknownCell)
  }

  return grid.map((row) => row.map((cell) => cell === true))
}

function findUnknown(grid: WorkGrid, rows: number, cols: number): [number, number] | null {
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (grid[r][c] === null) return [r, c]
    }
  }
  return null
}

function cloneGrid(grid: WorkGrid): WorkGrid {
  return grid.map((row) => [...row])
}

function backtrack(
  grid: WorkGrid,
  puzzle: PicrossPuzzle,
  [r, c]: [number, number],
): SolutionGrid | null {
  for (const value of [true, false] as const) {
    const newGrid = cloneGrid(grid)
    newGrid[r][c] = value
    const solved = propagateAndSolve(newGrid, puzzle)
    if (solved) return solved
  }
  return null
}
