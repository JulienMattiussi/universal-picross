import type { Box } from '@/lib/recognition/types'

/**
 * Étape C, entrée du classifieur : un chiffre ramené à une image fixe de GLYPH_SIZE × GLYPH_SIZE.
 *
 * Seuls les pixels de la tache comptent (masque), avec leur contraste : un trait de grille voisin
 * ou une tache d'à côté n'entrent pas. Le contraste est rapporté à celui de la tache (centile
 * 90), d'où la même entrée pour un chiffre noir et un chiffre grisé. La tache est mise à
 * l'échelle sans déformation et centrée : un « 1 » reste étroit. Sa proportion (largeur sur
 * hauteur) est ajoutée en dernière valeur.
 */

export const GLYPH_SIZE = 16
export const FEATURE_COUNT = GLYPH_SIZE * GLYPH_SIZE + 1

/** Points d'échantillonnage par pixel de sortie et par axe. */
const SUPERSAMPLE = 4

export function glyphFeatures(
  ink: Float32Array,
  mask: Uint8Array,
  width: number,
  box: Box,
): Float32Array {
  const w = box.x1 - box.x0
  const h = box.y1 - box.y0
  const values: number[] = []
  for (let y = box.y0; y < box.y1; y++) {
    for (let x = box.x0; x < box.x1; x++) {
      if (mask[y * width + x]) values.push(ink[y * width + x])
    }
  }
  values.sort((a, b) => a - b)
  const ref = values[Math.floor(0.9 * (values.length - 1))] || 1
  const at = (x: number, y: number) => {
    const xi = Math.min(box.x1 - 1, Math.max(box.x0, Math.floor(x)))
    const yi = Math.min(box.y1 - 1, Math.max(box.y0, Math.floor(y)))
    const p = yi * width + xi
    return mask[p] ? Math.min(1, ink[p] / ref) : 0
  }
  const out = new Float32Array(FEATURE_COUNT)
  // Échelle commune aux deux axes ; la tache est centrée dans le carré
  const scale = Math.max(w, h) / GLYPH_SIZE
  const offX = box.x0 + w / 2 - (GLYPH_SIZE * scale) / 2
  const offY = box.y0 + h / 2 - (GLYPH_SIZE * scale) / 2
  for (let v = 0; v < GLYPH_SIZE; v++) {
    for (let u = 0; u < GLYPH_SIZE; u++) {
      let acc = 0
      for (let j = 0; j < SUPERSAMPLE; j++) {
        for (let i = 0; i < SUPERSAMPLE; i++) {
          const x = offX + (u + (i + 0.5) / SUPERSAMPLE) * scale
          const y = offY + (v + (j + 0.5) / SUPERSAMPLE) * scale
          if (x >= box.x0 && x < box.x1 && y >= box.y0 && y < box.y1) acc += at(x, y)
        }
      }
      out[v * GLYPH_SIZE + u] = acc / (SUPERSAMPLE * SUPERSAMPLE)
    }
  }
  out[GLYPH_SIZE * GLYPH_SIZE] = w / h
  return out
}
