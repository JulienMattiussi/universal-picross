import { detectLineFamilies, type Box, type FamilyLine } from '@/lib/recognition/lineFamilies'
import { toLuminance } from '@/lib/recognition/raster'
import {
  applyHomography,
  composeHomographies,
  downscale,
  invertHomography,
  warpPerspective,
  type Homography,
} from '@/lib/recognition/resample'
import type { Raster } from '@/lib/recognition/types'

/**
 * Redressement d'une photo d'écran : rend une image où les traits de la grille sont
 * horizontaux et verticaux, comme sur une capture d'écran.
 *
 * Tout ce qui est dessiné sur l'écran (grille, cadre, bandeaux) est dans un même plan. Sous la
 * perspective, ses traits verticaux convergent vers un point de fuite, ses traits horizontaux
 * vers un autre. On estime ces deux points à partir des traits détectés, puis on renvoie chacun
 * à l'infini : les traits redeviennent parallèles et l'écart entre eux redevient régulier (il ne
 * reste qu'une transformation affine, que l'étape A tolère). Une capture d'écran, sans point de
 * fuite, ressort inchangée.
 */

export interface Rectified {
  /** Image redressée, à la taille de travail (plus grand côté <= WORKING_SIZE). */
  raster: Raster
  /** Pixel de l'image redressée vers pixel de l'image d'origine (pleine résolution). */
  toSource: Homography
  /** Vrai si une perspective ou une rotation a été corrigée. */
  corrected: boolean
}

/** Plus grand côté de l'image de travail : assez pour lire les chiffres, assez petit pour aller vite. */
const WORKING_SIZE = 1000
/** Écart de pente (sur toute l'image) en dessous duquel on ne corrige pas : rééchantillonner floute. */
const NEGLIGIBLE_SKEW = 0.004
/** Agrandissement maximal de l'image redressée (perspective forte : coins rejetés au loin). */
const MAX_GROWTH = 1.6
/** Écart minimal entre les deux traits d'une paire, en part de l'étendue des traits. */
const MIN_PAIR_SPREAD = 0.3
/** Une paire doit être soutenue par 10 % de votes de plus que l'hypothèse précédente. */
const PAIR_ADVANTAGE = 1.1
/** Échelle des résidus de pente pour la pondération robuste (traits hors du plan de l'écran). */
const RESIDUAL_SCALE = 0.01

/**
 * Convergence d'une famille : pente s = p + q a des traits, ajustée par moindres carrés
 * pondérés et robustes (les traits qui ne suivent pas, hors de l'écran, perdent leur poids).
 * Des traits parallèles donnent q = 0.
 */
export function fitConvergence(lines: FamilyLine[]): { p: number; q: number } {
  if (lines.length === 0) return { p: 0, q: 0 }
  let p = weightedMedian(lines)
  let q = 0
  if (lines.length < 3) return { p, q }
  ;({ p, q } = bestHypothesis(lines, { p, q }))
  for (let iter = 0; iter < 10; iter++) {
    let sw = 0
    let sa = 0
    let ss = 0
    let saa = 0
    let sas = 0
    for (const line of lines) {
      const r = (line.s - (p + q * line.a)) / RESIDUAL_SCALE
      // Poids de Tukey : nul au-delà de 3 fois l'échelle des résidus
      const tukey = Math.abs(r) < 3 ? (1 - (r / 3) ** 2) ** 2 : 0
      const w = tukey * line.votes
      sw += w
      sa += w * line.a
      ss += w * line.s
      saa += w * line.a * line.a
      sas += w * line.a * line.s
    }
    const det = sw * saa - sa * sa
    if (sw <= 0 || det <= 1e-9 * sw * sw) break
    q = (sw * sas - sa * ss) / det
    p = (ss - q * sa) / sw
  }
  return { p, q }
}

/**
 * Point de départ de l'ajustement robuste : l'hypothèse (traits parallèles, ou droite passant
 * par une paire de traits) que soutiennent le plus de votes. Partir des traits parallèles seuls
 * échoue sur une perspective forte : la pente varie tant d'un bord à l'autre de la grille que
 * tous les traits paraissent aberrants. Une paire ne remplace l'hypothèse parallèle que si elle
 * est nettement mieux soutenue, pour ne pas inventer une perspective sur une capture d'écran.
 */
function bestHypothesis(
  lines: FamilyLine[],
  parallel: { p: number; q: number },
): { p: number; q: number } {
  const support = (h: { p: number; q: number }) =>
    lines.reduce(
      (acc, l) => acc + (Math.abs(l.s - (h.p + h.q * l.a)) < 2 * RESIDUAL_SCALE ? l.votes : 0),
      0,
    )
  const minA = Math.min(...lines.map((l) => l.a))
  const maxA = Math.max(...lines.map((l) => l.a))
  let best = parallel
  let bestSupport = support(parallel)
  for (let i = 0; i < lines.length; i++) {
    for (let j = i + 1; j < lines.length; j++) {
      const da = lines[j].a - lines[i].a
      // Paires trop proches : pente de convergence mal déterminée
      if (Math.abs(da) < (maxA - minA) * MIN_PAIR_SPREAD) continue
      const q = (lines[j].s - lines[i].s) / da
      const h = { p: lines[i].s - q * lines[i].a, q }
      const value = support(h)
      if (value > bestSupport * PAIR_ADVANTAGE) {
        best = h
        bestSupport = value
      }
    }
  }
  return best
}

function weightedMedian(lines: FamilyLine[]): number {
  const sorted = [...lines].sort((x, y) => x.s - y.s)
  const total = sorted.reduce((acc, l) => acc + l.votes, 0)
  let acc = 0
  for (const line of sorted) {
    acc += line.votes
    if (acc >= total / 2) return line.s
  }
  return sorted[sorted.length - 1].s
}

/**
 * Homographie de l'image redressée (centrée sur l'origine) vers l'image de travail. Ses colonnes
 * sont les images des directions x et y (les deux points de fuite) et du centre : l'axe x
 * redressé suit les traits horizontaux, l'axe y les traits verticaux, à l'échelle 1 au centre.
 */
export function rectifyingHomography(
  vertical: { p: number; q: number },
  horizontal: { p: number; q: number },
  xc: number,
  yc: number,
): Homography {
  // Points de fuite homogènes (dérivés de x = a + s (y - yc) avec s = p + q a, et symétrique)
  const v1 = [vertical.p, 1 - vertical.q * yc, -vertical.q]
  const v2 = [1 - horizontal.q * xc, horizontal.p, -horizontal.q]
  // Direction de chaque point de fuite vu du centre : (1, ...) et (..., 1) par construction
  const alpha = 1 / Math.hypot(1, horizontal.p + horizontal.q * yc)
  const beta = 1 / Math.hypot(vertical.p + vertical.q * xc, 1)
  return [
    alpha * v2[0],
    beta * v1[0],
    xc,
    alpha * v2[1],
    beta * v1[1],
    yc,
    alpha * v2[2],
    beta * v1[2],
    1,
  ]
}

/**
 * Redresse l'image. `region` (en pixels de l'image d'origine) limite l'estimation de la
 * perspective aux traits de cette zone : la grille, quand l'utilisateur l'a indiquée, sans le
 * cadre de l'écran, les reflets ou les stries de moiré autour.
 */
export function rectifyScreen(raster: Raster, region?: Box): Rectified {
  const { raster: work, scale } = downscale(raster, WORKING_SIZE)
  const { width, height } = work
  const box = region && {
    x0: Math.floor(region.x0 * scale),
    y0: Math.floor(region.y0 * scale),
    x1: Math.ceil(region.x1 * scale),
    y1: Math.ceil(region.y1 * scale),
  }
  const families = detectLineFamilies(toLuminance(work), width, height, box)
  const vertical = fitConvergence(families.vertical)
  const horizontal = fitConvergence(families.horizontal)
  const toOriginal: Homography = [1 / scale, 0, 0, 0, 1 / scale, 0, 0, 0, 1]

  // Pente maximale d'un trait sur l'image (a va de 0 à size) : sous le seuil, aucun intérêt à
  // rééchantillonner
  const skew = (fit: { p: number; q: number }, size: number) =>
    Math.max(Math.abs(fit.p), Math.abs(fit.p + fit.q * size))
  const corrected =
    skew(vertical, width) > NEGLIGIBLE_SKEW || skew(horizontal, height) > NEGLIGIBLE_SKEW
  if (!corrected) return { raster: work, toSource: toOriginal, corrected }

  // Image redressée assez grande pour contenir toute l'image de travail (la perspective déplace
  // le contenu : à taille égale, un bord de la grille sortirait du cadre)
  const toCentered = rectifyingHomography(vertical, horizontal, families.xc, families.yc)
  const fromWork = invertHomography(toCentered)
  const corners = [
    [0, 0],
    [width, 0],
    [0, height],
    [width, height],
  ].map(([x, y]) => applyHomography(fromWork, x, y))
  const limit = MAX_GROWTH * Math.max(width, height)
  const clampX = (v: number) => Math.max(-limit / 2, Math.min(limit / 2, v))
  const minX = clampX(Math.min(...corners.map((c) => c[0])))
  const maxX = clampX(Math.max(...corners.map((c) => c[0])))
  const minY = clampX(Math.min(...corners.map((c) => c[1])))
  const maxY = clampX(Math.max(...corners.map((c) => c[1])))
  const outW = Math.max(1, Math.ceil(maxX - minX))
  const outH = Math.max(1, Math.ceil(maxY - minY))
  const toWork = composeHomographies(toCentered, [1, 0, minX, 0, 1, minY, 0, 0, 1])
  return {
    raster: warpPerspective(work, toWork, outW, outH),
    toSource: composeHomographies(toOriginal, toWork),
    corrected,
  }
}
