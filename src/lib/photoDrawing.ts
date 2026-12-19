import { toLuminance } from '@/lib/recognition/raster'
import type { Raster } from '@/lib/recognition/types'
import type { SolutionGrid } from './types'

/** Luminosité moyenne (0 à 1) de chaque case, ligne par ligne. */
export type CellLuminance = number[][]

/** Réglages du dessin, modifiables par l'utilisateur dans l'aperçu. */
export interface DrawSettings {
  /** Seuil de luminosité (0 à 1) entre cases claires et sombres. */
  threshold: number
  /** Remplir les cases sombres (sujet sombre sur fond clair) ou les claires. */
  fillDark: boolean
  /** Effacer les cases isolées et boucher les trous d'une case. */
  clean: boolean
}

/** Dessin tiré d'une photo : la grille, et pour chaque case son écart au seuil. */
export interface PhotoGrid {
  solution: SolutionGrid
  /**
   * Écart de la luminosité de la case au seuil (0 à 1) : une case proche du seuil peut être
   * inversée sans que le dessin change visiblement.
   */
  margin: number[][]
}

/** Luminosité moyenne de chaque case d'une grille NxN posée sur le carré centré de l'image. */
export function measureCells(image: Raster, gridSize: number): CellLuminance {
  const { width, height } = image
  const side = Math.min(width, height)
  const ox = Math.floor((width - side) / 2)
  const oy = Math.floor((height - side) / 2)
  const luminance = toLuminance(image)

  return Array.from({ length: gridSize }, (_, r) => {
    const y0 = oy + Math.floor((r * side) / gridSize)
    const y1 = Math.max(y0 + 1, oy + Math.floor(((r + 1) * side) / gridSize))
    return Array.from({ length: gridSize }, (_, c) => {
      const x0 = ox + Math.floor((c * side) / gridSize)
      const x1 = Math.max(x0 + 1, ox + Math.floor(((c + 1) * side) / gridSize))
      let sum = 0
      for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) sum += luminance[y * width + x]
      return sum / ((y1 - y0) * (x1 - x0) * 255)
    })
  })
}

/** Réglages de départ : seuil d'Otsu, la classe majoritaire est le fond, nettoyage actif. */
export function defaultDrawSettings(cells: CellLuminance): DrawSettings {
  const values = cells.flat()
  const threshold = otsuThreshold(values)
  const light = values.filter((v) => v > threshold).length
  return { threshold, fillDark: light >= values.length / 2, clean: true }
}

export function drawPhoto(cells: CellLuminance, settings: DrawSettings): PhotoGrid {
  const { threshold, fillDark } = settings
  const raw = cells.map((row) => row.map((v) => (fillDark ? v < threshold : v > threshold)))
  return {
    solution: settings.clean ? cleanDrawing(raw) : raw,
    // Une case effacée ou bouchée garde son écart : la remettre se verrait autant
    margin: cells.map((row) => row.map((v) => Math.abs(v - threshold))),
  }
}

/**
 * Inverse chaque case dont tous les voisins (haut, bas, gauche, droite, dans la grille) ont
 * l'autre valeur : points isolés effacés, trous d'une case bouchés. Calculé sur la grille
 * d'origine, toutes les cases en même temps.
 */
export function cleanDrawing(grid: SolutionGrid): SolutionGrid {
  const neighbours = [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
  ]
  return grid.map((row, r) =>
    row.map((cell, c) => {
      const around = neighbours
        .map(([dr, dc]) => grid[r + dr]?.[c + dc])
        .filter((v) => v !== undefined)
      return around.every((v) => v !== cell) ? !cell : cell
    }),
  )
}

/** Part des cases remplies. */
export function density(grid: SolutionGrid): number {
  return grid.flat().filter(Boolean).length / grid.flat().length
}

/**
 * Seuil d'Otsu (0 à 1) : la coupure qui sépare le mieux les valeurs en deux classes, placée à
 * mi-chemin de leurs moyennes (jamais sur une valeur de l'image, et les marges ont un sens).
 */
export function otsuThreshold(values: number[]): number {
  const hist = new Float64Array(256)
  for (const v of values) hist[Math.round(v * 255)] += 1 / values.length

  let sumAll = 0
  for (let i = 0; i < 256; i++) sumAll += i * hist[i]

  let best = 0.5
  let bestVar = -1
  let w0 = 0
  let sum0 = 0
  for (let t = 0; t < 256; t++) {
    w0 += hist[t]
    sum0 += t * hist[t]
    const w1 = 1 - w0
    if (w0 <= 0 || w1 <= 1e-12) continue
    const mu0 = sum0 / w0
    const mu1 = (sumAll - sum0) / w1
    const v = w0 * w1 * (mu0 - mu1) ** 2
    if (v > bestVar) {
      bestVar = v
      best = (mu0 + mu1) / 2 / 255
    }
  }
  return best
}
