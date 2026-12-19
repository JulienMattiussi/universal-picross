import type { Box } from '@/lib/recognition/types'

/**
 * Taches d'encre d'une bande d'indices : contour de chaque tache redessiné à la moitié de son
 * propre contraste, retrait des prolongements de la grille, composantes connexes.
 */

export interface InkBlob {
  box: Box
  /** Nombre de pixels d'encre. */
  area: number
}

interface PixelBlob extends InkBlob {
  /** Index (y * width + x) des pixels de la tache. */
  pixels: number[]
}

/** Part du contraste propre d'une tache (centile 90) au-dessus de laquelle un pixel en fait partie. */
const SHAPE_RATIO = 0.45

/** Efface les courses d'encre plus longues que `longRun` dans le sens de lecture (prolongements de la grille). */
function eraseLongRuns(
  mask: Uint8Array,
  width: number,
  box: Box,
  alongX: boolean,
  longRun: number,
) {
  const [aFrom, aTo] = alongX ? [box.x0, box.x1] : [box.y0, box.y1]
  const [cFrom, cTo] = alongX ? [box.y0, box.y1] : [box.x0, box.x1]
  const idx = (a: number, c: number) => (alongX ? c * width + a : a * width + c)
  for (let c = cFrom; c < cTo; c++) {
    let start = aFrom
    for (let a = aFrom; a <= aTo; a++) {
      if (a < aTo && mask[idx(a, c)]) continue
      if (a - start > longRun) for (let t = start; t < a; t++) mask[idx(t, c)] = 0
      start = a + 1
    }
  }
}

/** Composantes connexes (8 voisins) d'un ensemble de pixels marqués 1 dans `marks`. */
function group(pixels: number[], marks: Uint8Array, width: number): PixelBlob[] {
  const blobs: PixelBlob[] = []
  for (const start of pixels) {
    if (marks[start] !== 1) continue
    marks[start] = 2
    const members: number[] = []
    const stack = [start]
    while (stack.length) {
      const p = stack.pop()!
      members.push(p)
      const x = p % width
      for (const d of [-width - 1, -width, -width + 1, -1, 1, width - 1, width, width + 1]) {
        const q = p + d
        if (q < 0 || q >= marks.length || Math.abs((q % width) - x) > 1 || marks[q] !== 1) continue
        marks[q] = 2
        stack.push(q)
      }
    }
    const xs = members.map((p) => p % width)
    const ys = members.map((p) => Math.floor(p / width))
    blobs.push({
      box: {
        x0: Math.min(...xs),
        x1: Math.max(...xs) + 1,
        y0: Math.min(...ys),
        y1: Math.max(...ys) + 1,
      },
      area: members.length,
      pixels: members,
    })
  }
  for (const p of pixels) marks[p] = 0
  return blobs
}

/** Pixels marqués dans une bande, en préparant `marks` pour `group`. */
function markedPixels(mask: Uint8Array, marks: Uint8Array, width: number, box: Box) {
  const pixels: number[] = []
  for (let y = box.y0; y < box.y1; y++) {
    for (let x = box.x0; x < box.x1; x++) {
      const p = y * width + x
      if (!mask[p]) continue
      pixels.push(p)
      marks[p] = 1
    }
  }
  return pixels
}

/**
 * Redessine chaque tache d'une bande au-dessus de SHAPE_RATIO de son propre contraste : un
 * indice grisé reste entier, un chiffre net garde des traits fins, et deux chiffres que le seuil
 * bas collait se séparent (des « 1 » empilés ne forment plus un trait). Le masque est mis à jour.
 * `marks` : tableau de travail de la taille de l'image, à zéro.
 */
export function refineStrip(
  mask: Uint8Array,
  marks: Uint8Array,
  ink: Float32Array,
  width: number,
  box: Box,
  minArea: number,
) {
  for (const blob of group(markedPixels(mask, marks, width, box), marks, width)) {
    for (const p of blob.pixels) mask[p] = 0
    if (blob.area < minArea) continue
    const values = blob.pixels.map((p) => ink[p]).sort((a, b) => a - b)
    const cut = SHAPE_RATIO * values[Math.floor(0.9 * (values.length - 1))]
    for (const p of blob.pixels) if (ink[p] >= cut) mask[p] = 1
  }
}

/** Taches d'une bande redessinée (refineStrip), une fois les prolongements de la grille retirés. */
export function stripBlobs(
  mask: Uint8Array,
  marks: Uint8Array,
  width: number,
  box: Box,
  options: { minArea: number; alongX: boolean; longRun: number },
): InkBlob[] {
  eraseLongRuns(mask, width, box, options.alongX, options.longRun)
  const result: InkBlob[] = []
  for (const blob of group(markedPixels(mask, marks, width, box), marks, width)) {
    if (blob.area < options.minArea) {
      for (const p of blob.pixels) mask[p] = 0
      continue
    }
    result.push({ box: blob.box, area: blob.area })
  }
  return result
}

/** Resserre une boîte sur l'encre qu'elle contient (null si elle n'en contient pas). */
export function shrinkToInk(mask: Uint8Array, width: number, b: Box): Box | null {
  let out: Box | null = null
  for (let y = b.y0; y < b.y1; y++) {
    for (let x = b.x0; x < b.x1; x++) {
      if (!mask[y * width + x]) continue
      if (!out) out = { x0: x, y0: y, x1: x + 1, y1: y + 1 }
      out.x0 = Math.min(out.x0, x)
      out.x1 = Math.max(out.x1, x + 1)
      out.y1 = y + 1
    }
  }
  return out
}
