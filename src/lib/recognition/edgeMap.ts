import type { LineMeasure } from '@/lib/recognition/gridLattice'

/** Carte des contrastes d'un axe de l'image, pour la détection de la grille (étape A). */

/** Écart de luminance minimal pour qu'un pixel compte comme contraste. */
const EDGE_THRESHOLD = 12
/** Interruption tolérée dans une course : croisement avec un trait épais, croix, anti-crénelage. */
const MAX_GAP = 6
/** Écart toléré entre le centre d'un trait et le bord où l'on mesure sa couverture. */
const COVERAGE_REACH = 3

export type Axis = 'vertical' | 'horizontal'

/**
 * Carte des contrastes d'un axe, élargie d'un pixel de chaque côté (un trait de 1 px a deux
 * bords), et sommes cumulées le long du trait pour mesurer une couverture en O(1).
 */
export class EdgeMap implements LineMeasure {
  /** prefix[p * (length + 1) + s] : nombre de pixels de contraste à la position p avant s. */
  private prefix: Uint32Array
  readonly positions: number
  readonly length: number

  constructor(lum: Float32Array, width: number, height: number, axis: Axis) {
    this.positions = axis === 'vertical' ? width : height
    this.length = axis === 'vertical' ? height : width
    const stride = axis === 'vertical' ? 1 : width
    const raw = new Uint8Array(this.positions * this.length)
    for (let p = 0; p + 1 < this.positions; p++) {
      for (let s = 0; s < this.length; s++) {
        const i = axis === 'vertical' ? s * width + p : p * width + s
        if (Math.abs(lum[i] - lum[i + stride]) >= EDGE_THRESHOLD) raw[p * this.length + s] = 1
      }
    }
    this.prefix = new Uint32Array(this.positions * (this.length + 1))
    for (let p = 0; p < this.positions; p++) {
      let acc = 0
      for (let s = 0; s < this.length; s++) {
        const on =
          raw[p * this.length + s] ||
          (p > 0 && raw[(p - 1) * this.length + s]) ||
          (p + 1 < this.positions && raw[(p + 1) * this.length + s])
        if (on) acc++
        this.prefix[p * (this.length + 1) + s + 1] = acc
      }
    }
  }

  private isEdge(p: number, s: number): boolean {
    const base = p * (this.length + 1)
    return this.prefix[base + s + 1] > this.prefix[base + s]
  }

  /**
   * Part des pixels de contraste entre `from` et `to`, à la meilleure position à moins de
   * COVERAGE_REACH de `pos` : le centre d'un trait épais tombe entre ses deux bords.
   */
  strength(pos: number, from: number, to: number): number {
    const a = Math.max(0, Math.round(from))
    const b = Math.min(this.length, Math.round(to))
    if (b <= a) return 0
    const center = Math.round(pos - 0.5)
    let best = 0
    for (let d = -COVERAGE_REACH; d <= COVERAGE_REACH; d++) {
      const p = center + d
      if (p < 0 || p >= this.positions) continue
      const base = p * (this.length + 1)
      best = Math.max(best, this.prefix[base + b] - this.prefix[base + a])
    }
    return best / (b - a)
  }

  /** Plus longue course de contraste à chaque position, interruptions courtes tolérées. */
  longestRuns(): Float32Array {
    const out = new Float32Array(this.positions)
    for (let p = 0; p < this.positions; p++) {
      let best = 0
      let run = 0
      let gap = 0
      for (let s = 0; s < this.length; s++) {
        if (this.isEdge(p, s)) {
          run += gap + 1
          gap = 0
          if (run > best) best = run
        } else if (run > 0 && gap < MAX_GAP) {
          gap++
        } else {
          run = 0
          gap = 0
        }
      }
      out[p] = best
    }
    return out
  }
}
