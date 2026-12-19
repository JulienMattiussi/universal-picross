import type { PhotoGrid } from './photoDrawing'
import { runWorker } from './runWorker'
import type { PicrossPuzzle } from './types'

export interface PhotoPuzzle {
  /** Puzzle du dessin retouché, avec sa solution. */
  puzzle: PicrossPuzzle
  unique: boolean
  /** Cases inversées par la retouche. */
  flipped: [number, number][]
}

/**
 * Rend le dessin jouable dans un Web Worker : solution unique, en retouchant le moins visible.
 */
export function processPhotoToPuzzle(photo: PhotoGrid, signal?: AbortSignal): Promise<PhotoPuzzle> {
  return runWorker(
    () => new Worker(new URL('./photoToPuzzleWorker.ts', import.meta.url), { type: 'module' }),
    photo,
    signal,
  )
}
