import { EdgeMap } from '@/lib/recognition/edgeMap'
import { linePositions, MIN_STEP, regularChains } from '@/lib/recognition/latticeChains'
import { toLuminance } from '@/lib/recognition/raster'
import type { Raster } from '@/lib/recognition/types'

/**
 * Étape A : détection de la grille par sa régularité, sans clic de l'utilisateur.
 *
 * 1. Carte des contrastes : pixels où la luminance change nettement avec le voisin de droite
 *    (traits verticaux) ou du dessous (traits horizontaux).
 * 2. Traits candidats : positions où le contraste court longtemps sans interruption (un
 *    chiffre ne fait que quelques pixels de haut, un trait de grille toute la grille).
 * 3. Suites régulières : suites de traits à pas constant, pour chaque axe.
 * 4. Couple retenu : chaque trait vertical doit couvrir la hauteur des traits horizontaux et
 *    inversement (une vraie grille se croise elle-même). Les traits faibles aux extrémités sont
 *    retirés : bords de chiffres alignés, bandeaux décoratifs, cadres.
 *
 * Fiable sur les captures d'écran. Sur une photo, voir detectGridFromHint (hintedLattice.ts).
 * Étapes 2 et 3 : latticeChains.ts.
 */

export interface GridLattice {
  rows: number
  cols: number
  /** Abscisses des traits verticaux (cols + 1 valeurs, de gauche à droite). */
  colLines: number[]
  /** Ordonnées des traits horizontaux (rows + 1 valeurs, de haut en bas). */
  rowLines: number[]
  /** Côtés où se trouvent les indices : là où il y a le plus d'encre hors de la grille. */
  clueLayout: 'top-left' | 'bottom-right'
  /** Qualité : nombre de cases × couverture médiane des traits de chaque axe. */
  score: number
}

/**
 * Taille de case minimale relative au plus grand côté de l'image : le moiré d'une photo d'écran
 * forme un quadrillage régulier plus fin que les cases (une grille de 30 cases sur une photo de
 * 1000 px a des cases d'au moins 15 px dès qu'elle occupe la moitié de l'image).
 */
const MIN_STEP_RATIO = 0.015
/** Couverture médiane minimale des traits d'une suite sur l'étendue de l'autre axe. */
const MIN_COVERAGE = 0.5
/** Un trait doit couvrir au moins cette part de la couverture médiane de sa suite. */
const RELATIVE_COVERAGE = 0.8

/**
 * Vrai si la suite saute des traits : plus de la moitié de ses intervalles contiennent en leur
 * milieu un autre trait qui traverse la même zone. C'est alors un sous-réseau d'un quadrillage
 * plus fin (un trait sur deux), pas la grille.
 */
function skipsLines(chain: number[], others: number[], isCrossing: (pos: number) => boolean) {
  let skipped = 0
  for (let i = 0; i + 1 < chain.length; i++) {
    const gap = chain[i + 1] - chain[i]
    const from = chain[i] + gap * 0.25
    const to = chain[i] + gap * 0.75
    if (others.some((pos) => pos > from && pos < to && isCrossing(pos))) skipped++
  }
  return skipped * 2 > chain.length - 1
}

function median(values: number[]): number {
  const sorted = [...values].sort((x, y) => x - y)
  return sorted[Math.floor(sorted.length / 2)]
}

/**
 * Ajuste un couple de suites l'une sur l'autre : chaque trait doit couvrir l'étendue de l'autre
 * axe presque autant que les traits typiques de sa suite. Les traits faibles aux extrémités
 * (bords de chiffres alignés, bandeau décoratif) sont retirés ; un trait faible au milieu
 * disqualifie le couple, comme une suite qui saute un trait sur deux. Rend les suites ajustées et
 * la couverture médiane de chacune.
 */
function fitPair(
  v: EdgeMap,
  h: EdgeMap,
  colChain: number[],
  rowChain: number[],
  allCols: number[],
  allRows: number[],
) {
  let cols = colChain
  let rows = rowChain
  for (;;) {
    if (cols.length < 3 || rows.length < 3) return null
    const top = rows[0]
    const bottom = rows[rows.length - 1]
    const left = cols[0]
    const right = cols[cols.length - 1]
    const covCols = cols.map((x) => v.coverage(x, top, bottom))
    const covRows = rows.map((y) => h.coverage(y, left, right))
    const medCols = median(covCols)
    const medRows = median(covRows)
    if (medCols < MIN_COVERAGE || medRows < MIN_COVERAGE) return null
    const weakCols = covCols.map((c) => c < medCols * RELATIVE_COVERAGE)
    const weakRows = covRows.map((c) => c < medRows * RELATIVE_COVERAGE)
    const trim = (chain: number[], isWeak: boolean[]) => {
      let start = 0
      let end = chain.length
      if (isWeak[0]) start = 1
      else if (isWeak[end - 1]) end -= 1
      return chain.slice(start, end)
    }
    const nextCols = trim(cols, weakCols)
    const nextRows = trim(rows, weakRows)
    if (nextCols.length === cols.length && nextRows.length === rows.length) {
      if (weakCols.some(Boolean) || weakRows.some(Boolean)) return null
      const crossesRows = (x: number) => v.coverage(x, top, bottom) >= medCols * RELATIVE_COVERAGE
      const crossesCols = (y: number) => h.coverage(y, left, right) >= medRows * RELATIVE_COVERAGE
      if (skipsLines(cols, allCols, crossesRows) || skipsLines(rows, allRows, crossesCols)) {
        return null
      }
      return { cols, rows, covCols: medCols, covRows: medRows }
    }
    cols = nextCols
    rows = nextRows
  }
}

export function detectGridLattice(raster: Raster): GridLattice | null {
  const { width, height } = raster
  const lum = toLuminance(raster)
  const v = new EdgeMap(lum, width, height, 'vertical')
  const h = new EdgeMap(lum, width, height, 'horizontal')
  const candidates = (map: EdgeMap) => {
    const runs = map.longestRuns()
    const max = runs.reduce((a, b) => Math.max(a, b), 0)
    return linePositions(runs, max / 4)
  }
  const allCols = candidates(v)
  const allRows = candidates(h)
  const minStep = Math.max(MIN_STEP, MIN_STEP_RATIO * Math.max(width, height))
  const colChains = regularChains(allCols, minStep)
  const rowChains = regularChains(allRows, minStep)

  // Couple de suites qui se croisent vraiment : score = cases × couvertures
  let best: { cols: number[]; rows: number[]; score: number } | null = null
  for (const colChain of colChains) {
    for (const rowChain of rowChains) {
      const fit = fitPair(v, h, colChain, rowChain, allCols, allRows)
      if (!fit) continue
      const score = (fit.cols.length - 1) * (fit.rows.length - 1) * fit.covCols * fit.covRows
      if (!best || score > best.score) best = { cols: fit.cols, rows: fit.rows, score }
    }
  }
  if (!best) return null

  const { cols: colLines, rows: rowLines, score } = best
  return {
    rows: rowLines.length - 1,
    cols: colLines.length - 1,
    colLines,
    rowLines,
    clueLayout: clueSide(lum, width, height, colLines, rowLines),
    score,
  }
}

/**
 * Côté des indices : là où il y a le plus de texte contre la grille. Le texte se mesure à
 * l'énergie du gradient dans une bande de chaque côté (profondeur : 40 % de la grille), ce qui
 * ignore un aplat sombre (bord de l'écran, coque de la console) qui fausserait un compte de
 * pixels sombres.
 */
export function clueSide(
  lum: Float32Array,
  width: number,
  height: number,
  colLines: number[],
  rowLines: number[],
): 'top-left' | 'bottom-right' {
  const left = colLines[0]
  const right = colLines[colLines.length - 1]
  const top = rowLines[0]
  const bottom = rowLines[rowLines.length - 1]
  const depthX = (right - left) * 0.4
  const depthY = (bottom - top) * 0.4
  const margin = 3
  const energy = (x0: number, y0: number, x1: number, y1: number) => {
    let sum = 0
    const xa = Math.max(1, Math.round(x0))
    const xb = Math.min(width - 1, Math.round(x1))
    const ya = Math.max(1, Math.round(y0))
    const yb = Math.min(height - 1, Math.round(y1))
    for (let y = ya; y < yb; y++) {
      for (let x = xa; x < xb; x++) {
        const i = y * width + x
        sum += Math.abs(lum[i + 1] - lum[i - 1]) + Math.abs(lum[i + width] - lum[i - width])
      }
    }
    return sum
  }
  const topLeft =
    energy(left - margin - depthX, top, left - margin, bottom) +
    energy(left, top - margin - depthY, right, top - margin)
  const bottomRight =
    energy(right + margin, top, right + margin + depthX, bottom) +
    energy(left, bottom + margin, right, bottom + margin + depthY)
  return bottomRight > topLeft ? 'bottom-right' : 'top-left'
}
