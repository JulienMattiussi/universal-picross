import type { OcrFixture } from '@/lib/corpus/types'
import { freePicross2c } from '@/lib/corpus/fixtures/freePicross2c'
import { picross05393 } from '@/lib/corpus/fixtures/picross05393'
import { picross05393Marked } from '@/lib/corpus/fixtures/picross05393Marked'
import { easyPicross10x10 } from '@/lib/corpus/fixtures/easyPicross10x10'
import { easyPicross10x10Small } from '@/lib/corpus/fixtures/easyPicross10x10Small'
import { pixel5x5Tiny } from '@/lib/corpus/fixtures/pixel5x5Tiny'
import { djape30x20 } from '@/lib/corpus/fixtures/djape30x20'
import { cthulhu20x20 } from '@/lib/corpus/fixtures/cthulhu20x20'
import { purple20x20Filled } from '@/lib/corpus/fixtures/purple20x20Filled'
import { cluesRightBottom15x15 } from '@/lib/corpus/fixtures/cluesRightBottom15x15'
import { photoGreen20x15 } from '@/lib/corpus/fixtures/photoGreen20x15'
import { photoBlue15x15 } from '@/lib/corpus/fixtures/photoBlue15x15'
import { photoBlurry10x10 } from '@/lib/corpus/fixtures/photoBlurry10x10'
import { photoTilted10x10 } from '@/lib/corpus/fixtures/photoTilted10x10'
import { photoYellow10x10 } from '@/lib/corpus/fixtures/photoYellow10x10'
import { photoMoire15x15 } from '@/lib/corpus/fixtures/photoMoire15x15'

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

export type { ClueLayout, GridShape, OcrFixture } from '@/lib/corpus/types'
export { GRID_SHAPE_LABELS } from '@/lib/corpus/types'
