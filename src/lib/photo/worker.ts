import { computeClues } from '@/lib/clues'
import type { PhotoGrid } from './drawing'
import type { PhotoPuzzle } from './toPuzzle'
import { adjustForUniqueness } from '@/lib/uniqueness'

self.onmessage = (e: MessageEvent<PhotoGrid>) => {
  const photo = e.data
  const size = photo.solution.length * photo.solution[0].length
  const { solution, unique, flipped } = adjustForUniqueness(photo.solution, {
    maxFlips: Math.max(20, Math.round(size / 8)),
    margin: photo.margin,
    stopWhenUnique: true,
  })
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
