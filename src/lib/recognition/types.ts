/**
 * Image brute en RGBA, compatible avec `ImageData` mais sans dépendance au DOM :
 * le pipeline de reconnaissance tourne à l'identique dans le navigateur, un Web Worker et Node.
 */
export interface Raster {
  width: number
  height: number
  /** RGBA, 4 octets par pixel, ligne par ligne. */
  data: Uint8ClampedArray
}

export interface Point {
  x: number
  y: number
}

/** Rectangle en pixels : [x0, x1[ × [y0, y1[. */
export interface Box {
  x0: number
  y0: number
  x1: number
  y1: number
}

/**
 * Indication de l'utilisateur : un point dans la case en haut à gauche et un point dans la case
 * en bas à droite de la grille, en pixels de l'image d'origine.
 */
export interface GridHint {
  firstCell: Point
  lastCell: Point
}

/** Une lecture possible des indices d'une ligne ou d'une colonne. */
export interface LineHypothesis {
  clue: number[]
  /** Log-probabilité (logarithme naturel, <= 0) : plus proche de 0 = plus probable. */
  logProb: number
}

export interface LineRef {
  axis: 'row' | 'col'
  /** Index 0-based dans son axe. */
  index: number
}

/** Ce que produit la lecture des indices : plusieurs hypothèses par ligne et par colonne. */
export interface ClueHypotheses {
  size: { rows: number; cols: number }
  rows: LineHypothesis[][]
  cols: LineHypothesis[][]
}

export interface DecodedClues {
  rows: number[][]
  cols: number[][]
  logProb: number
}

export interface DecodeResult {
  /**
   * - `verified` : la combinaison retenue est cohérente (totaux, solution unique), aucune autre
   *   combinaison valide n'en est proche, et chaque ligne a été lue avec assurance.
   * - `needs-review` : une combinaison cohérente est proposée, mais certaines lignes sont à faire
   *   confirmer (`doubtfulLines`, `alternatives`). Aussi quand la recherche a été interrompue
   *   (budget de temps ou d'appels au solveur) : une combinaison rivale a pu rester inexplorée.
   * - `failed` : aucune combinaison testée ne donne de puzzle valide.
   *
   * `verified` n'est pas une certitude : des erreurs qui se compensent peuvent former un autre
   * puzzle valide. Sa fiabilité dépend de la calibration des probabilités fournies par l'OCR.
   */
  status: 'verified' | 'needs-review' | 'failed'
  best: DecodedClues | null
  /** Lignes où la combinaison retenue n'est pas la lecture la plus probable. */
  corrections: LineRef[]
  /**
   * Lignes à faire confirmer : la lecture retenue y pèse moins que `minLineConfidence` parmi
   * les lectures recevables (inclut toujours les corrections).
   */
  doubtfulLines: LineRef[]
  /** Autres combinaisons valides proches, avec les lignes qui diffèrent. */
  alternatives: (DecodedClues & { differingLines: LineRef[] })[]
  /** Raison d'un échec, pour le diagnostic. */
  reason?: string
  stats: { statesExplored: number; solverCalls: number }
}
