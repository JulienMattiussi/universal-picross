import type { OcrFixture } from '@/lib/corpus/types'

export const picross05393: OcrFixture = {
  id: 'picross-05-393',
  label: 'Picross simple 5×5 (police standard N&B)',
  imageUrl: '/test-fixtures/picross-05-393.png',
  grid: 'regular',
  size: { rows: 5, cols: 5 },
  rowClues: [[1], [3], [1, 1], [3], [3]],
  colClues: [[0], [4], [1, 2], [5], [0]],
}
