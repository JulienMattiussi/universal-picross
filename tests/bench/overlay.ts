import { resolve } from 'node:path'
import sharp from 'sharp'
import type { GridLattice } from '@/lib/recognition/gridLattice'

const PUBLIC_DIR = resolve(import.meta.dirname, '../../public')

/** Écrit l'image de la fixture avec les traits détectés en surimpression (contrôle visuel). */
export async function writeLatticeOverlay(
  imageUrl: string,
  lattice: GridLattice,
  outPath: string,
): Promise<void> {
  const input = sharp(resolve(PUBLIC_DIR, imageUrl.replace(/^\//, '')))
  const { width, height } = await input.metadata()
  const [x0, x1] = [lattice.colLines[0], lattice.colLines[lattice.colLines.length - 1]]
  const [y0, y1] = [lattice.rowLines[0], lattice.rowLines[lattice.rowLines.length - 1]]
  const lines = [
    ...lattice.colLines.map((x) => `<line x1="${x}" y1="${y0}" x2="${x}" y2="${y1}"/>`),
    ...lattice.rowLines.map((y) => `<line x1="${x0}" y1="${y}" x2="${x1}" y2="${y}"/>`),
  ]
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">
    <g stroke="#ff0066" stroke-width="1.5" stroke-opacity="0.85">${lines.join('')}</g></svg>`
  await input
    .composite([{ input: Buffer.from(svg) }])
    .png()
    .toFile(outPath)
}
