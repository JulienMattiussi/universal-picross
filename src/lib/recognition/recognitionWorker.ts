import {
  locateGrid,
  puzzleFromClues,
  readPuzzle,
  type LocatedGrid,
} from '@/lib/recognition/recognizePuzzle'
import type { RecognitionRequest, RecognitionResponse } from '@/lib/recognition/recognitionSession'
import type { Raster } from '@/lib/recognition/types'

/**
 * Worker de la reconnaissance : redressement, lecture et solveur prennent de quelques centaines
 * de millisecondes à plusieurs secondes sur téléphone, le fil de l'interface reste libre. Il garde
 * l'image et la grille trouvée entre deux demandes, pour ne pas les renvoyer à chaque étape.
 */

let source: Raster | null = null
let located: LocatedGrid | null = null

const reply = (response: RecognitionResponse) => self.postMessage(response)

self.onmessage = (e: MessageEvent<RecognitionRequest>) => {
  const request = e.data
  try {
    switch (request.type) {
      case 'locate': {
        if (request.raster) source = request.raster
        if (!source) throw new Error('aucune image')
        located = locateGrid(source, request.hint)
        reply({ id: request.id, type: 'located', located })
        break
      }
      case 'read': {
        if (!located?.lattice) throw new Error('aucune grille')
        reply({
          id: request.id,
          type: 'read',
          reading: readPuzzle(located.rectified, located.lattice),
        })
        break
      }
      case 'check':
        reply({
          id: request.id,
          type: 'checked',
          check: puzzleFromClues(request.rows, request.cols),
        })
        break
    }
  } catch (err) {
    reply({
      id: request.id,
      type: 'error',
      message: err instanceof Error ? err.message : String(err),
    })
  }
}
