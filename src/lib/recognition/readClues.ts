import type { ClueInk } from '@/lib/recognition/clueInk'
import type { ClueNumbers, LineSegmentations } from '@/lib/recognition/clueNumbers'
import { classifyDigit, decodeDigitNet, type DigitNet } from '@/lib/recognition/digitNet'
import { DIGIT_WEIGHTS } from '@/lib/recognition/digitWeights'
import { glyphFeatures } from '@/lib/recognition/glyphFeatures'
import type { Box, ClueHypotheses, LineHypothesis } from '@/lib/recognition/types'

/**
 * Étapes B et C réunies : les lectures possibles de chaque ligne, avec leur log-probabilité,
 * prêtes pour le décodage sous contraintes (étape D).
 *
 * Une lecture combine un découpage en nombres (étape B) et la valeur de chaque nombre, tirée des
 * probabilités de ses chiffres (étape C). Ne sont gardés que les nombres possibles dans la ligne :
 * pas de zéro en tête, pas plus que la longueur de la ligne ; un « 0 » (ou « □ ») seul, ou
 * l'absence d'indice, est une ligne vide. Une lecture doit tenir dans la ligne (ses nombres plus
 * une case entre chacun). Les découpages qui donnent la même lecture
 * s'additionnent.
 */

/** Chiffres les plus probables essayés pour chaque chiffre lu (tous : un chiffre mal lu doit rester rattrapable). */
const DIGITS_TRIED = 10
/** Valeurs gardées par nombre, lectures gardées par ligne. */
const VALUES_PER_NUMBER = 6
const READINGS_PER_LINE = 12
/** Écart de log-probabilité au-delà duquel une lecture n'est plus gardée. */
const MAX_LOG_GAP = 14

interface Valued {
  value: number
  logProb: number
}

const fits = (clue: number[], lineLength: number) =>
  clue.reduce((a, b) => a + b, 0) + clue.length - 1 <= lineLength

const logSumExp = (a: number, b: number) => Math.max(a, b) + Math.log1p(Math.exp(-Math.abs(a - b)))

/** Valeurs possibles d'un nombre à partir des probabilités de ses chiffres. */
function numberValues(digits: Float32Array[], lineLength: number, alone: boolean): Valued[] {
  let partial: { text: string; logProb: number }[] = [{ text: '', logProb: 0 }]
  for (const lp of digits) {
    const best = [...lp.keys()].sort((a, b) => lp[b] - lp[a]).slice(0, DIGITS_TRIED)
    partial = partial.flatMap((p) =>
      best.map((d) => ({ text: p.text + d, logProb: p.logProb + lp[d] })),
    )
  }
  return partial
    .filter(({ text }) => {
      const value = Number(text)
      if (text.length > 1 && text[0] === '0') return false
      if (value === 0) return alone && text.length === 1
      return value <= lineLength
    })
    .map(({ text, logProb }) => ({ value: Number(text), logProb }))
    .sort((a, b) => b.logProb - a.logProb)
    .slice(0, VALUES_PER_NUMBER)
}

export function lineReadings(
  line: LineSegmentations,
  lineLength: number,
  digitOf: (b: Box) => Float32Array,
): LineHypothesis[] {
  const readings = new Map<string, number>()
  const add = (clue: number[], logProb: number) => {
    const key = clue.join(' ')
    const prev = readings.get(key)
    readings.set(key, prev === undefined ? logProb : logSumExp(prev, logProb))
  }
  for (const seg of line.segmentations) {
    if (seg.numbers.length === 0) {
      add([0], seg.logProb)
      continue
    }
    const alone = seg.numbers.length === 1
    let partial: { clue: number[]; logProb: number }[] = [{ clue: [], logProb: seg.logProb }]
    for (const digits of seg.numbers) {
      const values = numberValues(digits.map(digitOf), lineLength, alone)
      partial = partial
        .flatMap((p) =>
          values.map((v) => ({ clue: [...p.clue, v.value], logProb: p.logProb + v.logProb })),
        )
        .sort((a, b) => b.logProb - a.logProb)
        .slice(0, READINGS_PER_LINE)
    }
    for (const p of partial) if (fits(p.clue, lineLength)) add(p.clue, p.logProb)
  }
  const sorted = [...readings.entries()]
    .map(([key, logProb]) => ({ clue: key.split(' ').map(Number), logProb }))
    .sort((a, b) => b.logProb - a.logProb)
  const best = sorted[0]?.logProb ?? 0
  return sorted.filter((r) => r.logProb >= best - MAX_LOG_GAP).slice(0, READINGS_PER_LINE)
}

let shipped: DigitNet | undefined
/** Le classifieur livré (src/lib/recognition/digitWeights.ts), décodé à la première lecture. */
export const shippedDigitNet = () => (shipped ??= decodeDigitNet(DIGIT_WEIGHTS))

export function clueHypotheses(
  numbers: ClueNumbers,
  ink: ClueInk,
  net: DigitNet = shippedDigitNet(),
): ClueHypotheses {
  const cache = new Map<string, Float32Array>()
  const digitOf = (b: Box) => {
    const key = `${b.x0},${b.y0},${b.x1},${b.y1}`
    let lp = cache.get(key)
    if (!lp) {
      lp = classifyDigit(net, glyphFeatures(ink.ink, ink.mask, ink.width, b))
      cache.set(key, lp)
    }
    return lp
  }
  const rows = numbers.rows.length
  const cols = numbers.cols.length
  return {
    size: { rows, cols },
    rows: numbers.rows.map((l) => lineReadings(l, cols, digitOf)),
    cols: numbers.cols.map((l) => lineReadings(l, rows, digitOf)),
  }
}
