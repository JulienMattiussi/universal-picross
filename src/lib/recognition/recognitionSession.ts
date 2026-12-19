import type { CluesCheck, LocatedGrid, PuzzleReading } from '@/lib/recognition/recognizePuzzle'
import type { GridHint, Raster } from '@/lib/recognition/types'

/** Demandes au worker de reconnaissance (recognitionWorker.ts) et ses réponses. */
export type RecognitionCall =
  | { type: 'locate'; raster?: Raster; hint?: GridHint }
  | { type: 'read' }
  | { type: 'check'; rows: number[][]; cols: number[][] }

export type RecognitionRequest = RecognitionCall & { id: number }

export type RecognitionResponse = { id: number } & (
  | { type: 'located'; located: LocatedGrid }
  | { type: 'read'; reading: PuzzleReading }
  | { type: 'checked'; check: CluesCheck }
  | { type: 'error'; message: string }
)

interface Pending {
  resolve: (r: RecognitionResponse) => void
  reject: (e: Error) => void
}

/**
 * Une reconnaissance en cours : un worker dédié, qui garde l'image entre les étapes. `close()`
 * l'arrête (abandon, nouvelle image).
 */
export class RecognitionSession {
  private readonly worker = new Worker(new URL('./recognitionWorker.ts', import.meta.url), {
    type: 'module',
  })
  private nextId = 1
  private readonly pending = new Map<number, Pending>()

  constructor() {
    this.worker.onmessage = (e: MessageEvent<RecognitionResponse>) => {
      const p = this.pending.get(e.data.id)
      this.pending.delete(e.data.id)
      if (e.data.type === 'error') p?.reject(new Error(e.data.message))
      else p?.resolve(e.data)
    }
    // Le worker n'a pas pu tourner (chargement, mémoire) : toutes les demandes échouent
    this.worker.onerror = (e) => {
      for (const p of this.pending.values()) p.reject(new Error(e.message))
      this.pending.clear()
    }
  }

  private send(call: RecognitionCall): Promise<RecognitionResponse> {
    const id = this.nextId++
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject })
      this.worker.postMessage({ ...call, id } satisfies RecognitionRequest)
    })
  }

  /** Trouve la grille : seule sur une nouvelle image, ou d'après deux cases touchées. */
  async locate(payload: { raster?: Raster; hint?: GridHint }): Promise<LocatedGrid> {
    const r = await this.send({ type: 'locate', ...payload })
    return (r as Extract<RecognitionResponse, { type: 'located' }>).located
  }

  async read(): Promise<PuzzleReading> {
    const r = await this.send({ type: 'read' })
    return (r as Extract<RecognitionResponse, { type: 'read' }>).reading
  }

  async check(rows: number[][], cols: number[][]): Promise<CluesCheck> {
    const r = await this.send({ type: 'check', rows, cols })
    return (r as Extract<RecognitionResponse, { type: 'checked' }>).check
  }

  close() {
    this.worker.terminate()
    this.pending.clear()
  }
}
