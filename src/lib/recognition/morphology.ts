/**
 * Morphologie en niveaux de gris : minimum et maximum glissants, chapeau haut-de-forme noir.
 *
 * Filtres séparables (lignes puis colonnes), chacun en temps constant par pixel quelle que soit
 * la fenêtre (algorithme de van Herk / Gil-Werman : extremums cumulés par blocs).
 */

type Pick = (a: number, b: number) => number

/** Extremum glissant sur une suite de `n` valeurs lues à `start + i * stride`, rayon `r`. */
function slide(
  src: Float32Array,
  dst: Float32Array,
  start: number,
  stride: number,
  n: number,
  r: number,
  pick: Pick,
  forward: Float32Array,
  backward: Float32Array,
) {
  const k = 2 * r + 1
  const at = (i: number) => src[start + Math.min(n - 1, Math.max(0, i - r)) * stride]
  const len = n + 2 * r
  for (let i = 0; i < len; i++) forward[i] = i % k === 0 ? at(i) : pick(forward[i - 1], at(i))
  for (let i = len - 1; i >= 0; i--) {
    backward[i] = i === len - 1 || (i + 1) % k === 0 ? at(i) : pick(backward[i + 1], at(i))
  }
  for (let i = 0; i < n; i++) dst[start + i * stride] = pick(backward[i], forward[i + 2 * r])
}

function filter(lum: Float32Array, width: number, height: number, r: number, pick: Pick) {
  if (r <= 0) return Float32Array.from(lum)
  const tmp = new Float32Array(lum.length)
  const out = new Float32Array(lum.length)
  const forward = new Float32Array(Math.max(width, height) + 2 * r)
  const backward = new Float32Array(forward.length)
  for (let y = 0; y < height; y++) slide(lum, tmp, y * width, 1, width, r, pick, forward, backward)
  for (let x = 0; x < width; x++) slide(tmp, out, x, width, height, r, pick, forward, backward)
  return out
}

/** Minimum sur un carré de côté 2r + 1 centré sur chaque pixel (bords répétés). */
export function minFilter(lum: Float32Array, width: number, height: number, r: number) {
  return filter(lum, width, height, r, Math.min)
}

/** Maximum sur un carré de côté 2r + 1 centré sur chaque pixel (bords répétés). */
export function maxFilter(lum: Float32Array, width: number, height: number, r: number) {
  return filter(lum, width, height, r, Math.max)
}

/**
 * Chapeau haut-de-forme noir : de combien chaque pixel est plus sombre que le fond qui
 * l'entoure. La fermeture (maximum puis minimum) bouche tout détail sombre plus étroit que la
 * fenêtre et garde le reste (aplats, dégradés, bords de bandeaux), d'où un fond local même
 * quand il change d'une case à l'autre. Un trait de chiffre ressort, pas un changement de fond.
 */
export function blackTopHat(lum: Float32Array, width: number, height: number, r: number) {
  const closed = minFilter(maxFilter(lum, width, height, r), width, height, r)
  for (let i = 0; i < closed.length; i++) closed[i] = Math.max(0, closed[i] - lum[i])
  return closed
}
