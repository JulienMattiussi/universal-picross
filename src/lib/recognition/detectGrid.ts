import { detectGridLattice, type GridLattice } from '@/lib/recognition/gridLattice'
import { detectProfileLattice, ridgeMeasures } from '@/lib/recognition/profileLattice'
import { gaussianBlur, toLuminance } from '@/lib/recognition/raster'
import { rectifyScreen, type Rectified } from '@/lib/recognition/rectify'
import type { Raster } from '@/lib/recognition/types'

/** Lissage avant les profils : atténue le moiré de l'écran (période 3 à 4 px). */
const PHOTO_BLUR_SIGMA = 1

/**
 * Étape A complète : redresse l'image (photo de biais), puis cherche la grille de deux façons :
 * - bords francs (carte des contrastes) : captures d'écran, traits de 1 px ;
 * - profils de crêtes sur l'image lissée : photos (moiré, flou, dégradés de lumière).
 * La seconde ne sert que si la première ne trouve rien. Sans clic, les photos restent hors de
 * portée (voir detectGridFromHint) ; les étapes suivantes travaillent sur `rectified.raster`, où
 * la grille est droite.
 */
export function detectGrid(raster: Raster): {
  rectified: Rectified
  lattice: GridLattice | null
  /** Vrai si la grille retenue vient des profils de crêtes (lecture « photo »). */
  photoMode: boolean
} {
  const rectified = rectifyScreen(raster)
  const { width, height } = rectified.raster
  const sharp = detectGridLattice(rectified.raster)
  if (sharp) return { rectified, lattice: sharp, photoMode: false }
  const smooth = gaussianBlur(toLuminance(rectified.raster), width, height, PHOTO_BLUR_SIGMA)
  const photo = detectProfileLattice(ridgeMeasures(smooth, width, height), smooth, width, height)
  return { rectified, lattice: photo, photoMode: photo !== null }
}
