import { useCallback } from 'react'
import Button from '@/components/ui/Button'
import Duration from '@/components/recognition/Duration'
import RasterCanvas from '@/components/recognition/RasterCanvas'
import { useTranslation } from '@/i18n/useTranslation'
import type { GridLattice } from '@/lib/recognition/gridLattice'
import type { Point, Raster } from '@/lib/recognition/types'

interface GridPreviewProps {
  /** Image redressée, où la grille trouvée est droite. */
  raster: Raster
  lattice: GridLattice
  ms: number
  onConfirm: () => void
  onReject: () => void
}

const LINE_COLOR = '#f97316'

/** Le titre sans la place de son icône, comme étiquette de l'image. */
const withoutIcon = (text: string) => text.replace(/\s*\{icon\}/, '')

/** La grille trouvée, dessinée sur l'image, à faire confirmer avant de lire les indices. */
export default function GridPreview({
  raster,
  lattice,
  ms,
  onConfirm,
  onReject,
}: GridPreviewProps) {
  const t = useTranslation()
  const { colLines, rowLines } = lattice

  const overlay = useCallback(
    (ctx: CanvasRenderingContext2D, toCanvas: (p: Point) => Point) => {
      ctx.strokeStyle = LINE_COLOR
      ctx.lineWidth = 2
      const top = rowLines[0]
      const bottom = rowLines[rowLines.length - 1]
      const left = colLines[0]
      const right = colLines[colLines.length - 1]
      const segment = (a: Point, b: Point) => {
        const p = toCanvas(a)
        const q = toCanvas(b)
        ctx.beginPath()
        ctx.moveTo(p.x, p.y)
        ctx.lineTo(q.x, q.y)
        ctx.stroke()
      }
      for (const x of colLines) segment({ x, y: top }, { x, y: bottom })
      for (const y of rowLines) segment({ x: left, y }, { x: right, y })
    },
    [colLines, rowLines],
  )

  return (
    <div className="flex flex-col gap-2">
      <RasterCanvas
        raster={raster}
        overlay={overlay}
        className="w-full rounded-lg"
        label={withoutIcon(t.recognition.phaseConfirmGrid)}
      />
      <p className="text-sm text-txt-secondary">
        {t.recognition.gridFound
          .replace('{cols}', String(lattice.cols))
          .replace('{rows}', String(lattice.rows))}{' '}
        <Duration ms={ms} />
      </p>
      <div className="flex flex-col gap-2">
        <Button onClick={onConfirm}>{t.recognition.gridConfirm}</Button>
        <Button variant="secondary" onClick={onReject}>
          {t.recognition.gridReject}
        </Button>
      </div>
    </div>
  )
}
