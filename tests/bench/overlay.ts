import sharp from 'sharp'
import type { GridLattice } from '@/lib/recognition/gridLattice'
import type { Raster } from '@/lib/recognition/types'

/** Écrit l'image (redressée) avec les traits détectés en surimpression (contrôle visuel). */
export async function writeLatticeOverlay(
  raster: Raster,
  lattice: GridLattice | null,
  outPath: string,
): Promise<void> {
  const { width, height } = raster
  const lines: string[] = []
  if (lattice) {
    const [x0, x1] = [lattice.colLines[0], lattice.colLines[lattice.colLines.length - 1]]
    const [y0, y1] = [lattice.rowLines[0], lattice.rowLines[lattice.rowLines.length - 1]]
    lines.push(
      ...lattice.colLines.map((x) => `<line x1="${x}" y1="${y0}" x2="${x}" y2="${y1}"/>`),
      ...lattice.rowLines.map((y) => `<line x1="${x0}" y1="${y}" x2="${x1}" y2="${y}"/>`),
    )
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">
    <g stroke="#ff0066" stroke-width="1.5" stroke-opacity="0.85">${lines.join('')}</g></svg>`
  await sharp(Buffer.from(raster.data.buffer, raster.data.byteOffset, raster.data.byteLength), {
    raw: { width, height, channels: 4 },
  })
    .composite([{ input: Buffer.from(svg) }])
    .png()
    .toFile(outPath)
}
