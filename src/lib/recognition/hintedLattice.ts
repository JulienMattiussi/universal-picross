import { clueSide, type GridLattice } from '@/lib/recognition/gridLattice'
import {
  ridgeMeasures,
  type ProfileMeasures,
  type RidgeMap,
} from '@/lib/recognition/profileLattice'
import { gaussianBlur, toLuminance } from '@/lib/recognition/raster'
import { rectifyScreen, type Rectified } from '@/lib/recognition/rectify'
import { applyHomography, invertHomography } from '@/lib/recognition/resample'
import type { GridHint, Point, Raster } from '@/lib/recognition/types'

/**
 * Étape A avec indication : l'utilisateur a touché la case en haut à gauche et celle en bas à
 * droite. L'étendue de la grille est alors connue, il ne reste qu'à trouver le pas.
 *
 * Sur chaque axe, on mesure le profil des crêtes entre les deux points touchés (donc dans la
 * grille seulement, sans les indices), puis on y ajuste un peigne régulier : pas et décalage
 * dont les dents tombent sur les traits. Les bords de la grille sont les dents les plus proches
 * à l'extérieur des deux points touchés.
 */

/** Lissage avant les profils : atténue le moiré de l'écran. */
const BLUR_SIGMA = 1
const MIN_STEP = 9
const STEP_INCREMENT = 0.25
const PHASE_INCREMENT = 0.5
/**
 * Score d'un peigne : quantile bas de la force aux dents. Un peigne deux fois trop fin a une
 * dent sur deux au milieu des cases : son quantile bas tombe à zéro. La moyenne, elle, serait
 * dominée par les traits épais toutes les 5 cases.
 */
const COMB_QUANTILE = 0.3
/**
 * Un peigne est admis si son quantile bas atteint cette part du meilleur : le peigne deux fois
 * trop fin, dont une dent sur deux tombe au milieu des cases, est écarté.
 */
const FINEST_RATIO = 0.3
/** Élargissement de la zone des cases touchées pour estimer la perspective (bords compris). */
const REGION_MARGIN = 0.15
/** Position minimale d'un point touché dans sa case, en part de la case, depuis chaque bord. */
const TAP_MARGIN = 0.1
/** Longueur des tronçons sur lesquels la force d'un trait est mesurée (médiane des tronçons). */
const CHUNK = 16
/** Ajustement final de chaque trait autour de sa dent, en part du pas. */
const REFINE_RATIO = 0.2

interface Comb {
  step: number
  lines: number[]
  score: number
}

/** Meilleur peigne d'un profil, entre les points touchés `t1` < `t2` sur cet axe. */
export function fitComb(profile: Float32Array, t1: number, t2: number): Comb | null {
  const at = (x: number) => {
    const i = Math.round(x - 0.5)
    return i >= 0 && i < profile.length ? profile[i] : 0
  }
  const span = t2 - t1
  // Les points touchés sont dans une case, pas sur un trait
  const inCell = (t: number, step: number, phase: number) => {
    const f = ((((t - phase) / step) % 1) + 1) % 1
    return f >= TAP_MARGIN && f <= 1 - TAP_MARGIN
  }
  const evaluate = (step: number, phase: number) => {
    const values: number[] = []
    const first = Math.ceil((t1 - step * 0.75 - phase) / step)
    for (let k = first; phase + k * step <= t2 + step * 0.75; k++) values.push(at(phase + k * step))
    const total = values.reduce((acc, v) => acc + v, 0)
    values.sort((x, y) => x - y)
    return { quantile: values[Math.floor(values.length * COMB_QUANTILE)] ?? 0, total }
  }
  const forEachComb = (visit: (step: number, phase: number) => void) => {
    for (let step = MIN_STEP; step <= span; step += STEP_INCREMENT) {
      for (let phase = 0; phase < step; phase += PHASE_INCREMENT) {
        if (inCell(t1, step, phase) && inCell(t2, step, phase)) visit(step, phase)
      }
    }
  }
  // 1. Meilleur quantile bas : sert de référence pour écarter les peignes trop fins
  let top = 0
  forEachComb((step, phase) => {
    top = Math.max(top, evaluate(step, phase).quantile)
  })
  if (!(top > 0)) return null
  // 2. Parmi les peignes dont aucune dent ne tombe au milieu des cases (quantile suffisant), le
  // plus de force au total : un pas un peu court perd des dents sur les traits, un pas 5 fois
  // trop long (traits épais seuls) a 5 fois moins de dents
  let chosen: { step: number; phase: number; score: number; total: number } | null = null
  forEachComb((step, phase) => {
    const { quantile, total } = evaluate(step, phase)
    if (quantile < top * FINEST_RATIO) return
    if (!chosen || total > chosen.total) chosen = { step, phase, score: quantile, total }
  })
  if (!chosen) return null

  const { step, phase, score } = chosen
  const refine = (x: number) => {
    let bestX = x
    let bestV = at(x)
    const reach = step * REFINE_RATIO
    for (let d = -reach; d <= reach; d += 0.5) {
      if (at(x + d) > bestV) {
        bestV = at(x + d)
        bestX = x + d
      }
    }
    return bestX
  }
  // Bords : les points touchés sont au milieu d'une case, les bords à une demi-case au-delà
  const firstK = Math.round((t1 - step / 2 - phase) / step)
  const lastK = Math.round((t2 + step / 2 - phase) / step)
  const lines: number[] = []
  for (let k = firstK; k <= lastK; k++) lines.push(refine(phase + k * step))
  return { step, lines, score }
}

/**
 * Profil des crêtes sur un axe, mesuré entre `from` et `to` sur l'autre axe (par tronçons), moins
 * son niveau de fond : la force sans signe ne descend jamais à zéro (le bruit seul donne un
 * score positif), alors que le milieu d'une case doit valoir zéro pour que le peigne trop fin
 * soit écarté. Le fond est la médiane du profil entre les points touchés, où l'intérieur des
 * cases est majoritaire.
 */
function profileOf(map: RidgeMap, from: number, to: number, t1: number, t2: number): Float32Array {
  const profile = new Float32Array(map.positions)
  for (let p = 0; p < map.positions; p++) {
    profile[p] = map.chunkedStrength(p + 0.5, from, to, CHUNK)
  }
  const inside = Array.from(profile.subarray(Math.max(0, Math.round(t1)), Math.round(t2)))
  inside.sort((a, b) => a - b)
  const floor = inside[inside.length >> 1] ?? 0
  for (let p = 0; p < profile.length; p++) profile[p] = Math.max(0, profile[p] - floor)
  return profile
}

export function hintedLattice(
  measures: ProfileMeasures,
  lum: Float32Array,
  width: number,
  height: number,
  first: Point,
  last: Point,
): GridLattice | null {
  const [x1, x2] = [Math.min(first.x, last.x), Math.max(first.x, last.x)]
  const [y1, y2] = [Math.min(first.y, last.y), Math.max(first.y, last.y)]
  const cols = fitComb(profileOf(measures.v, y1, y2, x1, x2), x1, x2)
  const rows = fitComb(profileOf(measures.h, x1, x2, y1, y2), y1, y2)
  if (!cols || !rows) return null
  return {
    rows: rows.lines.length - 1,
    cols: cols.lines.length - 1,
    colLines: cols.lines,
    rowLines: rows.lines,
    clueLayout: clueSide(lum, width, height, cols.lines, rows.lines),
    score: cols.score * rows.score,
  }
}

/** Redresse l'image, puis trouve la grille entre les deux cases touchées. */
export function detectGridFromHint(
  raster: Raster,
  hint: GridHint,
): { rectified: Rectified; lattice: GridLattice | null } {
  // Zone de la grille : les deux cases touchées, élargies pour inclure les bords de la grille
  const { firstCell: a, lastCell: b } = hint
  const marginX = Math.abs(b.x - a.x) * REGION_MARGIN
  const marginY = Math.abs(b.y - a.y) * REGION_MARGIN
  const rectified = rectifyScreen(raster, {
    x0: Math.min(a.x, b.x) - marginX,
    y0: Math.min(a.y, b.y) - marginY,
    x1: Math.max(a.x, b.x) + marginX,
    y1: Math.max(a.y, b.y) + marginY,
  })
  const { width, height } = rectified.raster
  const toRectified = invertHomography(rectified.toSource)
  const map = (p: Point): Point => {
    const [x, y] = applyHomography(toRectified, p.x, p.y)
    return { x, y }
  }
  const lum = gaussianBlur(toLuminance(rectified.raster), width, height, BLUR_SIGMA)
  const measures = ridgeMeasures(lum, width, height)
  const lattice = hintedLattice(
    measures,
    lum,
    width,
    height,
    map(hint.firstCell),
    map(hint.lastCell),
  )
  return { rectified, lattice }
}
