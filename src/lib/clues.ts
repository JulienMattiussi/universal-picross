import type { CellState, Clue, Clues, SolutionGrid } from './types'

export type ClueStatus = 'normal' | 'completed' | 'impossible'

/**
 * Calcule les indices d'une ligne (séquences de cases remplies consécutives).
 * Retourne [0] si la ligne est vide.
 */
export function computeLineClue(line: boolean[]): Clue {
  const groups: number[] = []
  let count = 0

  for (const cell of line) {
    if (cell) {
      count++
    } else if (count > 0) {
      groups.push(count)
      count = 0
    }
  }
  if (count > 0) groups.push(count)

  return groups.length > 0 ? groups : [0]
}

/**
 * Calcule tous les indices (lignes + colonnes) d'une grille solution.
 */
export function computeClues(grid: SolutionGrid): Clues {
  const rows = grid.length
  const cols = grid[0]?.length ?? 0

  const rowClues = grid.map((row) => computeLineClue(row))

  const colClues = Array.from({ length: cols }, (_, c) => {
    const col = Array.from({ length: rows }, (_, r) => grid[r][c])
    return computeLineClue(col)
  })

  return { rows: rowClues, cols: colClues }
}

/**
 * Calcule la longueur minimale d'une ligne pour un indice donné.
 * Ex: [3, 1] → 3 + 1 + 1 (espace) = 5
 */
export function minLineLength(clue: Clue): number {
  if (clue.length === 1 && clue[0] === 0) return 0
  return clue.reduce((sum, n) => sum + n, 0) + (clue.length - 1)
}

/**
 * Positions de départ encore possibles de chaque bloc d'une ligne, compte tenu des cases jouées
 * (`true` remplie, `false` vide ou croix, `null` inconnue) : le bloc y tient, et les autres blocs
 * peuvent se placer avant et après en couvrant toutes les cases remplies.
 */
export function feasibleStarts(blocks: number[], line: (boolean | null)[]): number[][] {
  const n = line.length
  const k = blocks.length
  const noFilled = (from: number, to: number) => !line.slice(from, to).includes(true)
  const fits = (s: number, len: number) => !line.slice(s, s + len).includes(false)

  // before[j][i] : les blocs 0..j-1 se placent dans [0, i) en couvrant ses cases remplies
  const before = Array.from({ length: k + 1 }, () => Array<boolean>(n + 1).fill(false))
  for (let j = 0; j <= k; j++) {
    for (let i = 0; i <= n; i++) {
      if (j === 0) {
        before[j][i] = noFilled(0, i)
        continue
      }
      const len = blocks[j - 1]
      const s = i - len
      const endsHere =
        s >= 0 && fits(s, len) && (s === 0 ? j === 1 : line[s - 1] !== true && before[j - 1][s - 1])
      before[j][i] = endsHere || (i > 0 && line[i - 1] !== true && before[j][i - 1])
    }
  }

  // after[j][i] : les blocs j..k-1 se placent dans [i, n) en couvrant ses cases remplies
  const after = Array.from({ length: k + 1 }, () => Array<boolean>(n + 1).fill(false))
  for (let j = k; j >= 0; j--) {
    for (let i = n; i >= 0; i--) {
      if (j === k) {
        after[j][i] = noFilled(i, n)
        continue
      }
      const e = i + blocks[j]
      const startsHere =
        e <= n &&
        fits(i, blocks[j]) &&
        (e === n ? j === k - 1 : line[e] !== true && after[j + 1][e + 1])
      after[j][i] = startsHere || (i < n && line[i] !== true && after[j][i + 1])
    }
  }

  return blocks.map((len, j) => {
    const starts: number[] = []
    for (let s = 0; s + len <= n; s++) {
      const e = s + len
      const okBefore = s === 0 ? j === 0 : line[s - 1] !== true && before[j][s - 1]
      const okAfter = e === n ? j === k - 1 : line[e] !== true && after[j + 1][e + 1]
      if (fits(s, len) && okBefore && okAfter) starts.push(s)
    }
    return starts
  })
}

/**
 * Détermine le statut de chaque indice d'une ligne en fonction des cases jouées.
 *
 * - `completed` : à toutes les positions que le bloc peut encore occuper, ses cases sont déjà
 *   remplies (pas besoin de croix autour ; un groupe de la bonne taille mal placé ne compte pas).
 * - `impossible` : la ligne ne peut plus être complétée avec les cases jouées (aucun
 *   placement des blocs compatible : espace insuffisant, groupe trop grand…).
 * - `normal` : ni l'un ni l'autre.
 */
export function getClueStatuses(clue: Clue, cells: CellState[]): ClueStatus[] {
  // Indice [0] = ligne vide
  if (clue.length === 1 && clue[0] === 0) {
    if (cells.some((c) => c === 'filled')) return ['impossible']
    if (cells.every((c) => c !== 'unknown')) return ['completed']
    return ['normal']
  }

  const line = cells.map((c) => (c === 'filled' ? true : c === 'unknown' ? null : false))
  const starts = feasibleStarts(clue, line)
  // Plus aucun placement possible : la ligne ne peut plus être complétée
  if (starts.some((s) => s.length === 0)) return clue.map(() => 'impossible')
  // Complété : partout où le bloc peut encore être, ses cases sont déjà toutes remplies
  return clue.map((len, j) =>
    starts[j].every((s) => line.slice(s, s + len).every((v) => v === true))
      ? 'completed'
      : 'normal',
  )
}
