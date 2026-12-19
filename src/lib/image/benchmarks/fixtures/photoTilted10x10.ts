import type { OcrFixture } from '@/lib/image/benchmarks/types'

export const photoTilted10x10: OcrFixture = {
  id: 'photo-tilted-10x10',
  label: 'Photo 10×10 (de biais, sombre, colonne vide)',
  imageUrl: '/test-fixtures/photo-tilted-10x10.webp',
  grid: 'tilted',
  size: { rows: 10, cols: 10 },
  rowClues: [[3], [1, 3], [1, 2], [1, 2], [1, 2], [1, 1], [1, 4], [2, 1, 2], [1, 1, 1], [1]],
  colClues: [[0], [2], [1, 2, 2], [2, 4], [1], [2], [2, 2], [2, 1, 1], [4], [4]],
  gridHint: { firstCell: { x: 1019, y: 1149 }, lastCell: { x: 2108, y: 2232 } },
}
