import { countSolutions } from '@/lib/solver'
import type {
  ClueHypotheses,
  DecodeResult,
  DecodedClues,
  LineHypothesis,
  LineRef,
} from '@/lib/recognition/types'

export interface DecodeOptions {
  /** Nombre maximal d'appels au solveur (le poste le plus coûteux). */
  maxSolverCalls?: number
  /** Nombre maximal de combinaisons examinées. */
  maxStates?: number
  /** Temps maximal de recherche, en millisecondes (sur téléphone, le solveur est bien plus lent). */
  maxMs?: number
  /**
   * Écart de log-probabilité sous lequel une deuxième combinaison valide rend le résultat
   * ambigu. ln(20) : la meilleure doit être au moins 20 fois plus probable que la suivante.
   */
  ambiguityMargin?: number
  /**
   * Poids minimal, parmi les lectures recevables d'une ligne (probabilités normalisées entre
   * elles), d'une lecture corrigée par le décodage pour que la ligne compte comme sûre. Une ligne
   * gardée à sa meilleure lecture est sûre dès que les contraintes écartent les autres.
   */
  minLineConfidence?: number
}

const DEFAULTS: Required<DecodeOptions> = {
  maxSolverCalls: 300,
  maxStates: 50_000,
  maxMs: 2000,
  ambiguityMargin: Math.log(20),
  minLineConfidence: 0.9,
}

const isEmptyClue = (clue: number[]) => clue.length === 1 && clue[0] === 0
const clueSum = (clue: number[]) => clue.reduce((a, b) => a + b, 0)

/** Une hypothèse est recevable si ses blocs sont positifs et tiennent dans la ligne. */
function fits(clue: number[], length: number): boolean {
  if (clue.length === 0) return false
  if (isEmptyClue(clue)) return true
  if (clue.some((n) => !Number.isInteger(n) || n < 1)) return false
  return clueSum(clue) + clue.length - 1 <= length
}

interface Line {
  ref: LineRef
  /** Hypothèses recevables, triées de la plus probable à la moins probable. */
  hyps: LineHypothesis[]
  /** Coût de chaque hypothèse : écart de log-probabilité avec la meilleure (>= 0). */
  regrets: number[]
  /** +somme pour une ligne, -somme pour une colonne : le total doit valoir 0. */
  signedSums: number[]
}

interface State {
  /** Rang de l'hypothèse choisie pour chaque ligne variable (dans l'ordre de `varLines`). */
  idx: number[]
  cost: number
  /** Dernière position modifiée (-1 pour la racine), voir `successors`. */
  last: number
  balance: number
}

/** File de priorité (tas binaire) sur le coût. */
class MinHeap {
  private items: State[] = []
  get size() {
    return this.items.length
  }
  push(s: State) {
    const a = this.items
    a.push(s)
    let i = a.length - 1
    while (i > 0) {
      const p = (i - 1) >> 1
      if (a[p].cost <= a[i].cost) break
      ;[a[p], a[i]] = [a[i], a[p]]
      i = p
    }
  }
  pop(): State | undefined {
    const a = this.items
    const top = a[0]
    const end = a.pop()
    if (a.length > 0 && end) {
      a[0] = end
      let i = 0
      for (;;) {
        const l = 2 * i + 1
        const r = l + 1
        let m = i
        if (l < a.length && a[l].cost < a[m].cost) m = l
        if (r < a.length && a[r].cost < a[m].cost) m = r
        if (m === i) break
        ;[a[m], a[i]] = [a[i], a[m]]
        i = m
      }
    }
    return top
  }
}

/**
 * Choisit, parmi les lectures possibles de chaque ligne et colonne, la combinaison la plus
 * probable qui forme un puzzle valide : totaux lignes = colonnes et solution unique.
 *
 * Les combinaisons sont parcourues par coût croissant (énumération des k meilleures). Le
 * contrôle des totaux, gratuit, élimine la plupart d'entre elles avant l'appel au solveur.
 */
export function decodeClues(input: ClueHypotheses, options: DecodeOptions = {}): DecodeResult {
  const opts = { ...DEFAULTS, ...options }
  const { rows: R, cols: C } = input.size
  const stats = { statesExplored: 0, solverCalls: 0 }
  const failed = (reason: string): DecodeResult => ({
    status: 'failed',
    best: null,
    corrections: [],
    doubtfulLines: [],
    alternatives: [],
    reason,
    stats,
  })

  if (input.rows.length !== R || input.cols.length !== C) {
    return failed('nombre de lignes ou de colonnes différent de la taille')
  }

  const lines: Line[] = []
  const addLine = (ref: LineRef, hyps: LineHypothesis[], length: number, sign: 1 | -1) => {
    const kept = hyps.filter((h) => fits(h.clue, length)).sort((a, b) => b.logProb - a.logProb)
    const top = kept[0]?.logProb ?? 0
    lines.push({
      ref,
      hyps: kept,
      regrets: kept.map((h) => top - h.logProb),
      signedSums: kept.map((h) => sign * clueSum(h.clue)),
    })
  }
  input.rows.forEach((h, i) => addLine({ axis: 'row', index: i }, h, C, 1))
  input.cols.forEach((h, j) => addLine({ axis: 'col', index: j }, h, R, -1))

  const empty = lines.find((l) => l.hyps.length === 0)
  if (empty) {
    const name = `${empty.ref.axis === 'row' ? 'L' : 'C'}${empty.ref.index + 1}`
    return failed(`aucune lecture recevable pour ${name}`)
  }

  // Seules les lignes à plusieurs hypothèses participent à la recherche, triées par coût de
  // leur deuxième hypothèse : condition pour que `successors` produise des coûts croissants.
  const varLines = lines
    .map((l, i) => (l.hyps.length > 1 ? i : -1))
    .filter((i) => i >= 0)
    .sort((a, b) => lines[a].regrets[1] - lines[b].regrets[1])
  const baseBalance = lines.reduce((acc, l) => acc + l.signedSums[0], 0)

  const choiceOf = (state: State): number[] => {
    const choice = lines.map(() => 0)
    varLines.forEach((li, k) => (choice[li] = state.idx[k]))
    return choice
  }

  const build = (choice: number[]): DecodedClues => ({
    rows: lines.slice(0, R).map((l, i) => l.hyps[choice[i]].clue),
    cols: lines.slice(R).map((l, j) => l.hyps[choice[R + j]].clue),
    logProb: lines.reduce((acc, l, i) => acc + l.hyps[choice[i]].logProb, 0),
  })

  // Change l'hypothèse de la ligne variable k de `from` à `to`.
  const move = (state: State, k: number, from: number, to: number, last: number): State => {
    const line = lines[varLines[k]]
    const idx = [...state.idx]
    idx[k] = to
    return {
      idx,
      cost: state.cost - line.regrets[from] + line.regrets[to],
      last,
      balance: state.balance - line.signedSums[from] + line.signedSums[to],
    }
  }

  /**
   * Au plus trois successeurs par état, chaque combinaison étant atteinte une seule fois :
   * descendre d'un rang sur la ligne `last`, commencer à descendre sur la suivante, ou
   * déplacer vers la suivante une descente d'un seul rang.
   */
  const successors = (state: State): State[] => {
    const out: State[] = []
    const k = state.last
    if (k >= 0 && state.idx[k] + 1 < lines[varLines[k]].hyps.length) {
      out.push(move(state, k, state.idx[k], state.idx[k] + 1, k))
    }
    if (k + 1 < varLines.length) {
      out.push(move(state, k + 1, 0, 1, k + 1))
      if (k >= 0 && state.idx[k] === 1) out.push(move(move(state, k, 1, 0, k), k + 1, 0, 1, k + 1))
    }
    return out
  }

  const heap = new MinHeap()
  heap.push({ idx: varLines.map(() => 0), cost: 0, last: -1, balance: baseBalance })

  const valid: { choice: number[]; cost: number }[] = []
  let limitReached = false
  const deadline = performance.now() + opts.maxMs

  while (heap.size > 0) {
    const state = heap.pop()!
    stats.statesExplored++
    if (valid.length > 0 && state.cost > valid[0].cost + opts.ambiguityMargin) break
    if (
      stats.statesExplored > opts.maxStates ||
      stats.solverCalls >= opts.maxSolverCalls ||
      performance.now() > deadline
    ) {
      limitReached = true
      break
    }

    if (state.balance === 0) {
      const decoded = build(choiceOf(state))
      stats.solverCalls++
      const count = countSolutions(
        { rows: R, cols: C, clues: { rows: decoded.rows, cols: decoded.cols } },
        2,
      )
      if (count === 1) {
        valid.push({ choice: choiceOf(state), cost: state.cost })
        if (valid.length >= 2) break
      }
    }

    for (const next of successors(state)) heap.push(next)
  }

  if (valid.length === 0) {
    return failed(
      limitReached
        ? 'limite de recherche atteinte sans combinaison valide'
        : 'aucune combinaison ne donne un puzzle à solution unique',
    )
  }

  const bestChoice = valid[0].choice
  const corrections = lines.filter((_, i) => bestChoice[i] !== 0).map((l) => l.ref)
  // Poids de la lecture retenue : exp(-regret) normalisé sur les lectures de la ligne
  const confidence = (l: Line, h: number) =>
    Math.exp(-l.regrets[h]) / l.regrets.reduce((acc, r) => acc + Math.exp(-r), 0)
  // Seules les lignes corrigées peuvent être douteuses : une ligne gardée à sa meilleure lecture,
  // même hésitante, est confirmée par les contraintes (aucune rivale valide proche)
  const doubtfulLines = lines
    .filter((l, i) => bestChoice[i] !== 0 && confidence(l, bestChoice[i]) < opts.minLineConfidence)
    .map((l) => l.ref)
  const alternatives = valid.slice(1).map((v) => ({
    ...build(v.choice),
    differingLines: lines.filter((_, i) => v.choice[i] !== bestChoice[i]).map((l) => l.ref),
  }))

  // Recherche interrompue : une rivale proche a pu rester inexplorée, rien n'est sûr
  const unsure = limitReached || alternatives.length > 0 || doubtfulLines.length > 0
  return {
    status: unsure ? 'needs-review' : 'verified',
    best: build(bestChoice),
    corrections,
    doubtfulLines,
    alternatives,
    stats,
  }
}
