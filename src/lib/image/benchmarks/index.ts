import type { BenchFixture, OcrFixture } from '@/lib/image/benchmarks/types'
import { freePicross2c } from '@/lib/image/benchmarks/fixtures/freePicross2c'
import { picross05393 } from '@/lib/image/benchmarks/fixtures/picross05393'
import { picross05393Marked } from '@/lib/image/benchmarks/fixtures/picross05393Marked'
import { easyPicross10x10 } from '@/lib/image/benchmarks/fixtures/easyPicross10x10'
import { easyPicross10x10Small } from '@/lib/image/benchmarks/fixtures/easyPicross10x10Small'
import { pixel5x5Tiny } from '@/lib/image/benchmarks/fixtures/pixel5x5Tiny'
import { djape30x20 } from '@/lib/image/benchmarks/fixtures/djape30x20'
import { cthulhu20x20 } from '@/lib/image/benchmarks/fixtures/cthulhu20x20'
import { purple20x20Filled } from '@/lib/image/benchmarks/fixtures/purple20x20Filled'
import { cluesRightBottom15x15 } from '@/lib/image/benchmarks/fixtures/cluesRightBottom15x15'
import { photoGreen20x15 } from '@/lib/image/benchmarks/fixtures/photoGreen20x15'
import { photoBlue15x15 } from '@/lib/image/benchmarks/fixtures/photoBlue15x15'
import { photoBlurry10x10 } from '@/lib/image/benchmarks/fixtures/photoBlurry10x10'
import { photoTilted10x10 } from '@/lib/image/benchmarks/fixtures/photoTilted10x10'
import { photoYellow10x10 } from '@/lib/image/benchmarks/fixtures/photoYellow10x10'
import { photoMoire15x15 } from '@/lib/image/benchmarks/fixtures/photoMoire15x15'

/** Toutes les images avec solution vérifiée (page de debug « fixtures »). */
export const OCR_FIXTURES: OcrFixture[] = [
  freePicross2c,
  picross05393,
  picross05393Marked,
  easyPicross10x10,
  easyPicross10x10Small,
  pixel5x5Tiny,
  djape30x20,
  cthulhu20x20,
  purple20x20Filled,
  cluesRightBottom15x15,
  photoGreen20x15,
  photoBlue15x15,
  photoBlurry10x10,
  photoTilted10x10,
  photoYellow10x10,
  photoMoire15x15,
]

/** Sous-ensemble utilisable par le banc OCR actuel (coins de cadrage connus). */
export const BENCH_FIXTURES: BenchFixture[] = OCR_FIXTURES.filter(
  (f): f is BenchFixture => f.defaultCorners !== undefined,
)

export type { BenchFixture, ClueLayout, GridShape, OcrFixture } from '@/lib/image/benchmarks/types'
export { GRID_SHAPE_LABELS } from '@/lib/image/benchmarks/types'
