import type { OcrFixture } from '@/lib/image/benchmarks/types'

export const photoYellow10x10: OcrFixture = {
  id: 'photo-yellow-10x10',
  label: 'Photo 10×10 (console jaune, reflets, lignes vides)',
  imageUrl: '/test-fixtures/photo-yellow-10x10.webp',
  grid: 'tilted',
  size: { rows: 10, cols: 10 },
  rowClues: [[0], [3], [3, 2], [3, 4], [2, 3, 1], [1, 3, 1], [3, 2], [1, 3], [5], [0]],
  colClues: [
    [4],
    [2, 1, 1],
    [1, 2, 1],
    [2, 1, 1],
    [1, 2, 1],
    [1, 1, 2],
    [1, 2, 1],
    [1, 1, 2],
    [3, 1],
    [4],
  ],
  gridHint: { firstCell: { x: 253, y: 174 }, lastCell: { x: 512, y: 437 } },
}
