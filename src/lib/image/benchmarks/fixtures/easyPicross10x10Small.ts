import type { OcrFixture } from '@/lib/image/benchmarks/types'

export const easyPicross10x10Small: OcrFixture = {
  id: 'easy-picross-10x10-small',
  label: 'Easy Picross 10×10, capture basse résolution',
  imageUrl: '/test-fixtures/easy-picross-10x10-small.jpg',
  grid: 'regular',
  size: { rows: 10, cols: 10 },
  rowClues: [[4], [2, 2], [2, 3], [2, 4], [2, 5], [3, 5], [1, 5], [1, 3], [2, 2], [5]],
  colClues: [[5], [2, 2], [3, 1], [2, 1, 1], [2, 5], [2, 5], [1, 5], [1, 5], [6], [4]],
}
