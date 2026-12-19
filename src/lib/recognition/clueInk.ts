import type { GridLattice } from '@/lib/recognition/gridLattice'
import { blackTopHat } from '@/lib/recognition/morphology'
import { refineStrip, stripBlobs, type InkBlob } from '@/lib/recognition/inkBlobs'
import { gaussianBlur, toLuminance } from '@/lib/recognition/raster'
import type { Box, LineRef, Raster } from '@/lib/recognition/types'

export type { InkBlob }

/**
 * Étape B, encre des indices : pour chaque ligne et chaque colonne, les taches d'encre de sa
 * zone d'indices.
 *
 * 1. Encre : pixels nettement plus sombres que leur fond local (chapeau haut-de-forme noir), ce
 *    qui ignore les bandeaux colorés, les dégradés et les surlignages de ligne.
 * 2. Zone de chaque ligne : la bande entre ses deux traits, traits exclus, de la grille au bord
 *    de l'image.
 * 3. Traits retirés : ce qui traverse toute la zone (cadre) ou court bien plus loin qu'un chiffre
 *    (prolongements de la grille). Les barres sous les nombres restent : ce sont des séparateurs.
 * 4. Taches : composantes connexes. Lesquelles sont des indices : voir clueGlyphs.ts.
 */

export interface StripInk {
  line: LineRef
  /** Zone d'indices de la ligne (traits exclus). */
  box: Box
  /** Taches d'encre de la zone, dans le désordre. */
  blobs: InkBlob[]
  /** Vrai si on lit la ligne selon x (indices d'une ligne), faux selon y (d'une colonne). */
  alongX: boolean
  /** Position du bord de la grille sur l'axe de lecture. */
  gridEdge: number
  /** Sens qui s'éloigne de la grille sur l'axe de lecture. */
  outward: 1 | -1
}

export interface ClueInk {
  width: number
  height: number
  /** 1 là où il y a de l'encre (après retrait des traits), dans les zones d'indices seulement. */
  mask: Uint8Array
  /** Contraste de l'encre en chaque pixel : de combien il est plus sombre que son fond local. */
  ink: Float32Array
  rows: StripInk[]
  cols: StripInk[]
  /** Pas moyen de la grille (taille d'une case), en pixels. */
  step: number
}

/** Rayon de la fermeture, en part du pas : plus large que le trait le plus épais d'un chiffre. */
const CLOSING_RATIO = 0.4
/** Lissage avant l'encre, en part du pas : efface le moiré d'une photo d'écran, pas les traits. */
const BLUR_RATIO = 0.035
/** Contraste minimal de l'encre (luminance 0 à 255), quel que soit le bruit. */
const MIN_CONTRAST = 12
/** Écarts types du bruit au-dessus desquels un pixel est de l'encre. */
const NOISE_Z = 5
/** Part du contraste typique de l'encre (centile 95) : seuil bas, qui garde les indices grisés. */
const INK_RATIO = 0.12
/** Au-delà de cette longueur (en pas) dans le sens de lecture, une course d'encre est un trait. */
const LONG_RUN_STEPS = 1.5
/** Part des pixels d'une zone qu'un trait qui la traverse de bout en bout doit couvrir. */
const ZONE_LINE_RATIO = 0.9
/** Taille minimale d'une tache, en part du pas au carré (moucheture, bruit de capteur). */
const MIN_AREA_RATIO = 0.004

const mean = (values: number[]) => values.reduce((a, b) => a + b, 0) / values.length
const meanStep = (lines: number[]) => (lines[lines.length - 1] - lines[0]) / (lines.length - 1)

function quantile(sorted: Float32Array, q: number) {
  return sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))] ?? 0
}

/** Seuil d'encre : au-dessus du bruit, et une part du contraste des chiffres les plus nets. */
function inkThreshold(ink: Float32Array, width: number, boxes: Box[]) {
  const values: number[] = []
  for (const b of boxes) {
    for (let y = b.y0; y < b.y1; y++) {
      for (let x = b.x0; x < b.x1; x++) values.push(ink[y * width + x])
    }
  }
  const sorted = Float32Array.from(values).sort()
  const med = quantile(sorted, 0.5)
  const deviations = Float32Array.from(values, (v) => Math.abs(v - med)).sort()
  const sigma = 1.4826 * quantile(deviations, 0.5)
  const noise = Math.max(MIN_CONTRAST, med + NOISE_Z * sigma)
  const strong = sorted.filter((v) => v > noise)
  return Math.max(noise, INK_RATIO * quantile(strong, 0.95))
}

/**
 * Demi-épaisseur de chaque trait, mesurée dans la grille : décalages autour du trait où plus de
 * la moitié des pixels sont de l'encre.
 */
function halfWidths(
  isInk: (x: number, y: number) => boolean,
  lines: number[],
  span: number[],
  vertical: boolean,
) {
  const reach = Math.max(2, Math.round(meanStep(lines) / 4))
  const [from, to] = [Math.round(span[0]), Math.round(span[span.length - 1])]
  return lines.map((pos) => {
    const covered = (d: number) => {
      let n = 0
      for (let t = from; t < to; t++) {
        const p = Math.round(pos - 0.5) + d
        if (vertical ? isInk(p, t) : isInk(t, p)) n++
      }
      return n * 2 > to - from
    }
    let lo = 0
    let hi = 0
    while (lo < reach && covered(-lo - 1)) lo++
    while (hi < reach && covered(hi + 1)) hi++
    return Math.max(lo, hi) + 1
  })
}

/**
 * Efface les traits qui traversent toute une zone d'indices dans le sens des bandes (cadre,
 * séparateur entre la zone et le reste de l'écran) : à cette position, presque toutes les bandes
 * ont de l'encre. Aucun chiffre ne se répète au même endroit dans toutes les lignes.
 */
function eraseZoneLines(mask: Uint8Array, width: number, strips: Box[], alongX: boolean) {
  const valid = strips.filter((b) => b.x1 > b.x0 && b.y1 > b.y0)
  if (valid.length < 3) return
  const from = Math.min(...valid.map((b) => (alongX ? b.x0 : b.y0)))
  const to = Math.max(...valid.map((b) => (alongX ? b.x1 : b.y1)))
  const idx = (a: number, c: number) => (alongX ? c * width + a : a * width + c)
  const crossRange = (b: Box): [number, number] => (alongX ? [b.y0, b.y1] : [b.x0, b.x1])
  const total = valid.reduce((n, b) => n + crossRange(b)[1] - crossRange(b)[0], 0)
  const hit = (a: number, c: number) =>
    mask[idx(a, c)] || (a > from && mask[idx(a - 1, c)]) || (a + 1 < to && mask[idx(a + 1, c)])
  for (let a = from; a < to; a++) {
    let n = 0
    for (const b of valid) {
      const [c0, c1] = crossRange(b)
      for (let c = c0; c < c1; c++) if (hit(a, c)) n++
    }
    if (n < ZONE_LINE_RATIO * total) continue
    for (const b of valid) {
      const [c0, c1] = crossRange(b)
      for (let t = Math.max(from, a - 1); t <= Math.min(to - 1, a + 1); t++) {
        for (let c = c0; c < c1; c++) mask[idx(t, c)] = 0
      }
    }
  }
}

/** Zones d'indices : la bande de chaque ligne, du côté des indices, traits exclus. */
function stripBoxes(
  lattice: GridLattice,
  width: number,
  height: number,
  colHalf: number[],
  rowHalf: number[],
) {
  const { colLines: cl, rowLines: rl } = lattice
  const before = lattice.clueLayout === 'top-left'
  const rowBand = before
    ? { from: 0, to: Math.floor(cl[0] - colHalf[0]) }
    : { from: Math.ceil(cl[cl.length - 1] + colHalf[cl.length - 1]), to: width }
  const colBand = before
    ? { from: 0, to: Math.floor(rl[0] - rowHalf[0]) }
    : { from: Math.ceil(rl[rl.length - 1] + rowHalf[rl.length - 1]), to: height }
  const rows = rl.slice(0, -1).map((y, i) => ({
    x0: Math.max(0, rowBand.from),
    x1: Math.min(width, rowBand.to),
    y0: Math.ceil(y + rowHalf[i]),
    y1: Math.floor(rl[i + 1] - rowHalf[i + 1]),
  }))
  const cols = cl.slice(0, -1).map((x, i) => ({
    x0: Math.ceil(x + colHalf[i]),
    x1: Math.floor(cl[i + 1] - colHalf[i + 1]),
    y0: Math.max(0, colBand.from),
    y1: Math.min(height, colBand.to),
  }))
  return { rows, cols }
}

export function clueInk(raster: Raster, lattice: GridLattice): ClueInk {
  const { width, height } = raster
  const step = mean([meanStep(lattice.colLines), meanStep(lattice.rowLines)])
  const sigma = BLUR_RATIO * step
  const lum =
    sigma >= 0.5 ? gaussianBlur(toLuminance(raster), width, height, sigma) : toLuminance(raster)
  const ink = blackTopHat(lum, width, height, Math.max(1, Math.round(CLOSING_RATIO * step)))

  // Seuil mesuré sur les zones d'indices avant de connaître l'épaisseur des traits
  const ones = (n: number) => new Array<number>(n).fill(1)
  const first = stripBoxes(
    lattice,
    width,
    height,
    ones(lattice.colLines.length),
    ones(lattice.rowLines.length),
  )
  const threshold = inkThreshold(ink, width, [...first.rows, ...first.cols])

  const isInk = (x: number, y: number) =>
    x >= 0 && y >= 0 && x < width && y < height && ink[y * width + x] > threshold

  const colHalf = halfWidths(isInk, lattice.colLines, lattice.rowLines, true)
  const rowHalf = halfWidths(isInk, lattice.rowLines, lattice.colLines, false)
  const boxes = stripBoxes(lattice, width, height, colHalf, rowHalf)

  const mask = new Uint8Array(width * height)
  for (const b of [...boxes.rows, ...boxes.cols]) {
    for (let y = b.y0; y < b.y1; y++) {
      for (let x = b.x0; x < b.x1; x++) mask[y * width + x] = ink[y * width + x] > threshold ? 1 : 0
    }
  }

  const minArea = Math.max(2, MIN_AREA_RATIO * step * step)
  const marks = new Uint8Array(width * height)
  const nonEmpty = (b: Box) => b.x1 > b.x0 && b.y1 > b.y0
  for (const b of [...boxes.rows, ...boxes.cols]) {
    if (nonEmpty(b)) refineStrip(mask, marks, ink, width, b, minArea)
  }
  eraseZoneLines(mask, width, boxes.rows, true)
  eraseZoneLines(mask, width, boxes.cols, false)

  const before = lattice.clueLayout === 'top-left'
  const outward: 1 | -1 = before ? -1 : 1
  const strips = (list: Box[], axis: 'row' | 'col'): StripInk[] => {
    const alongX = axis === 'row'
    const lines = alongX ? lattice.colLines : lattice.rowLines
    const gridEdge = before ? lines[0] : lines[lines.length - 1]
    return list.map((box, index) => {
      const strip = { line: { axis, index }, box, alongX, gridEdge, outward }
      if (!nonEmpty(box)) return { ...strip, blobs: [] }
      const longRun = LONG_RUN_STEPS * step
      const blobs = stripBlobs(mask, marks, width, box, {
        minArea,
        alongX,
        longRun,
      })
      return { ...strip, blobs }
    })
  }
  return {
    width,
    height,
    mask,
    ink,
    rows: strips(boxes.rows, 'row'),
    cols: strips(boxes.cols, 'col'),
    step,
  }
}
