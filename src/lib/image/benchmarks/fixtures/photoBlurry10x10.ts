import type { OcrFixture } from '@/lib/image/benchmarks/types'

export const photoBlurry10x10: OcrFixture = {
  id: 'photo-blurry-10x10',
  label: 'Photo 10×10 (basse résolution, floue, colonnes surlignées)',
  imageUrl: '/test-fixtures/photo-blurry-10x10.png',
  grid: 'tilted',
  size: { rows: 10, cols: 10 },
  rowClues: [
    [1, 2, 2],
    [1, 1, 1],
    [2, 1, 2, 1],
    [1, 1],
    [1, 1],
    [2, 1],
    [1],
    [1, 1, 1],
    [2, 4],
    [7],
  ],
  colClues: [[3], [2, 1, 2], [1, 4, 1], [1, 1], [3, 1], [1, 2], [4, 2], [1, 2], [1, 2], [3]],
  gridHint: { firstCell: { x: 254, y: 119 }, lastCell: { x: 530, y: 354 } },
}
