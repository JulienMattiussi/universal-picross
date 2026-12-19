import type { ClueInk, InkBlob, StripInk } from '@/lib/recognition/clueInk'
import { shrinkToInk } from '@/lib/recognition/inkBlobs'
import type { Box, LineRef } from '@/lib/recognition/types'

/**
 * Étape B, signes des indices : parmi les taches d'encre d'une ligne, lesquelles sont des
 * chiffres, lesquelles des séparateurs, et où s'arrêtent les indices.
 *
 * Tous les chiffres d'une image ont la même taille : la hauteur typique se mesure sur la tache
 * la plus proche de la grille de chaque ligne (presque toujours un chiffre). Chaque tache est
 * ensuite classée : chiffre, point ou barre séparateurs, morceau de chiffre (rattaché à son
 * voisin), ou objet étranger. Depuis la grille, on garde les signes tant que l'écart entre deux
 * chiffres reste de l'ordre de l'écart habituel de l'image ; un objet étranger ou un grand vide
 * arrête la lecture (titre, minuteur, décor de l'écran).
 */

export type MarkKind = 'glyph' | 'dot' | 'bar'

export interface ClueMark {
  box: Box
  kind: MarkKind
}

export interface LineGlyphs {
  line: LineRef
  /** Zone d'indices de la ligne. */
  box: Box
  alongX: boolean
  /** Signes dans l'ordre de lecture (de gauche à droite, de haut en bas). */
  marks: ClueMark[]
}

export interface ClueGlyphs {
  rows: LineGlyphs[]
  cols: LineGlyphs[]
  /** Hauteur typique d'un chiffre, en pixels. */
  glyphHeight: number
  step: number
}

/** Bornes de taille d'un chiffre, en part de la hauteur typique. */
const GLYPH_MIN_HEIGHT = 0.6
const GLYPH_MAX_HEIGHT = 1.5
/** Largeur maximale d'une tache de chiffres (deux chiffres collés), en hauteurs typiques. */
const GLYPH_MAX_WIDTH = 2.8
/** Un point séparateur tient dans cette part de la hauteur typique. */
const DOT_SIZE = 0.4
/** Une barre séparatrice : au plus cette épaisseur, au moins cette longueur (hauteurs typiques). */
const BAR_THICKNESS = 0.35
const BAR_LENGTH = 0.5
/** Au-delà de cette hauteur (hauteurs typiques), une tache d'une colonne est faite de chiffres empilés. */
const STACK_HEIGHT = 1.4
/** Écart attendu entre deux chiffres empilés, en hauteurs typiques. */
const STACK_GAP = 0.15
/** Une coupe se cherche à cette distance (hauteurs typiques) de sa position attendue. */
const CUT_REACH = 0.3
/** Prolongement maximal d'un chiffre rogné par le bord de sa bande, en hauteurs typiques. */
const MAX_EXTENSION = 0.6
/** Part du contraste propre d'un chiffre au-dessus de laquelle son prolongement est de l'encre. */
const EXTENSION_RATIO = 0.45
/** Taille maximale (hauteurs typiques) d'un chiffre reconstitué à partir de morceaux. */
const MERGED_MAX = 1.3
/** Le vide toléré entre deux chiffres vaut ce multiple de l'écart médian de l'image... */
const GAP_FACTOR = 3
/** ... borné en pas de la grille. */
const MIN_GAP_STEPS = 0.75
const MAX_GAP_STEPS = 3
/** Vide toléré entre la grille et le premier chiffre, en pas. */
const FIRST_GAP_STEPS = 1

type Kind = MarkKind | 'piece' | 'foreign'

const height = (b: Box) => b.y1 - b.y0
const width = (b: Box) => b.x1 - b.x0
const union = (a: Box, b: Box): Box => ({
  x0: Math.min(a.x0, b.x0),
  y0: Math.min(a.y0, b.y0),
  x1: Math.max(a.x1, b.x1),
  y1: Math.max(a.y1, b.y1),
})

function median(values: number[]): number | undefined {
  if (values.length === 0) return undefined
  const sorted = [...values].sort((a, b) => a - b)
  return sorted[sorted.length >> 1]
}

function classify(b: Box, h: number): Kind {
  if (height(b) > GLYPH_MAX_HEIGHT * h || width(b) > GLYPH_MAX_WIDTH * h) return 'foreign'
  if (height(b) >= GLYPH_MIN_HEIGHT * h) return 'glyph'
  if (height(b) <= BAR_THICKNESS * h && width(b) >= BAR_LENGTH * h) return 'bar'
  if (Math.max(width(b), height(b)) <= DOT_SIZE * h) return 'dot'
  return 'piece'
}

/** Distances à la grille (bord proche, bord lointain) d'une tache, sur l'axe de lecture. */
function span(strip: StripInk, b: Box): [number, number] {
  const [lo, hi] = strip.alongX ? [b.x0, b.x1] : [b.y0, b.y1]
  return strip.outward > 0
    ? [lo - strip.gridEdge, hi - strip.gridEdge]
    : [strip.gridEdge - hi, strip.gridEdge - lo]
}

/**
 * Coupe une tache de colonne haute de plusieurs chiffres (le flou a comblé l'écart entre deux
 * nombres empilés) aux lignes de pixels les moins encrées, près des positions attendues.
 */
function splitStacks(ink: ClueInk, blobs: InkBlob[], h: number): InkBlob[] {
  return blobs.flatMap((blob) => {
    const b = blob.box
    if (height(b) <= STACK_HEIGHT * h) return [blob]
    const parts = Math.round((height(b) + STACK_GAP * h) / ((1 + STACK_GAP) * h))
    if (parts < 2) return [blob]
    const rowInk = (y: number) => {
      let n = 0
      for (let x = b.x0; x < b.x1; x++) n += ink.mask[y * ink.width + x]
      return n
    }
    const cuts = [b.y0]
    for (let i = 1; i < parts; i++) {
      const expected = Math.round(b.y0 + (i * height(b)) / parts)
      let best = expected
      for (let y = expected - Math.round(CUT_REACH * h); y <= expected + CUT_REACH * h; y++) {
        if (y > cuts[cuts.length - 1] && y < b.y1 && rowInk(y) < rowInk(best)) best = y
      }
      cuts.push(best)
    }
    cuts.push(b.y1)
    return cuts.slice(0, -1).flatMap((y0, i) => {
      const piece = shrinkToInk(ink.mask, ink.width, { ...b, y0, y1: cuts[i + 1] })
      return piece ? [{ box: piece, area: blob.area / parts }] : []
    })
  })
}

/**
 * Rattache les morceaux (et les points) à un chiffre ou à un autre morceau qu'ils chevauchent en
 * x, tant que l'ensemble garde la taille d'un chiffre : un chiffre coupé en tranches horizontales
 * (photo, trait pâle) se recompose. Deux morceaux côte à côte restent séparés : rien ne les
 * distingue de deux « 1 ».
 */
function mergePieces(blobs: InkBlob[], h: number) {
  const items = blobs.map((b) => ({ box: b.box, kind: classify(b.box, h) }))
  for (let changed = true; changed;) {
    changed = false
    for (const piece of items) {
      if (piece.kind !== 'piece' && piece.kind !== 'dot') continue
      const host = items.find((o) => {
        if (o === piece || (o.kind !== 'glyph' && o.kind !== 'piece')) return false
        const overlap = Math.min(piece.box.x1, o.box.x1) - Math.max(piece.box.x0, o.box.x0)
        const u = union(piece.box, o.box)
        return (
          overlap >= 0.5 * Math.min(width(piece.box), width(o.box)) &&
          height(u) <= MERGED_MAX * h &&
          width(u) <= MERGED_MAX * h
        )
      })
      if (!host) continue
      host.box = union(host.box, piece.box)
      host.kind = classify(host.box, h)
      items.splice(items.indexOf(piece), 1)
      changed = true
      break
    }
  }
  return items.filter((i) => i.kind !== 'piece')
}

/** Signes de la ligne depuis la grille, jusqu'à un objet étranger ou un vide plus grand que `maxGap`. */
function walk(
  strip: StripInk,
  items: { box: Box; kind: Kind }[],
  maxGap: number,
  firstGap: number,
) {
  const sorted = [...items].sort((a, b) => span(strip, a.box)[0] - span(strip, b.box)[0])
  const kept: ClueMark[] = []
  const gaps: number[] = []
  let reach: number | null = null
  for (const item of sorted) {
    if (item.kind === 'foreign') break
    const [near, far] = span(strip, item.box)
    const gap = near - (reach ?? 0)
    if (gap > (reach === null ? firstGap : maxGap)) break
    if (item.kind !== 'glyph') {
      kept.push({ box: item.box, kind: item.kind as MarkKind })
      continue
    }
    if (reach !== null) gaps.push(Math.max(0, gap))
    reach = Math.max(reach ?? 0, far)
    kept.push({ box: item.box, kind: 'glyph' })
  }
  // Pas de séparateur avant le premier chiffre ni après le dernier
  while (kept.length && kept[kept.length - 1].kind !== 'glyph') kept.pop()
  while (kept.length && kept[0].kind !== 'glyph') kept.shift()
  return { kept, gaps }
}

/**
 * Prolonge un chiffre rogné par le bord de sa bande (chiffres posés sur le trait du dessous) :
 * rangée par rangée au-delà du bord, tant que l'encre
 * continue dans la largeur du chiffre sans déborder des deux côtés (sinon c'est un trait). Les
 * pixels ajoutés rejoignent le masque.
 */
function extendClipped(ink: ClueInk, strip: StripInk, b: Box, h: number): Box {
  const { width, height, mask } = ink
  const values: number[] = []
  for (let y = b.y0; y < b.y1; y++) {
    for (let x = b.x0; x < b.x1; x++) if (mask[y * width + x]) values.push(ink.ink[y * width + x])
  }
  values.sort((p, q) => p - q)
  const cut = EXTENSION_RATIO * (values[Math.floor(0.9 * (values.length - 1))] ?? 0)
  // Rangées en travers du sens de lecture : y pour une ligne, x pour une colonne
  const across = !strip.alongX
  const at = (a: number, c: number) => (across ? a * width + c : c * width + a)
  const limit = across ? width : height
  const [a0, a1] = across ? [b.y0, b.y1] : [b.x0, b.x1]
  const out = { ...b }
  const grow = (from: number, dir: 1 | -1) => {
    let c = from
    for (let k = 0; k < MAX_EXTENSION * h; k++, c += dir) {
      if (c < 0 || c >= limit) break
      const inside: number[] = []
      for (let a = a0; a < a1; a++) if (ink.ink[at(a, c)] >= cut) inside.push(at(a, c))
      const outside = (a: number) =>
        a >= 0 && a < (across ? height : width) && ink.ink[at(a, c)] >= cut
      if (inside.length === 0 || (outside(a0 - 2) && outside(a1 + 1))) break
      for (const p of inside) mask[p] = 1
      if (across) [out.x0, out.x1] = [Math.min(out.x0, c), Math.max(out.x1, c + 1)]
      else [out.y0, out.y1] = [Math.min(out.y0, c), Math.max(out.y1, c + 1)]
    }
  }
  const [s0, s1] = across ? [strip.box.x0, strip.box.x1] : [strip.box.y0, strip.box.y1]
  const [c0, c1] = across ? [b.x0, b.x1] : [b.y0, b.y1]
  if (c0 <= s0) grow(c0 - 1, -1)
  if (c1 >= s1) grow(c1, 1)
  return out
}

export function clueGlyphs(ink: ClueInk): ClueGlyphs {
  const { step } = ink
  const strips = [...ink.rows, ...ink.cols]
  const nearest = strips.flatMap((s) => {
    const first = [...s.blobs].sort((a, b) => span(s, a.box)[0] - span(s, b.box)[0])[0]
    return first && span(s, first.box)[0] <= FIRST_GAP_STEPS * step ? [height(first.box)] : []
  })
  const h = median(nearest) ?? step / 2
  const items = new Map(
    strips.map((s) => [s, mergePieces(s.alongX ? s.blobs : splitStacks(ink, s.blobs, h), h)]),
  )

  const lines = (list: StripInk[]): LineGlyphs[] => {
    // Première lecture large pour mesurer l'écart habituel entre chiffres de cet axe
    const loose = list.map((s) =>
      walk(s, items.get(s)!, MAX_GAP_STEPS * step, MAX_GAP_STEPS * step),
    )
    const typical = median(loose.flatMap((r) => r.gaps))
    const maxGap =
      typical === undefined
        ? MAX_GAP_STEPS * step
        : Math.min(MAX_GAP_STEPS * step, Math.max(MIN_GAP_STEPS * step, GAP_FACTOR * typical))
    const firstGap = Math.max(maxGap, FIRST_GAP_STEPS * step)
    return list.map((s) => {
      const { kept } = walk(s, items.get(s)!, maxGap, firstGap)
      // Seulement sous les indices des lignes : dans une colonne, le voisin est un autre chiffre
      if (s.alongX)
        for (const m of kept) if (m.kind === 'glyph') m.box = extendClipped(ink, s, m.box, h)
      const pos = (b: Box) => (s.alongX ? b.x0 + b.x1 : b.y0 + b.y1)
      kept.sort((a, b) => pos(a.box) - pos(b.box))
      return { line: s.line, box: s.box, alongX: s.alongX, marks: kept }
    })
  }
  return { rows: lines(ink.rows), cols: lines(ink.cols), glyphHeight: h, step }
}
