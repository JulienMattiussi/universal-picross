import type { OcrFixture } from '@/lib/image/benchmarks/types'

export const pixel5x5Tiny: OcrFixture = {
  id: 'pixel-5x5-tiny',
  label: 'Picross 5×5 police pixel, image minuscule',
  imageUrl: '/test-fixtures/pixel-5x5-tiny.webp',
  grid: 'regular',
  size: { rows: 5, cols: 5 },
  rowClues: [[3], [1], [1], [3], [3]],
  colClues: [[2], [2], [5], [1], [1]],
}
