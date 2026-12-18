import type { OcrFixture } from '@/lib/image/benchmarks'
import type { ClueHypotheses, LineHypothesis, LineRef } from '@/lib/recognition/types'

/** Générateur pseudo-aléatoire déterministe (mulberry32) : mêmes erreurs à chaque exécution. */
export function makeRng(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Chiffres que les OCR confondent classiquement entre eux. */
const CONFUSABLE: Record<string, string[]> = {
  '0': ['8', '6'],
  '1': ['7', '4'],
  '2': ['7', '3'],
  '3': ['8', '2'],
  '4': ['1', '9'],
  '5': ['6', '3'],
  '6': ['5', '8', '2'],
  '7': ['1', '2'],
  '8': ['3', '6', '0'],
  '9': ['4', '8'],
}

const pick = <T>(rng: () => number, items: T[]): T => items[Math.floor(rng() * items.length)]

/**
 * Lecture erronée plausible d'un indice : chiffre confondu, deux nombres collés ("2 2" lu
 * "22"), nombre à deux chiffres coupé ("12" lu "1 2"), nombre oublié ou ajouté.
 */
export function mutateClue(clue: number[], rng: () => number): number[] {
  for (let attempt = 0; attempt < 20; attempt++) {
    const out = [...clue]
    const op = pick(rng, ['confuse', 'confuse', 'merge', 'split', 'drop', 'insert'])
    const i = Math.floor(rng() * out.length)
    if (op === 'confuse') {
      const digits = String(out[i]).split('')
      const d = Math.floor(rng() * digits.length)
      digits[d] = pick(rng, CONFUSABLE[digits[d]])
      out[i] = Number(digits.join(''))
    } else if (op === 'merge' && out.length >= 2 && i + 1 < out.length) {
      out.splice(i, 2, Number(`${out[i]}${out[i + 1]}`))
    } else if (op === 'split' && out[i] >= 10) {
      out.splice(i, 1, ...String(out[i]).split('').map(Number))
    } else if (op === 'drop' && out.length >= 2) {
      out.splice(i, 1)
    } else if (op === 'insert' && out[0] !== 0) {
      out.splice(i, 0, 1)
    } else {
      continue
    }
    if (out.length > 0 && out.join(' ') !== clue.join(' ')) return out
  }
  return clue[0] === 1 ? [7] : [1]
}

export interface SimulatedOcr {
  hypotheses: ClueHypotheses
  /** Lignes où l'OCR simulé préfère une lecture fausse. */
  errors: LineRef[]
}

/**
 * Simule la sortie d'un OCR sur une fixture : la bonne lecture est en tête partout sauf sur
 * `nErrors` lignes, où une lecture fausse la devance. Une ligne sur deux reçoit en plus une
 * lecture parasite peu probable, comme le ferait un vrai OCR.
 */
export function simulateOcr(fixture: OcrFixture, nErrors: number, seed: number): SimulatedOcr {
  const rng = makeRng(seed)
  const refs: LineRef[] = [
    ...fixture.rowClues.map((_, index) => ({ axis: 'row' as const, index })),
    ...fixture.colClues.map((_, index) => ({ axis: 'col' as const, index })),
  ]
  const truthOf = (ref: LineRef) =>
    ref.axis === 'row' ? fixture.rowClues[ref.index] : fixture.colClues[ref.index]

  const shuffled = [...refs].sort(() => rng() - 0.5)
  const errors = shuffled.slice(0, Math.min(nErrors, refs.length))
  const isError = (ref: LineRef) => errors.some((e) => e.axis === ref.axis && e.index === ref.index)

  const hypsOf = (ref: LineRef): LineHypothesis[] => {
    const truth = truthOf(ref)
    const hyps: LineHypothesis[] = []
    if (isError(ref)) {
      hyps.push({ clue: mutateClue(truth, rng), logProb: -0.05 - rng() * 0.1 })
      hyps.push({ clue: truth, logProb: -0.7 - rng() * 1.5 })
    } else {
      hyps.push({ clue: truth, logProb: -0.05 - rng() * 0.1 })
    }
    if (rng() < 0.5) hyps.push({ clue: mutateClue(truth, rng), logProb: -3 - rng() * 2 })
    return hyps
  }

  return {
    hypotheses: {
      size: fixture.size,
      rows: refs.filter((r) => r.axis === 'row').map(hypsOf),
      cols: refs.filter((r) => r.axis === 'col').map(hypsOf),
    },
    errors,
  }
}
