import { create } from 'zustand'
import { computeClues } from '@/lib/clues'
import type { CellState, GameStatus, PicrossPuzzle, PlayGrid } from '@/lib/types'

interface GameStore {
  puzzle: PicrossPuzzle | null
  grid: PlayGrid
  status: GameStatus
  elapsedSeconds: number
  cheated: boolean
  /** Picross de la picrossothèque en cours, null pour un puzzle généré. */
  libraryId: string | null
  /**
   * Grilles au début de chaque geste (toucher, glisser), pour annuler un geste d'un coup.
   * Le dernier élément peut être la grille actuelle elle-même : geste qui n'a rien changé.
   */
  history: PlayGrid[]

  // Actions
  loadPuzzle: (puzzle: PicrossPuzzle, libraryId?: string | null) => void
  fillCell: (row: number, col: number) => void
  markCell: (row: number, col: number) => void
  clearCell: (row: number, col: number) => void
  applyGrid: (grid: PlayGrid) => void
  reset: () => void
  beginStroke: () => void
  undo: () => void
  setStatus: (status: GameStatus) => void
  tick: () => void
}

function makeEmptyGrid(rows: number, cols: number): PlayGrid {
  return Array.from({ length: rows }, () => Array<CellState>(cols).fill('unknown'))
}

/**
 * Gagné quand les cases remplies respectent tous les indices : une autre grille que la solution
 * enregistrée compte aussi (puzzle ambigu joué quand même, solution d'un import).
 */
function checkWin(grid: PlayGrid, puzzle: PicrossPuzzle): boolean {
  const played = computeClues(grid.map((row) => row.map((cell) => cell === 'filled')))
  return JSON.stringify(played) === JSON.stringify(puzzle.clues)
}

const MAX_HISTORY = 200

/** Gestes à annuler : l'historique sans les gestes qui n'ont rien changé. */
export function undoableHistory(history: PlayGrid[], grid: PlayGrid): PlayGrid[] {
  return history.filter((g) => g !== grid)
}

export const useGameStore = create<GameStore>((set, get) => ({
  puzzle: null,
  grid: [],
  status: 'idle',
  elapsedSeconds: 0,
  cheated: false,
  libraryId: null,
  history: [],

  loadPuzzle: (puzzle, libraryId = null) => {
    set({
      puzzle,
      grid: makeEmptyGrid(puzzle.rows, puzzle.cols),
      status: 'playing',
      elapsedSeconds: 0,
      cheated: false,
      libraryId,
      history: [],
    })
  },

  fillCell: (row, col) => {
    const { grid, puzzle, status } = get()
    if (status !== 'playing' || !puzzle) return

    const newGrid = grid.map((r) => [...r]) as PlayGrid
    const current = newGrid[row][col]
    newGrid[row][col] =
      current === 'filled' ? 'unknown' : current === 'marked' ? 'marked' : 'filled'
    if (newGrid[row][col] === current) return

    const won = checkWin(newGrid, puzzle)
    set({ grid: newGrid, status: won ? 'solved' : 'playing' })
  },

  markCell: (row, col) => {
    const { grid, puzzle, status } = get()
    if (status !== 'playing' || !puzzle) return

    const newGrid = grid.map((r) => [...r]) as PlayGrid
    const current = newGrid[row][col]
    newGrid[row][col] =
      current === 'marked' ? 'unknown' : current === 'filled' ? 'filled' : 'marked'
    if (newGrid[row][col] === current) return

    set({ grid: newGrid })
  },

  clearCell: (row, col) => {
    const { grid, puzzle, status } = get()
    if (status !== 'playing' || !puzzle) return
    if (grid[row][col] === 'unknown') return

    const newGrid = grid.map((r) => [...r]) as PlayGrid
    newGrid[row][col] = 'unknown'
    set({ grid: newGrid })
  },

  applyGrid: (grid) => {
    const { puzzle } = get()
    if (!puzzle) return
    const won = checkWin(grid, puzzle)
    set({ grid, status: won ? 'solved' : 'playing' })
  },

  reset: () => {
    const { puzzle } = get()
    if (!puzzle) return
    set({
      grid: makeEmptyGrid(puzzle.rows, puzzle.cols),
      status: 'playing',
      elapsedSeconds: 0,
      cheated: false,
      history: [],
    })
  },

  beginStroke: () => {
    const { grid, history, status } = get()
    if (status !== 'playing' || history.at(-1) === grid) return
    set({ history: [...history, grid].slice(-MAX_HISTORY) })
  },

  undo: () => {
    const { grid, history, puzzle, status } = get()
    if (status !== 'playing' || !puzzle) return
    const undoable = undoableHistory(history, grid)
    const previous = undoable.at(-1)
    if (!previous) return
    set({
      grid: previous,
      history: undoable.slice(0, -1),
      status: checkWin(previous, puzzle) ? 'solved' : 'playing',
    })
  },

  setStatus: (status) => set({ status }),

  tick: () => set((s) => ({ elapsedSeconds: s.elapsedSeconds + 1 })),
}))
