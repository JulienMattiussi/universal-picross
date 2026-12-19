import type { OcrFixture } from '@/lib/image/benchmarks/types'

export const picross05393Marked: OcrFixture = {
  id: 'picross-05-393-marked',
  label: 'Picross simple 5×5 avec croix dans les cases',
  imageUrl: '/test-fixtures/picross-05-393-marked.webp',
  grid: 'regular',
  size: { rows: 5, cols: 5 },
  rowClues: [[1], [3], [1, 1], [3], [3]],
  colClues: [[0], [4], [1, 2], [5], [0]],
}
