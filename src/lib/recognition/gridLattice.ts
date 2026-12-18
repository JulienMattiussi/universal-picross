import { EdgeMap } from '@/lib/recognition/edgeMap'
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
}

/** Largeur maximale d'un trait : au-delà, deux bords voisins sont deux traits distincts. */
const MERGE_DISTANCE = 5
/** Écart relatif de course sous lequel deux positions voisines forment le même trait. */
const RUN_SIMILARITY = 0.3
/** Part de la course la plus longue d'un groupe au-dessus de laquelle une position fait son centre. */
const CORE_RATIO = 0.9
/** Écart toléré à la position attendue, en part du pas de la grille. */
const STEP_TOLERANCE = 0.15
/** Taille de case minimale : en dessous, c'est un motif décoratif plutôt qu'une grille lisible. */
const MIN_STEP = 9
/** Couverture médiane minimale des traits d'une suite sur l'étendue de l'autre axe. */
const MIN_COVERAGE = 0.5
/** Un trait doit couvrir au moins cette part de la couverture médiane de sa suite. */
const RELATIVE_COVERAGE = 0.8
/** Nombre de suites candidates gardées par axe. */
const MAX_CHAINS = 40

/**
 * Positions des traits : positions au-dessus du seuil, regroupées si le groupe reste plus étroit
 * que MERGE_DISTANCE et si leurs courses sont de longueur proche (les deux bords d'un trait épais). Un cadre
 * plus long collé au bord de la grille, ou un chiffre collé à un trait, forme un groupe à part.
 */
export function linePositions(profile: Float32Array, minRun: number): number[] {
  const groups: { positions: number[]; run: number }[] = []
  for (let p = 0; p < profile.length; p++) {
    if (profile[p] < minRun) continue
    const near = groups.filter(
      (g) =>
        p - g.positions[0] <= MERGE_DISTANCE &&
        Math.abs(profile[p] - g.run) <= RUN_SIMILARITY * Math.max(profile[p], g.run),
    )
    const group = near[near.length - 1]
    if (group) {
      group.positions.push(p)
      group.run = Math.max(group.run, profile[p])
    } else {
      groups.push({ positions: [p], run: profile[p] })
    }
  }
  // Centre du coeur du groupe : un bord voisin plus faible (bandeau, chiffre) ne le décale pas
  return groups
    .map((g) => {
      const core = g.positions.filter((p) => profile[p] >= g.run * CORE_RATIO)
      return core.reduce((x, y) => x + y, 0) / core.length + 0.5
    })
    .sort((x, y) => x - y)
}

/**
 * Suites de traits à pas régulier, de la plus longue à la plus courte. Chaque paire de traits
 * propose un pas ; la suite s'étend vers la droite en suivant les positions réelles (dérive
 * tolérée, par exemple autour des traits épais toutes les 5 cases).
 */
export function regularChains(lines: number[]): number[][] {
  const chains = new Map<string, number[]>()
  for (let i = 0; i < lines.length; i++) {
    for (let j = i + 1; j < lines.length; j++) {
      const step = lines[j] - lines[i]
      if (step < MIN_STEP) continue
      const chain = [lines[i], lines[j]]
      extendChain(chain, lines, 1)
      extendChain(chain, lines, -1)
      if (chain.length < 3) continue
      const key = `${chain[0]}:${chain[chain.length - 1]}:${chain.length}`
      if (!chains.has(key)) chains.set(key, chain)
    }
  }
  return [...chains.values()].sort((a, b) => b.length - a.length).slice(0, MAX_CHAINS)
}

/**
 * Prolonge une suite vers la droite (direction 1) ou la gauche (-1) avec le trait le plus proche
 * de la position attendue. Le pas est la moyenne de la suite déjà construite, plus stable que
 * celui de la première paire (dérive autour des traits épais toutes les 5 cases).
 */
function extendChain(chain: number[], lines: number[], direction: 1 | -1): void {
  for (;;) {
    const mean = (chain[chain.length - 1] - chain[0]) / (chain.length - 1)
    const tolerance = Math.max(2, mean * STEP_TOLERANCE)
    const end = direction === 1 ? chain[chain.length - 1] : chain[0]
    const expected = end + direction * mean
    let found: number | null = null
    for (const line of lines) {
      const error = Math.abs(line - expected)
      if (error <= tolerance && (found === null || error < Math.abs(found - expected))) found = line
    }
    if (found === null) return
    if (direction === 1) chain.push(found)
    else chain.unshift(found)
  }
}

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
 * disqualifie le couple, comme une suite qui saute un trait sur deux. Rend les suites ajustées et la couverture médiane de chacune.
 */
function fitPair(
  vMap: EdgeMap,
  hMap: EdgeMap,
  colChain: number[],
  rowChain: number[],
  allCols: number[],
  allRows: number[],
) {
  let cols = colChain
  let rows = rowChain
  for (;;) {
    if (cols.length < 3 || rows.length < 3) return null
    const covCols = cols.map((x) => vMap.coverage(x, rows[0], rows[rows.length - 1]))
    const covRows = rows.map((y) => hMap.coverage(y, cols[0], cols[cols.length - 1]))
    const medCols = median(covCols)
    const medRows = median(covRows)
    if (medCols < MIN_COVERAGE || medRows < MIN_COVERAGE) return null
    const weak = (cov: number[], med: number) => cov.map((c) => c < med * RELATIVE_COVERAGE)
    const weakCols = weak(covCols, medCols)
    const weakRows = weak(covRows, medRows)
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
      const crossesRows = (x: number) =>
        vMap.coverage(x, rows[0], rows[rows.length - 1]) >= medCols * RELATIVE_COVERAGE
      const crossesCols = (y: number) =>
        hMap.coverage(y, cols[0], cols[cols.length - 1]) >= medRows * RELATIVE_COVERAGE
      if (skipsLines(cols, allCols, crossesRows) || skipsLines(rows, allRows, crossesCols)) {
        return null
      }
      return { cols, rows, covCols: medCols, covRows: medRows }
    }
    cols = nextCols
    rows = nextRows
  }
}

function inkIn(lum: Float32Array, width: number, x0: number, y0: number, x1: number, y1: number) {
  let ink = 0
  for (let y = Math.max(0, Math.round(y0)); y < Math.round(y1); y++) {
    for (let x = Math.max(0, Math.round(x0)); x < Math.round(x1); x++) {
      if (lum[y * width + x] < 128) ink++
    }
  }
  return ink
}

export function detectGridLattice(raster: Raster): GridLattice | null {
  const { width, height } = raster
  const lum = toLuminance(raster)
  const vMap = new EdgeMap(lum, width, height, 'vertical')
  const hMap = new EdgeMap(lum, width, height, 'horizontal')

  const candidates = (map: EdgeMap) => {
    const runs = map.longestRuns()
    const max = runs.reduce((a, b) => Math.max(a, b), 0)
    return linePositions(runs, max / 4)
  }
  const allCols = candidates(vMap)
  const allRows = candidates(hMap)
  const colChains = regularChains(allCols)
  const rowChains = regularChains(allRows)

  // Couple de suites qui se croisent vraiment : score = cases × couvertures
  let best: { cols: number[]; rows: number[]; score: number } | null = null
  for (const colChain of colChains) {
    for (const rowChain of rowChains) {
      const fit = fitPair(vMap, hMap, colChain, rowChain, allCols, allRows)
      if (!fit) continue
      const score = (fit.cols.length - 1) * (fit.rows.length - 1) * fit.covCols * fit.covRows
      if (!best || score > best.score) best = { cols: fit.cols, rows: fit.rows, score }
    }
  }
  if (!best) return null

  const { cols: colLines, rows: rowLines } = best
  const left = colLines[0]
  const right = colLines[colLines.length - 1]
  const top = rowLines[0]
  const bottom = rowLines[rowLines.length - 1]
  const topLeft =
    inkIn(lum, width, 0, top, left - 2, bottom) + inkIn(lum, width, left, 0, right, top - 2)
  const bottomRight =
    inkIn(lum, width, right + 2, top, width, bottom) +
    inkIn(lum, width, left, bottom + 2, right, height)

  return {
    rows: rowLines.length - 1,
    cols: colLines.length - 1,
    colLines,
    rowLines,
    clueLayout: bottomRight > topLeft ? 'bottom-right' : 'top-left',
  }
}
