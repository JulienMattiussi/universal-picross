import { toLuminance } from '@/lib/recognition/raster'
import type { Raster } from '@/lib/recognition/types'
import type { PicrossPuzzle, SolutionGrid } from './types'

/** Dessin tiré d'une photo : la grille, et pour chaque case son écart au seuil. */
export interface PhotoGrid {
  solution: SolutionGrid
  /**
   * Écart de la luminosité de la case au seuil (0 à 1) : une case proche du seuil peut être
   * inversée sans que le dessin change visiblement.
   */
  margin: number[][]
}

/**
 * Convertit une image en dessin NxN : carré centré, moyenne de la luminosité sur chaque case,
 * seuil d'Otsu. La classe majoritaire est le fond.
 */
export function imageToPhotoGrid(image: Raster, gridSize: number): PhotoGrid {
  const { width, height } = image
  const side = Math.min(width, height)
  const ox = Math.floor((width - side) / 2)
  const oy = Math.floor((height - side) / 2)
  const luminance = toLuminance(image)

  const gray: number[][] = Array.from({ length: gridSize }, (_, r) => {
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

  const values = gray.flat()
  const threshold = otsuThreshold(values)
  const bgIsLight = values.filter((v) => v > threshold).length >= values.length / 2

  return {
    solution: gray.map((row) => row.map((v) => (bgIsLight ? v < threshold : v > threshold))),
    margin: gray.map((row) => row.map((v) => Math.abs(v - threshold))),
  }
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

/**
 * Rend le dessin jouable dans un Web Worker : solution unique, en retouchant le moins visible.
 * Retourne le puzzle (avec le dessin retouché) et si sa solution est unique.
 */
export function processPhotoToPuzzle(
  photo: PhotoGrid,
  signal?: AbortSignal,
): Promise<{ puzzle: PicrossPuzzle; unique: boolean }> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException('Aborted', 'AbortError'))
      return
    }
    const worker = new Worker(new URL('./photoToPuzzleWorker.ts', import.meta.url), {
      type: 'module',
    })

    const cleanup = () => {
      worker.terminate()
      signal?.removeEventListener('abort', onAbort)
    }
    const onAbort = () => {
      cleanup()
      reject(new DOMException('Aborted', 'AbortError'))
    }
    signal?.addEventListener('abort', onAbort)

    worker.onmessage = (e: MessageEvent<{ puzzle: PicrossPuzzle; unique: boolean }>) => {
      cleanup()
      resolve(e.data)
    }
    worker.onerror = (e) => {
      cleanup()
      reject(new Error(e.message))
    }
    worker.postMessage(photo)
  })
}
