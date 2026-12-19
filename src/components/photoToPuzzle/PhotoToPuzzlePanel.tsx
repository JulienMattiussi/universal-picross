import BackButton from '@/components/ui/BackButton'
import { useMemo, useRef, useState } from 'react'
import ImageUploader from '@/components/capture/ImageUploader'
import CameraCapture from '@/components/capture/CameraCapture'
import Button from '@/components/ui/Button'
import Spinner from '@/components/ui/Spinner'
import DrawingControls from './DrawingControls'
import PixelPreview from './PixelPreview'
import {
  defaultDrawSettings,
  density,
  drawPhoto,
  measureCells,
  type DrawSettings,
} from '@/lib/photoDrawing'
import { processPhotoToPuzzle, type PhotoPuzzle } from '@/lib/photoToPuzzle'
import { downscale } from '@/lib/recognition/resample'
import type { Raster } from '@/lib/recognition/types'
import { useLibraryPlay } from '@/hooks/useLibrary'
import { centerSquare, makeThumbnail } from '@/lib/thumbnail'
import { useTranslation } from '@/i18n/useTranslation'

type Phase = 'upload' | 'adjust' | 'processing' | 'result'

/** Assez de pixels pour 20 cases, sans recalculer toute une photo à chaque réglage. */
const WORKING_SIDE = 800
const DEFAULT_SIZE = 15

export default function PhotoToPuzzlePanel() {
  const t = useTranslation()
  const { playNew } = useLibraryPlay()

  const [phase, setPhase] = useState<Phase>('upload')
  const [image, setImage] = useState<Raster | null>(null)
  const [gridSize, setGridSize] = useState(DEFAULT_SIZE)
  const [settings, setSettings] = useState<DrawSettings | null>(null)
  /** Puzzle retouché, montré avant de jouer quand la retouche a changé le dessin. */
  const [result, setResult] = useState<PhotoPuzzle | null>(null)
  const abortRef = useRef<AbortController | null>(null)

  const cells = useMemo(() => image && measureCells(image, gridSize), [image, gridSize])
  const photo = useMemo(() => cells && settings && drawPhoto(cells, settings), [cells, settings])
  const playable =
    photo !== null && density(photo.solution) >= 0.1 && density(photo.solution) <= 0.9

  const handleImage = (data: ImageData) => {
    const working = downscale(data, WORKING_SIDE).raster
    setImage(working)
    setSettings(defaultDrawSettings(measureCells(working, gridSize)))
    setPhase('adjust')
  }

  const play = ({ puzzle }: PhotoPuzzle) =>
    playNew(puzzle, 'subject', image ? makeThumbnail(centerSquare(image)) : '')

  const handleConfirm = async () => {
    if (!photo) return
    abortRef.current?.abort()
    const controller = new AbortController()
    abortRef.current = controller
    setPhase('processing')

    try {
      const processed = await processPhotoToPuzzle(photo, controller.signal)
      if (controller.signal.aborted) return
      if (processed.unique && processed.flipped.length === 0) {
        play(processed)
        return
      }
      setResult(processed)
      setPhase('result')
    } catch {
      /* AbortError */
    }
  }

  const handleBack = () => {
    abortRef.current?.abort()
    if (phase === 'adjust') {
      setImage(null)
      setSettings(null)
      setPhase('upload')
    } else {
      setResult(null)
      setPhase('adjust')
    }
  }

  const PHASE_TITLES: Record<Phase, string> = {
    upload: t.photoToPuzzle.title,
    adjust: t.photoToPuzzle.preview,
    processing: t.photoToPuzzle.processing,
    result: t.photoToPuzzle.ready,
  }

  return (
    <div className="flex flex-col gap-3 p-4 bg-surface-card rounded-xl border border-brd shadow-sm">
      <div className="flex items-center gap-2">
        {phase !== 'upload' && (
          <BackButton onClick={handleBack} label={t.common.previous} iconOnly />
        )}
        <h3 className="font-semibold text-txt">{PHASE_TITLES[phase]}</h3>
      </div>

      {phase === 'upload' && (
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-2">
            <span className="text-sm font-medium text-txt-secondary">📂 {t.home.openImage}</span>
            <ImageUploader onImage={handleImage} />
          </div>
          <div className="flex flex-col gap-2">
            <span className="text-sm font-medium text-txt-secondary">📷 {t.home.takePhoto}</span>
            <CameraCapture onCapture={handleImage} />
          </div>
        </div>
      )}

      {phase === 'adjust' && photo && settings && (
        <div className="flex flex-col items-center gap-4">
          <p className="text-sm text-txt-secondary">{t.photoToPuzzle.previewDesc}</p>
          <PixelPreview grid={photo.solution} />
          <DrawingControls
            gridSize={gridSize}
            settings={settings}
            onGridSize={setGridSize}
            onChange={setSettings}
          />
          {!playable && <p className="text-sm text-status-error">{t.photoToPuzzle.tooEmpty}</p>}
          <Button onClick={handleConfirm} disabled={!playable} className="w-full">
            {t.photoToPuzzle.confirmAndPlay}
          </Button>
        </div>
      )}

      {phase === 'processing' && (
        <div className="flex flex-col items-center gap-3 py-4">
          <Spinner />
          <span className="text-sm text-txt-secondary font-medium">
            {t.photoToPuzzle.processing}
          </span>
          <Button variant="secondary" size="sm" onClick={handleBack}>
            {t.common.cancel}
          </Button>
        </div>
      )}

      {phase === 'result' && result?.puzzle.solution && (
        <div className="flex flex-col items-center gap-4">
          <PixelPreview grid={result.puzzle.solution} highlight={result.flipped} />
          {result.flipped.length > 0 && (
            <p className="text-sm text-txt-secondary">
              {t.photoToPuzzle.retouched.replace('{count}', String(result.flipped.length))}
            </p>
          )}
          {!result.unique && (
            <div className="text-sm text-warn-text bg-warn-bg border border-warn-border rounded-lg px-3 py-2 w-full">
              {t.photoToPuzzle.notUnique}
            </div>
          )}
          <Button onClick={() => play(result)} className="w-full">
            {result.unique ? t.photoToPuzzle.confirmAndPlay : t.photoToPuzzle.playAnyway}
          </Button>
        </div>
      )}
    </div>
  )
}
