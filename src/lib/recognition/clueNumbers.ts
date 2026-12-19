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
 * - Une tache nettement plus large que les chiffres de l'image peut être deux chiffres collés ;
 *   deux taches presque collées peuvent être deux morceaux d'un chiffre ; une tache collée à un
 *   bord vertical de la bande peut être un reste de trait (redressement imparfait, double trait
 *   du cadre), d'autant plus probablement qu'elle est mince.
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
/** Deux morceaux d'un même chiffre : écart maximal (hauteurs de chiffre), largeur maximale
 * de l'ensemble (largeurs de référence), probabilité a priori. */
const JOIN_GAP = 0.12
const JOIN_WIDTH = 1.1
const JOIN_P = 0.2
/** Reste de trait : largeur (largeurs de référence) sous laquelle une tache est mince, probabilité
 * a priori d'un reste pour une tache mince et pour une plus large. */
const DROP_WIDTH = 0.7
const DROP_P = 0.15
const DROP_WIDE_P = 0.02
/** Découpages gardés par ligne, et écart maximal de log-probabilité au meilleur. */
const MAX_SEGMENTATIONS = 12
const MAX_LOG_GAP = 12

const sigmoid = (x: number) => 1 / (1 + Math.exp(-x))
const clampP = (p: number) => Math.min(1 - FLOOR, Math.max(FLOOR, p))
const union = (a: Box, b: Box): Box => ({
  x0: Math.min(a.x0, b.x0),
  y0: Math.min(a.y0, b.y0),
  x1: Math.max(a.x1, b.x1),
  y1: Math.max(a.y1, b.y1),
})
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
 * Ordre de lecture des taches (de gauche à droite pour une ligne ; pour une colonne, rangée par
 * rangée de haut en bas, puis de gauche à droite) et probabilité de coupure entre deux taches.
 */
function reading(line: LineGlyphs, h: number) {
  const glyphs = line.marks.filter((m) => m.kind === 'glyph')
  const separated = (a: Box, b: Box) =>
    line.marks.some((m) => {
      if (m.kind === 'glyph') return false
      const c = center(m.box, line.alongX)
      return c > center(a, line.alongX) && c < center(b, line.alongX)
    })
  const pitchSplit = (a: Box, b: Box) =>
    clampP(sigmoid((Math.abs(center(b, true) - center(a, true)) / h - PITCH_SPLIT) / PITCH_SCALE))
  const sameRow = (a: Box, b: Box) =>
    Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0) >= 0.5 * Math.min(a.y1 - a.y0, b.y1 - b.y0)
  if (line.alongX) {
    const split = (a: Box, b: Box) => (separated(a, b) ? 1 - FLOOR : pitchSplit(a, b))
    return { ordered: glyphs, split }
  }
  const rows: ClueMark[][] = []
  for (const g of [...glyphs].sort((a, b) => a.box.y0 - b.box.y0)) {
    const row = rows.find((r) => r.some((o) => sameRow(o.box, g.box)))
    if (row) row.push(g)
    else rows.push([g])
  }
  const ordered = rows.flatMap((r) => r.sort((a, b) => a.box.x0 - b.box.x0))
  const split = (a: Box, b: Box) => (sameRow(a, b) ? pitchSplit(a, b) : 1 - FLOOR)
  return { ordered, split }
}

/** Ce que peut devenir une tache, ou deux taches voisines, dans un découpage. */
interface Token {
  /** Taches consommées (1, ou 2 pour deux morceaux d'un même chiffre). */
  span: number
  /** Chiffres produits (aucun pour un reste de trait écarté). */
  boxes: Box[]
  logP: number
}

/** Choix possibles à partir de la tache `i`. */
function tokens(
  us: Unit[],
  i: number,
  refWidth: number,
  h: number,
  strip: Box,
  alongX: boolean,
): Token[] {
  const u = us[i]
  const out: Token[] = []
  // Deux morceaux très proches d'un même chiffre (police pixel coupée par le seuil)
  const next = us[i + 1]
  let joinLog = 0
  if (alongX && next) {
    const joined = union(u.box, next.box)
    if (
      next.box.x0 - u.box.x1 <= Math.max(1, JOIN_GAP * h) &&
      joined.x1 - joined.x0 <= JOIN_WIDTH * refWidth
    ) {
      out.push({ span: 2, boxes: [joined], logP: Math.log(JOIN_P) })
      joinLog = Math.log(1 - JOIN_P)
    }
  }
  // Reste de trait vertical : tache collée à un bord vertical de la bande (côté grille pour une
  // ligne, bord de la colonne pour une colonne)
  const touches = u.box.x0 <= strip.x0 + 1 || u.box.x1 >= strip.x1 - 1
  const dropP = !touches ? 0 : u.box.x1 - u.box.x0 <= DROP_WIDTH * refWidth ? DROP_P : DROP_WIDE_P
  const dropLog = dropP ? Math.log(1 - dropP) : 0
  if (dropP) out.push({ span: 1, boxes: [], logP: joinLog + Math.log(dropP) })
  const base = joinLog + dropLog
  if (u.pair) {
    out.push({ span: 1, boxes: [u.box], logP: base + u.pair.logNotP })
    out.push({ span: 1, boxes: u.pair.boxes, logP: base + u.pair.logP })
  } else {
    out.push({ span: 1, boxes: [u.box], logP: base })
  }
  return out
}

/** Découpages les plus probables d'une suite de taches (recherche en faisceau par position). */
function segment(
  us: Unit[],
  split: (a: Box, b: Box) => number,
  maxDigits: number,
  choices: (i: number) => Token[],
): Segmentation[] {
  type State = { numbers: Box[][]; current: Box[]; logProb: number }
  const at: State[][] = us.map(() => [])
  at.push([])
  at[0] = [{ numbers: [], current: [], logProb: 0 }]
  for (let i = 0; i < us.length; i++) {
    const states = at[i].sort((a, b) => b.logProb - a.logProb)
    const best = states[0]?.logProb ?? 0
    const kept = states.filter((s) => s.logProb >= best - MAX_LOG_GAP).slice(0, MAX_SEGMENTATIONS)
    for (const t of choices(i)) {
      const target = at[Math.min(us.length, i + t.span)]
      for (const s of kept) {
        if (t.boxes.length === 0) {
          target.push({ ...s, logProb: s.logProb + t.logP })
          continue
        }
        if (s.current.length === 0) {
          if (t.boxes.length <= maxDigits)
            target.push({ numbers: s.numbers, current: t.boxes, logProb: s.logProb + t.logP })
          continue
        }
        const p = split(s.current[s.current.length - 1], t.boxes[0])
        if (t.boxes.length <= maxDigits) {
          target.push({
            numbers: [...s.numbers, s.current],
            current: t.boxes,
            logProb: s.logProb + t.logP + Math.log(p),
          })
        }
        if (s.current.length + t.boxes.length <= maxDigits) {
          target.push({
            numbers: s.numbers,
            current: [...s.current, ...t.boxes],
            logProb: s.logProb + t.logP + Math.log(1 - p),
          })
        }
      }
    }
  }
  const final = at[us.length].sort((a, b) => b.logProb - a.logProb)
  const best = final[0]?.logProb ?? 0
  return final
    .filter((s) => s.logProb >= best - MAX_LOG_GAP)
    .slice(0, MAX_SEGMENTATIONS)
    .map((s) => ({
      numbers: s.current.length ? [...s.numbers, s.current] : s.numbers,
      logProb: s.logProb,
    }))
}

export function groupClueNumbers(glyphs: ClueGlyphs, ink: ClueInk): ClueNumbers {
  const h = glyphs.glyphHeight
  const widths = [...glyphs.rows, ...glyphs.cols]
    .flatMap((l) => l.marks.filter((m) => m.kind === 'glyph').map((m) => m.box.x1 - m.box.x0))
    .sort((a, b) => a - b)
  const refWidth = widths[Math.floor(WIDTH_QUANTILE * (widths.length - 1))] ?? h
  const lines = (list: LineGlyphs[], lineLength: number): LineSegmentations[] =>
    list.map((line) => {
      const { ordered, split } = reading(line, h)
      const us = units(ink, ordered, refWidth)
      const choices = (i: number) => tokens(us, i, refWidth, h, line.box, line.alongX)
      const maxDigits = String(lineLength).length
      return { line: line.line, segmentations: segment(us, split, maxDigits, choices) }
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
