import { freePicross2c, type OcrFixture } from '@/lib/image/benchmarks/freePicross2c'
import { picross05393 } from '@/lib/image/benchmarks/picross05393'

export const OCR_FIXTURES: OcrFixture[] = [freePicross2c, picross05393]

export type { OcrFixture }
