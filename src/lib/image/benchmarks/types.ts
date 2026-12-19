import type { Point } from '@/lib/image/types'
import type { GridHint } from '@/lib/recognition/types'

/** Côtés de la grille où sont imprimés les indices (lignes, puis colonnes). */
export type ClueLayout = 'top-left' | 'bottom-right'

/**
 * Forme de la grille dans l'image :
 * - `regular` : capture d'écran, traits droits et pas constant au pixel près ;
 * - `tilted` : photo d'un écran, grille penchée (rotation, perspective), floue ou moirée.
 */
export type GridShape = 'regular' | 'tilted'

/** Libellé d'une forme de grille dans les bancs et les pages de debug. */
export const GRID_SHAPE_LABELS: Record<GridShape, string> = {
  regular: 'régulière',
  tilted: 'penchée',
}

/**
 * Image de picross avec sa solution transcrite à la main (vérité terrain).
 * Une ligne vide s'écrit `[0]`, comme dans le modèle du jeu.
 */
export interface OcrFixture {
  id: string
  label: string
  imageUrl: string
  /** Déclarée à la main : le banc donne ses taux de réussite par forme de grille. */
  grid: GridShape
  size: { rows: number; cols: number }
  rowClues: number[][]
  colClues: number[][]
  /** Par défaut : indices des lignes à gauche, des colonnes en haut. */
  clueLayout?: ClueLayout
  /** Coins de cadrage pour le banc OCR actuel ; absents tant que personne ne les a mesurés. */
  defaultCorners?: [Point, Point]
  /** Les deux cases qu'un utilisateur toucherait (photos, où la grille n'est pas trouvée seule). */
  gridHint?: GridHint
}

/** Fixture utilisable par le banc OCR actuel, qui a besoin des coins de cadrage. */
export type BenchFixture = OcrFixture & { defaultCorners: [Point, Point] }
