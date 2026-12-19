import {
  clueGlyphs,
  type ClueGlyphs,
  type ClueMark,
  type LineGlyphs,
} from '@/lib/recognition/clueGlyphs'
import { clueInk, type ClueInk } from '@/lib/recognition/clueInk'
import type { GridLattice } from '@/lib/recognition/gridLattice'
import { shrinkToInk } from '@/lib/recognition/inkBlobs'
import type { Box, LineRef, Raster } from '@/lib/recognition/types'

/**
 * Étape B, regroupement en nombres : pour chaque ligne, les découpages possibles de ses chiffres
 * en nombres, avec leur log-probabilité. L'étape C lira chaque chiffre ; c'est la combinaison des
 * deux, puis l'étape D (totaux, unicité), qui tranche les découpages ambigus.
 *
 * - Deux chiffres d'un même nombre sont serrés : la distance entre leurs centres reste sous
 *   0,8 hauteur de chiffre, celle entre deux nombres dépasse 1,05 sur tout le corpus, quelle que
 *   soit la police (l'écart entre les bords, lui, varie trop d'une police à l'autre).
 * - Un point ou une barre entre deux chiffres les sépare.
 * - Dans une colonne, les nombres sont empilés : une rangée de chiffres côte à côte est un nombre.
 * - Une tache nettement plus large que les chiffres de l'image peut être deux chiffres collés.
 * - Un nombre n'a pas plus de chiffres que la longueur de la ligne (au plus 2 jusqu'à 99 cases).
 */

/** Un découpage d'une ligne : ses nombres dans l'ordre de lecture, chacun la liste de ses chiffres. */
export interface Segmentation {
  numbers: Box[][]
  /** Log-probabilité (logarithme naturel, <= 0). */
  logProb: number
}

export interface LineSegmentations {
  line: LineRef
  /** Découpages du plus probable au moins probable (un seul, vide, si la ligne n'a pas d'indice). */
  segmentations: Segmentation[]
}

export interface ClueNumbers {
  rows: LineSegmentations[]
  cols: LineSegmentations[]
}

/** Distance entre centres (hauteurs de chiffre) à laquelle couper ou non est également probable. */
const PITCH_SPLIT = 0.93
/** Raideur de la transition (hauteurs de chiffre). */
const PITCH_SCALE = 0.05
/** Probabilité minimale de chaque choix : aucune mesure n'est sûre à 100 %. */
const FLOOR = 1e-3
/** Largeur (en part de la largeur de référence) où une tache est aussi probablement deux chiffres. */
const WIDE_SPLIT = 1.35
const WIDE_SCALE = 0.08
/** Centile des largeurs de chiffres qui sert de référence. */
const WIDTH_QUANTILE = 0.8
/** Une coupure de deux chiffres collés se cherche dans cette part centrale de la tache. */
const CUT_ZONE = 0.3
/** Découpages gardés par ligne, et écart maximal de log-probabilité au meilleur. */
const MAX_SEGMENTATIONS = 12
const MAX_LOG_GAP = 12

const sigmoid = (x: number) => 1 / (1 + Math.exp(-x))
const clampP = (p: number) => Math.min(1 - FLOOR, Math.max(FLOOR, p))
const center = (b: Box, alongX: boolean) => (alongX ? b.x0 + b.x1 : b.y0 + b.y1) / 2

/** Une tache de chiffres : un chiffre, ou deux chiffres collés (avec leur probabilité). */
interface Unit {
  box: Box
  /** Les deux chiffres si la tache est assez large pour en contenir deux. */
  pair?: { boxes: [Box, Box]; logP: number; logNotP: number }
}

/** Coupe une tache en deux à la colonne la moins encrée de sa partie centrale. */
function cutPair(ink: ClueInk, b: Box): [Box, Box] | null {
  const w = b.x1 - b.x0
  let best = -1
  let bestInk = Infinity
  for (
    let x = Math.round(b.x0 + w * (0.5 - CUT_ZONE / 2));
    x <= b.x0 + w * (0.5 + CUT_ZONE / 2);
    x++
  ) {
    let n = 0
    for (let y = b.y0; y < b.y1; y++) n += ink.mask[y * ink.width + x]
    if (n < bestInk) [best, bestInk] = [x, n]
  }
  if (best < 0) return null
  const left = shrinkToInk(ink.mask, ink.width, { ...b, x1: best })
  const right = shrinkToInk(ink.mask, ink.width, { ...b, x0: best + 1 })
  return left && right ? [left, right] : null
}

function units(ink: ClueInk, glyphs: ClueMark[], refWidth: number): Unit[] {
  return glyphs.map(({ box }) => {
    const p = sigmoid(((box.x1 - box.x0) / refWidth - WIDE_SPLIT) / WIDE_SCALE)
    const boxes = p > FLOOR ? cutPair(ink, box) : null
    if (!boxes) return { box }
    return { box, pair: { boxes, logP: Math.log(clampP(p)), logNotP: Math.log(clampP(1 - p)) } }
  })
}

/**
 * Probabilité de coupure entre chaque paire de taches voisines (dans l'ordre de lecture), et ordre
 * de lecture des taches : de gauche à droite pour une ligne ; pour une colonne, rangée par
 * rangée de haut en bas, puis de gauche à droite dans une rangée.
 */
function boundaries(line: LineGlyphs, h: number) {
  const glyphs = line.marks.filter((m) => m.kind === 'glyph')
  const separated = (a: Box, b: Box) =>
    line.marks.some((m) => {
      if (m.kind === 'glyph') return false
      const c = center(m.box, line.alongX)
      return c > center(a, line.alongX) && c < center(b, line.alongX)
    })
  const pitchSplit = (a: Box, b: Box, alongX: boolean) =>
    clampP(sigmoid(((center(b, alongX) - center(a, alongX)) / h - PITCH_SPLIT) / PITCH_SCALE))
  if (line.alongX) {
    const splits = glyphs
      .slice(1)
      .map((g, i) =>
        separated(glyphs[i].box, g.box) ? 1 - FLOOR : pitchSplit(glyphs[i].box, g.box, true),
      )
    return { ordered: glyphs, splits }
  }
  // Colonne : rangées de chiffres qui se chevauchent verticalement
  const rows: ClueMark[][] = []
  for (const g of [...glyphs].sort((a, b) => a.box.y0 - b.box.y0)) {
    const row = rows.find((r) =>
      r.some(
        (o) =>
          Math.min(o.box.y1, g.box.y1) - Math.max(o.box.y0, g.box.y0) >=
          0.5 * Math.min(o.box.y1 - o.box.y0, g.box.y1 - g.box.y0),
      ),
    )
    if (row) row.push(g)
    else rows.push([g])
  }
  const ordered: ClueMark[] = []
  const splits: number[] = []
  for (const row of rows) {
    row.sort((a, b) => a.box.x0 - b.box.x0)
    row.forEach((g, i) => {
      if (ordered.length > 0)
        splits.push(i === 0 ? 1 - FLOOR : pitchSplit(row[i - 1].box, g.box, true))
      ordered.push(g)
    })
  }
  return { ordered, splits }
}

/** Découpages les plus probables d'une suite de taches (recherche en faisceau). */
function segment(us: Unit[], splits: number[], maxDigits: number): Segmentation[] {
  type State = { numbers: Box[][]; current: Box[]; logProb: number }
  let states: State[] = [{ numbers: [], current: [], logProb: 0 }]
  us.forEach((u, i) => {
    const options: { boxes: Box[]; logP: number }[] = u.pair
      ? [
          { boxes: [u.box], logP: u.pair.logNotP },
          { boxes: u.pair.boxes, logP: u.pair.logP },
        ]
      : [{ boxes: [u.box], logP: 0 }]
    const next: State[] = []
    for (const s of states) {
      for (const o of options) {
        if (i === 0) {
          if (o.boxes.length <= maxDigits)
            next.push({ numbers: [], current: o.boxes, logProb: s.logProb + o.logP })
          continue
        }
        if (o.boxes.length <= maxDigits) {
          next.push({
            numbers: [...s.numbers, s.current],
            current: o.boxes,
            logProb: s.logProb + o.logP + Math.log(splits[i - 1]),
          })
        }
        if (s.current.length + o.boxes.length <= maxDigits) {
          next.push({
            numbers: s.numbers,
            current: [...s.current, ...o.boxes],
            logProb: s.logProb + o.logP + Math.log(1 - splits[i - 1]),
          })
        }
      }
    }
    next.sort((a, b) => b.logProb - a.logProb)
    const best = next[0]?.logProb ?? 0
    states = next.filter((s) => s.logProb >= best - MAX_LOG_GAP).slice(0, MAX_SEGMENTATIONS)
  })
  if (us.length === 0) return [{ numbers: [], logProb: 0 }]
  return states.map((s) => ({ numbers: [...s.numbers, s.current], logProb: s.logProb }))
}

export function groupClueNumbers(glyphs: ClueGlyphs, ink: ClueInk): ClueNumbers {
  const h = glyphs.glyphHeight
  const widths = [...glyphs.rows, ...glyphs.cols]
    .flatMap((l) => l.marks.filter((m) => m.kind === 'glyph').map((m) => m.box.x1 - m.box.x0))
    .sort((a, b) => a - b)
  const refWidth = widths[Math.floor(WIDTH_QUANTILE * (widths.length - 1))] ?? h
  const lines = (list: LineGlyphs[], lineLength: number): LineSegmentations[] =>
    list.map((line) => {
      const { ordered, splits } = boundaries(line, h)
      const maxDigits = String(lineLength).length
      return {
        line: line.line,
        segmentations: segment(units(ink, ordered, refWidth), splits, maxDigits),
      }
    })
  return {
    rows: lines(glyphs.rows, glyphs.cols.length),
    cols: lines(glyphs.cols, glyphs.rows.length),
  }
}

/**
 * Étape B complète, sur l'image où la grille est droite (`rectified.raster` de l'étape A) :
 * encre des indices, signes, puis découpages en nombres de chaque ligne et colonne.
 */
export function segmentClues(raster: Raster, lattice: GridLattice) {
  const ink = clueInk(raster, lattice)
  const glyphs = clueGlyphs(ink)
  return { ink, glyphs, numbers: groupClueNumbers(glyphs, ink) }
}
