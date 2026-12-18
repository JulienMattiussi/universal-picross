import {
  findLattice,
  type FitThresholds,
  type GridLattice,
  type LineMeasure,
} from '@/lib/recognition/gridLattice'

/**
 * Mesure des traits pour les photos : profils de crêtes, sans seuil par pixel.
 *
 * La réponse de crête d'un pixel est son écart signé à la moyenne de ses voisins à RIDGE_REACH px
 * de part et d'autre : positive sur un trait sombre, nulle sur un aplat ou un dégradé de
 * lumière. Sur une photo, un pixel isolé est noyé dans le bruit (moiré, grain), mais le long d'un
 * trait la réponse garde le même signe et s'accumule, alors que le bruit, de signe changeant,
 * s'annule. La force d'un trait est donc la somme des réponses sur son étendue, rapportée à ce
 * que le bruit seul donnerait sur la même longueur (un score z).
 */

/** Demi-largeur de la crête : traits jusqu'à 5 px de large (photo floue, trait épais). */
const RIDGE_REACH = 3
/** Écart toléré entre la position d'un trait et sa crête la plus forte. */
const STRENGTH_REACH = 2
/** Score z minimal d'un trait candidat, mesuré sur toute la longueur de l'image. */
const CANDIDATE_Z = 5
/** Demi-fenêtre de suppression des non-maxima entre candidats. */
const PEAK_WINDOW = 3
/**
 * Ajustement d'un couple : traits nettement au-dessus du bruit, épaisseurs variées tolérées, et
 * présents dans au moins 75 % des cases qu'ils bordent (score z d'au moins 2 par segment).
 */
const RIDGE_THRESHOLDS: FitThresholds = {
  minStrength: 6,
  relative: 0.4,
  minSegments: 0.75,
  segmentStrength: 2,
}

type Axis = 'vertical' | 'horizontal'

export class RidgeMap {
  /** prefix[p * (length + 1) + s] : somme des réponses de crête à la position p avant s. */
  private prefix: Float64Array
  /** Écart type robuste de la réponse d'un pixel (bruit). */
  private sigma: number
  readonly positions: number
  readonly length: number

  constructor(lum: Float32Array, width: number, height: number, axis: Axis) {
    this.positions = axis === 'vertical' ? width : height
    this.length = axis === 'vertical' ? height : width
    const stride = axis === 'vertical' ? 1 : width
    const reach = RIDGE_REACH * stride
    this.prefix = new Float64Array(this.positions * (this.length + 1))
    const samples: number[] = []
    for (let p = RIDGE_REACH; p < this.positions - RIDGE_REACH; p++) {
      const base = p * (this.length + 1)
      let acc = 0
      for (let s = 0; s < this.length; s++) {
        const i = axis === 'vertical' ? s * width + p : p * width + s
        const r = (lum[i - reach] + lum[i + reach]) / 2 - lum[i]
        acc += r
        this.prefix[base + s + 1] = acc
        if ((p * 7 + s) % 11 === 0) samples.push(Math.abs(r))
      }
    }
    samples.sort((a, b) => a - b)
    // Écart absolu médian -> écart type d'une loi normale ; plancher pour les aplats parfaits
    this.sigma = Math.max(0.5, (samples[Math.floor(samples.length / 2)] ?? 0) * 1.4826)
  }

  /** Score z signé de la position p sur [a, b] : positif si le trait est plus sombre. */
  private z(p: number, a: number, b: number): number {
    if (p < 0 || p >= this.positions || b <= a) return 0
    const base = p * (this.length + 1)
    return (this.prefix[base + b] - this.prefix[base + a]) / (this.sigma * Math.sqrt(b - a))
  }

  /**
   * Force sans signe, robuste au contenu des cases : médiane, sur des tronçons de `chunk` px,
   * du score z absolu du meilleur trait à moins de STRENGTH_REACH de `pos`. Un trait plus clair
   * entre deux cases remplies compte autant qu'un trait sombre entre deux cases vides.
   */
  chunkedStrength(pos: number, from: number, to: number, chunk: number): number {
    const a = Math.max(0, Math.round(from))
    const b = Math.min(this.length, Math.round(to))
    const center = Math.round(pos - 0.5)
    const values: number[] = []
    for (let s = a; s + chunk / 2 <= b; s += chunk) {
      const e = Math.min(b, s + chunk)
      let best = 0
      for (let d = -STRENGTH_REACH; d <= STRENGTH_REACH; d++) {
        best = Math.max(best, Math.abs(this.z(center + d, s, e)))
      }
      values.push(best)
    }
    values.sort((x, y) => x - y)
    return values[values.length >> 1] ?? 0
  }

  /**
   * Mesure pour une polarité : 1 pour des traits plus sombres que les cases, -1 pour des traits
   * plus clairs. Un faux trait qui passe dans l'espace clair entre deux chiffres alignés sur les
   * cases a la polarité opposée à celle de la grille : il ne compte pas.
   */
  measure(polarity: 1 | -1): LineMeasure & { candidates(): number[] } {
    return {
      strength: (pos, from, to) => {
        const a = Math.max(0, Math.round(from))
        const b = Math.min(this.length, Math.round(to))
        const center = Math.round(pos - 0.5)
        let best = 0
        for (let d = -STRENGTH_REACH; d <= STRENGTH_REACH; d++) {
          best = Math.max(best, polarity * this.z(center + d, a, b))
        }
        return best
      },
      candidates: () => this.candidates(polarity),
    }
  }

  /** Traits candidats d'une polarité : maxima locaux du score z sur toute la longueur. */
  private candidates(polarity: 1 | -1): number[] {
    const profile = new Float32Array(this.positions)
    for (let p = 0; p < this.positions; p++) profile[p] = polarity * this.z(p, 0, this.length)
    const out: number[] = []
    for (let p = 0; p < this.positions; p++) {
      const v = profile[p]
      if (v < CANDIDATE_Z) continue
      let isMax = true
      for (let d = -PEAK_WINDOW; d <= PEAK_WINDOW && isMax; d++) {
        const q = p + d
        if (d === 0 || q < 0 || q >= this.positions) continue
        // Plateau : seul le premier maximum est gardé
        if (profile[q] > v || (profile[q] === v && d < 0)) isMax = false
      }
      if (isMax) out.push(p + 0.5)
    }
    return out
  }
}

export interface ProfileMeasures {
  v: RidgeMap
  h: RidgeMap
}

export function ridgeMeasures(lum: Float32Array, width: number, height: number): ProfileMeasures {
  return {
    v: new RidgeMap(lum, width, height, 'vertical'),
    h: new RidgeMap(lum, width, height, 'horizontal'),
  }
}

/**
 * Détection sur une photo (luminance de préférence lissée) : profils de crêtes, pour les deux
 * polarités de traits ; garde la grille la mieux formée.
 */
export function detectProfileLattice(
  measures: ProfileMeasures,
  lum: Float32Array,
  width: number,
  height: number,
): GridLattice | null {
  let best: GridLattice | null = null
  for (const polarity of [1, -1] as const) {
    const v = measures.v.measure(polarity)
    const h = measures.h.measure(polarity)
    const found = findLattice(
      v,
      h,
      v.candidates(),
      h.candidates(),
      RIDGE_THRESHOLDS,
      lum,
      width,
      height,
    )
    if (found && (!best || found.score > best.score)) best = found
  }
  return best
}
