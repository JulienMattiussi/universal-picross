import { computeClues } from './clues'
import type { PhotoGrid } from './photoToPuzzle'
import { adjustForUniqueness } from './photoUniqueness'
import type { PicrossPuzzle } from './types'

self.onmessage = (e: MessageEvent<PhotoGrid>) => {
  const photo = e.data
  const size = photo.solution.length * photo.solution[0].length
  const { solution, unique } = adjustForUniqueness(photo, Math.max(20, Math.round(size / 8)))
  const puzzle: PicrossPuzzle = {
    rows: solution.length,
    cols: solution[0].length,
    clues: computeClues(solution),
    solution,
  }
  self.postMessage({ puzzle, unique })
}
