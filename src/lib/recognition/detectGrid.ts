import { detectGridLattice, type GridLattice } from '@/lib/recognition/gridLattice'
import { rectifyScreen, type Rectified } from '@/lib/recognition/rectify'
import type { Raster } from '@/lib/recognition/types'

/**
 * Étape A sans clic : redresse l'image (photo de biais), puis cherche la grille par ses bords
 * francs. Fiable sur les captures d'écran ; une photo passe par detectGridFromHint. Les étapes
 * suivantes travaillent sur `rectified.raster`, où la grille est droite.
 */
export function detectGrid(raster: Raster): { rectified: Rectified; lattice: GridLattice | null } {
  const rectified = rectifyScreen(raster)
  return { rectified, lattice: detectGridLattice(rectified.raster) }
}
