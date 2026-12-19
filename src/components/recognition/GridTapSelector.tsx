import { useCallback, useState } from 'react'
import Button from '@/components/ui/Button'
import RasterCanvas from '@/components/recognition/RasterCanvas'
import { useTranslation } from '@/i18n/useTranslation'
import type { GridHint, Point, Raster } from '@/lib/recognition/types'

interface GridTapSelectorProps {
  raster: Raster
  onHint: (hint: GridHint) => void
}

const MARKER_COLOR = '#f97316'

/** L'utilisateur montre la grille : la case en haut à gauche, puis celle en bas à droite. */
export default function GridTapSelector({ raster, onHint }: GridTapSelectorProps) {
  const t = useTranslation()
  const [first, setFirst] = useState<Point | null>(null)

  const handlePoint = (p: Point) => {
    if (!first) setFirst(p)
    else onHint({ firstCell: first, lastCell: p })
  }

  const overlay = useCallback(
    (ctx: CanvasRenderingContext2D, toCanvas: (p: Point) => Point) => {
      if (!first) return
      const { x, y } = toCanvas(first)
      ctx.strokeStyle = MARKER_COLOR
      ctx.lineWidth = 3
      ctx.beginPath()
      ctx.arc(x, y, 10, 0, 2 * Math.PI)
      ctx.stroke()
    },
    [first],
  )

  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm text-txt-secondary">
        {first ? t.recognition.tapSecond : t.recognition.tapFirst}
      </p>
      <RasterCanvas
        raster={raster}
        overlay={overlay}
        onPoint={handlePoint}
        className="w-full rounded-lg cursor-crosshair touch-none"
        label={t.recognition.phaseTap}
      />
      {first && (
        <Button variant="ghost" size="sm" onClick={() => setFirst(null)}>
          {t.recognition.tapRestart}
        </Button>
      )}
    </div>
  )
}
