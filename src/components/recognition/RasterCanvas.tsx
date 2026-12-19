import { useEffect, useRef } from 'react'
import type { Box, Point, Raster } from '@/lib/recognition/types'

interface RasterCanvasProps {
  raster: Raster
  /** Partie de l'image à montrer (toute l'image par défaut). */
  crop?: Box
  /** Plus grand côté du dessin, en pixels : une photo de 12 Mpx n'a pas besoin d'être dessinée en entier. */
  maxSide?: number
  /** Dessin par-dessus l'image ; `toCanvas` convertit un point de l'image en point du dessin. */
  overlay?: (ctx: CanvasRenderingContext2D, toCanvas: (p: Point) => Point) => void
  /** Point touché, en pixels de l'image. */
  onPoint?: (p: Point) => void
  className?: string
  label: string
}

/** Une image de la reconnaissance (Raster), ou une partie, dessinée dans un canvas. */
export default function RasterCanvas({
  raster,
  crop,
  maxSide = 1200,
  overlay,
  onPoint,
  className,
  label,
}: RasterCanvasProps) {
  const ref = useRef<HTMLCanvasElement>(null)
  const box = crop ?? { x0: 0, y0: 0, x1: raster.width, y1: raster.height }
  const w = Math.max(1, box.x1 - box.x0)
  const h = Math.max(1, box.y1 - box.y0)
  const scale = Math.min(1, maxSide / Math.max(w, h))
  const { x0, y0 } = box

  useEffect(() => {
    const canvas = ref.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    const full = document.createElement('canvas')
    full.width = w
    full.height = h
    const data = raster.data as Uint8ClampedArray<ArrayBuffer>
    const image = new ImageData(data, raster.width, raster.height)
    full.getContext('2d')?.putImageData(image, -x0, -y0, x0, y0, w, h)
    ctx.drawImage(full, 0, 0, canvas.width, canvas.height)
    overlay?.(ctx, (p) => ({ x: (p.x - x0) * scale, y: (p.y - y0) * scale }))
  }, [raster, x0, y0, w, h, scale, overlay])

  const handlePointer = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!onPoint) return
    const rect = e.currentTarget.getBoundingClientRect()
    onPoint({
      x: x0 + ((e.clientX - rect.left) / rect.width) * w,
      y: y0 + ((e.clientY - rect.top) / rect.height) * h,
    })
  }

  return (
    <canvas
      ref={ref}
      width={Math.round(w * scale)}
      height={Math.round(h * scale)}
      className={className}
      aria-label={label}
      role="img"
      onPointerDown={onPoint ? handlePointer : undefined}
    />
  )
}
