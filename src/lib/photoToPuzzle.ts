import type { PhotoGrid } from './photoDrawing'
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

    worker.onmessage = (e: MessageEvent<PhotoPuzzle>) => {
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
