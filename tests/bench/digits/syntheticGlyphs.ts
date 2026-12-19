import sharp from 'sharp'
import { FEATURE_COUNT, glyphFeatures } from '@/lib/recognition/glyphFeatures'
import { maxFilter } from '@/lib/recognition/morphology'
import { gaussianBlur } from '@/lib/recognition/raster'
import { makeRng } from '../../helpers/simulateOcr'
import { PIXEL_EMPTY_BOX, PIXEL_FONTS } from './pixelFonts'
import type { Sample } from './trainNet'

/**
 * Chiffres synthétiques pour l'entraînement : polices du système (rendues par sharp) et polices
 * pixel dessinées à la main, puis dégradés au hasard comme sur une capture ou une photo
 * (réduction, flou, bruit). Les polices dépendent de la machine : le modèle livré est entraîné
 * une fois puis commité.
 */

export const SYSTEM_FONTS = [
  'DejaVu Sans',
  'DejaVu Sans Mono',
  'DejaVu Serif',
  'Liberation Sans',
  'Liberation Sans Narrow',
  'Liberation Serif',
  'Liberation Mono',
  'FreeSans',
  'FreeSerif',
  'FreeMono',
  'Nimbus Sans',
  'Nimbus Roman',
  'Noto Sans',
  'Noto Serif',
  'Noto Sans Mono',
  'Lato',
  'Ubuntu',
  'Ubuntu Mono',
  'URW Gothic',
  'C059',
  'Courier 10 Pitch',
  'Bitstream Charter',
]

/** Image d'encre (0 = fond, 1 = encre) en flottants. */
interface InkImage {
  width: number
  height: number
  data: Float32Array
}

const RENDER_SIZE = 64

async function renderFont(font: string, bold: boolean, text: string): Promise<InkImage> {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${RENDER_SIZE * 1.5}" height="${RENDER_SIZE * 1.5}">
    <rect width="100%" height="100%" fill="white"/>
    <text x="50%" y="70%" text-anchor="middle" font-family="${font}" font-size="${RENDER_SIZE}" font-weight="${bold ? 'bold' : 'normal'}" fill="black">${text}</text></svg>`
  const { data, info } = await sharp(Buffer.from(svg))
    .greyscale()
    .raw()
    .toBuffer({ resolveWithObject: true })
  return {
    width: info.width,
    height: info.height,
    data: Float32Array.from(data, (v) => 1 - v / 255),
  }
}

function renderBitmap(rows: string[], scale: number): InkImage {
  const pad = scale * 2
  const width = rows[0].length * scale + 2 * pad
  const height = rows.length * scale + 2 * pad
  const data = new Float32Array(width * height)
  rows.forEach((row, y) =>
    [...row].forEach((c, x) => {
      if (c !== '#') return
      for (let j = 0; j < scale; j++) {
        for (let i = 0; i < scale; i++)
          data[(pad + y * scale + j) * width + pad + x * scale + i] = 1
      }
    }),
  )
  return { width, height, data }
}

/** Boîte de l'encre (au-dessus de `level`). */
function inkBox(img: InkImage, level: number) {
  let [x0, y0, x1, y1] = [img.width, img.height, 0, 0]
  for (let y = 0; y < img.height; y++) {
    for (let x = 0; x < img.width; x++) {
      if (img.data[y * img.width + x] <= level) continue
      x0 = Math.min(x0, x)
      y0 = Math.min(y0, y)
      x1 = Math.max(x1, x + 1)
      y1 = Math.max(y1, y + 1)
    }
  }
  return x1 > x0 ? { x0, y0, x1, y1 } : null
}

/** Réduction par moyenne de surface au facteur `s` (< 1). */
function resize(img: InkImage, s: number): InkImage {
  const width = Math.max(1, Math.round(img.width * s))
  const height = Math.max(1, Math.round(img.height * s))
  const data = new Float32Array(width * height)
  const fx = img.width / width
  const fy = img.height / height
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let acc = 0
      let n = 0
      for (let j = Math.floor(y * fy); j < Math.min(img.height, Math.ceil((y + 1) * fy)); j++) {
        for (let i = Math.floor(x * fx); i < Math.min(img.width, Math.ceil((x + 1) * fx)); i++) {
          acc += img.data[j * img.width + i]
          n++
        }
      }
      data[y * width + x] = acc / n
    }
  }
  return { width, height, data }
}

/** Dégrade une image d'encre et en tire l'entrée du classifieur. */
function degrade(base: InkImage, rng: () => number): Float32Array | null {
  const box = inkBox(base, 0.5)
  if (!box) return null
  const targetHeight = 7 + rng() * 29
  // Traits épaissis (police grasse, flou d'une photo qui bouche les creux)
  const grow = rng() < 0.4 ? Math.round(rng() * 0.1 * (box.y1 - box.y0)) : 0
  const thick =
    grow > 0 ? { ...base, data: maxFilter(base.data, base.width, base.height, grow) } : base
  let img = resize(thick, Math.min(1, targetHeight / (box.y1 - box.y0)))
  const blur = rng() < 0.5 ? 0 : rng() * 0.08 * targetHeight
  if (blur >= 0.3) img = { ...img, data: gaussianBlur(img.data, img.width, img.height, blur) }
  const noise = rng() < 0.5 ? 0 : rng() * 0.08
  const data = Float32Array.from(img.data, (v) => {
    const g = Math.sqrt(-2 * Math.log(rng() + 1e-12)) * Math.cos(2 * Math.PI * rng())
    return Math.max(0, v + noise * g)
  })
  // Même chaîne que sur les images : seuil à la moitié du contraste de la tache
  const sorted = Float32Array.from(data).sort()
  const cut = 0.45 * sorted[Math.floor(0.995 * (sorted.length - 1))]
  const mask = Uint8Array.from(data, (v) => (v >= cut ? 1 : 0))
  const glyph = inkBox({ ...img, data: Float32Array.from(mask) }, 0.5)
  if (!glyph) return null
  return glyphFeatures(data, mask, img.width, glyph)
}

export async function syntheticGlyphs(perBase: number, seed = 1): Promise<Sample[]> {
  const rng = makeRng(seed)
  const bases: { img: InkImage; label: number }[] = []
  for (const font of SYSTEM_FONTS) {
    for (const bold of [false, true]) {
      for (let d = 0; d <= 9; d++)
        bases.push({ img: await renderFont(font, bold, String(d)), label: d })
    }
  }
  for (const font of Object.values(PIXEL_FONTS)) {
    // Les polices pixel comptent autant que toutes les polices du système réunies
    for (let k = 0; k < SYSTEM_FONTS.length / 2; k++) {
      font.forEach((rows, d) => bases.push({ img: renderBitmap(rows, 4), label: d }))
    }
  }
  for (let k = 0; k < SYSTEM_FONTS.length; k++)
    bases.push({ img: renderBitmap(PIXEL_EMPTY_BOX, 4), label: 0 })
  const samples: Sample[] = []
  for (const { img, label } of bases) {
    for (let k = 0; k < perBase; k++) {
      const features = degrade(img, rng)
      if (features && features.length === FEATURE_COUNT) samples.push({ features, label })
    }
  }
  return samples
}
