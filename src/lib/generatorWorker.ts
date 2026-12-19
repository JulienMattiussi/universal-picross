import { generateUniquePuzzle, type Difficulty } from './generator'

self.onmessage = (
  e: MessageEvent<{ size: number; difficulty: Difficulty; maxAttempts: number }>,
) => {
  const { size, difficulty, maxAttempts } = e.data
  self.postMessage(generateUniquePuzzle(size, difficulty, maxAttempts))
}
