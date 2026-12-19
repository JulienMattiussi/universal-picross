import type { PhotoGrid } from './drawing'
import { runWorker } from '@/lib/runWorker'
import type { PicrossPuzzle } from '@/lib/types'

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
    () => new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' }),
    photo,
    signal,
  )
}
