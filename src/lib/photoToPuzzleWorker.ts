import { computeClues } from './clues'
import type { PhotoGrid } from './photoDrawing'
import type { PhotoPuzzle } from './photoToPuzzle'
import { adjustForUniqueness } from './photoUniqueness'

self.onmessage = (e: MessageEvent<PhotoGrid>) => {
  const photo = e.data
  const size = photo.solution.length * photo.solution[0].length
  const { solution, unique, flipped } = adjustForUniqueness(
    photo,
    Math.max(20, Math.round(size / 8)),
  )
  const result: PhotoPuzzle = {
    puzzle: {
      rows: solution.length,
      cols: solution[0].length,
      clues: computeClues(solution),
      solution,
    },
    unique,
    flipped,
  }
  self.postMessage(result)
}
