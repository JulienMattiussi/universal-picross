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
 *
 * Les étapes 3 et 4 (findLattice) ne dépendent pas de la façon de mesurer un trait : la carte des
 * contrastes (EdgeMap) convient aux captures d'écran, les profils de crêtes (profileLattice.ts)
 * aux photos.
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
  /** Qualité : nombre de cases × force médiane des traits de chaque axe (selon la mesure). */
  score: number
}

/** Force d'un trait à la position `pos`, sur l'étendue [from, to] de l'autre axe. */
export interface LineMeasure {
  strength(pos: number, from: number, to: number): number
}

/** Seuils de l'ajustement d'un couple de suites, propres à chaque mesure. */
export interface FitThresholds {
  /** Force médiane minimale des traits d'une suite. */
  minStrength: number
  /** Un trait doit avoir au moins cette part de la force médiane de sa suite. */
  relative: number
  /**
   * Continuité, case par case : part minimale des segments du trait (entre deux traits de l'autre
   * axe) dont la force atteint `segmentStrength`. Un faux trait formé par des chiffres alignés
   * sur les cases s'interrompt là où une ligne a moins de nombres. 0 : pas de contrôle.
   */
  minSegments: number
  segmentStrength: number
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
/**
 * Taille de case minimale relative au plus grand côté de l'image : le moiré d'une photo d'écran
 * forme un quadrillage régulier plus fin que les cases (une grille de 30 cases sur une photo de
 * 1000 px a des cases d'au moins 15 px dès qu'elle occupe la moitié de l'image).
 */
const MIN_STEP_RATIO = 0.015
/** Carte des contrastes : couverture médiane d'au moins 50 %, chaque trait à 80 % de la médiane. */
const EDGE_THRESHOLDS: FitThresholds = {
  minStrength: 0.5,
  relative: 0.8,
  minSegments: 0,
  segmentStrength: 0,
}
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
export function regularChains(lines: number[], minStep = MIN_STEP): number[][] {
  const chains = new Map<string, number[]>()
  for (let i = 0; i < lines.length; i++) {
    for (let j = i + 1; j < lines.length; j++) {
      const step = lines[j] - lines[i]
      if (step < minStep) continue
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
 * Ajuste un couple de suites l'une sur l'autre : chaque trait doit être, sur l'étendue de l'autre
 * axe, presque aussi fort que les traits typiques de sa suite. Les traits faibles aux extrémités
 * (bords de chiffres alignés, bandeau décoratif) sont retirés ; un trait faible au milieu
 * disqualifie le couple, comme une suite qui saute un trait sur deux. Rend les suites ajustées et
 * la force médiane de chacune.
 */
function fitPair(
  v: LineMeasure,
  h: LineMeasure,
  colChain: number[],
  rowChain: number[],
  allCols: number[],
  allRows: number[],
  t: FitThresholds,
) {
  let cols = colChain
  let rows = rowChain
  for (;;) {
    if (cols.length < 3 || rows.length < 3) return null
    const top = rows[0]
    const bottom = rows[rows.length - 1]
    const left = cols[0]
    const right = cols[cols.length - 1]
    const covCols = cols.map((x) => v.strength(x, top, bottom))
    const covRows = rows.map((y) => h.strength(y, left, right))
    const medCols = median(covCols)
    const medRows = median(covRows)
    if (medCols < t.minStrength || medRows < t.minStrength) return null
    const continuous = (m: LineMeasure, pos: number, crossings: number[]) => {
      if (t.minSegments <= 0) return true
      let ok = 0
      for (let i = 0; i + 1 < crossings.length; i++) {
        if (m.strength(pos, crossings[i], crossings[i + 1]) >= t.segmentStrength) ok++
      }
      return ok >= t.minSegments * (crossings.length - 1)
    }
    const weakCols = covCols.map(
      (c, i) => c < medCols * t.relative || !continuous(v, cols[i], rows),
    )
    const weakRows = covRows.map(
      (c, i) => c < medRows * t.relative || !continuous(h, rows[i], cols),
    )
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
      const crossesRows = (x: number) => v.strength(x, top, bottom) >= medCols * t.relative
      const crossesCols = (y: number) => h.strength(y, left, right) >= medRows * t.relative
      if (skipsLines(cols, allCols, crossesRows) || skipsLines(rows, allRows, crossesCols)) {
        return null
      }
      return { cols, rows, covCols: medCols, covRows: medRows }
    }
    cols = nextCols
    rows = nextRows
  }
}

/** Détection sur une capture d'écran (bords francs) : carte des contrastes. */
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
  return findLattice(v, h, candidates(v), candidates(h), EDGE_THRESHOLDS, lum, width, height)
}

/**
 * Étapes 3 et 4, quelle que soit la mesure : suites régulières parmi les traits candidats, puis
 * meilleur couple de suites qui se croisent (score = cases × forces médianes).
 */
export function findLattice(
  v: LineMeasure,
  h: LineMeasure,
  allCols: number[],
  allRows: number[],
  thresholds: FitThresholds,
  lum: Float32Array,
  width: number,
  height: number,
): GridLattice | null {
  const minStep = Math.max(MIN_STEP, MIN_STEP_RATIO * Math.max(width, height))
  const colChains = regularChains(allCols, minStep)
  const rowChains = regularChains(allRows, minStep)
  let best: { cols: number[]; rows: number[]; score: number } | null = null
  for (const colChain of colChains) {
    for (const rowChain of rowChains) {
      const fit = fitPair(v, h, colChain, rowChain, allCols, allRows, thresholds)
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
