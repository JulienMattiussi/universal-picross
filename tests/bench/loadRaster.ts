import { resolve } from 'node:path'
import sharp from 'sharp'
import type { Raster } from '@/lib/recognition/types'

const PUBLIC_DIR = resolve(import.meta.dirname, '../../public')

/** Décode une image de fixture (`imageUrl` relatif à `public/`) en Raster RGBA. */
export async function loadRaster(imageUrl: string): Promise<Raster> {
  const { data, info } = await sharp(resolve(PUBLIC_DIR, imageUrl.replace(/^\//, '')))
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true })
  return {
    width: info.width,
    height: info.height,
    data: new Uint8ClampedArray(data.buffer, data.byteOffset, data.byteLength),
  }
}
