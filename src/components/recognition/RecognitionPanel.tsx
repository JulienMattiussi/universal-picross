import { useEffect, useRef, useState } from 'react'
import CameraCapture from '@/components/importer/CameraCapture'
import ImageUploader from '@/components/importer/ImageUploader'
import ClueReview from '@/components/recognition/ClueReview'
import GridPreview from '@/components/recognition/GridPreview'
import GridTapSelector from '@/components/recognition/GridTapSelector'
import Spinner from '@/components/ui/Spinner'
import { useGame } from '@/hooks/useGame'
import { useTranslation } from '@/i18n/useTranslation'
import {
  linesToReview,
  type CluesCheck,
  type LocatedGrid,
  type PuzzleReading,
} from '@/lib/recognition/recognizePuzzle'
import { RecognitionSession } from '@/lib/recognition/recognitionSession'
import type { GridHint, Raster } from '@/lib/recognition/types'
import { useDebugStore } from '@/store/debugStore'

type Phase = 'upload' | 'locating' | 'tap' | 'confirm' | 'reading' | 'review'

interface RecognitionPanelProps {
  mode: 'image' | 'camera'
}

/**
 * Import d'un picross depuis une image (nouveau pipeline, src/lib/recognition) : la grille est
 * trouvée seule ou montrée en deux touches, confirmée, puis ses indices sont lus. Une lecture
 * sûre lance la partie ; sinon, les lignes douteuses sont à confirmer. Tout le calcul tourne dans
 * un worker.
 */
export default function RecognitionPanel({ mode }: RecognitionPanelProps) {
  const t = useTranslation()
  const { loadPuzzle, reset } = useGame()
  const session = useRef<RecognitionSession | null>(null)
  const [phase, setPhase] = useState<Phase>('upload')
  const [source, setSource] = useState<Raster | null>(null)
  const [located, setLocated] = useState<LocatedGrid | null>(null)
  const [reading, setReading] = useState<PuzzleReading | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [checking, setChecking] = useState(false)

  useEffect(() => () => session.current?.close(), [])

  const fail = () => {
    setError(t.recognition.errorFailed)
    setPhase('upload')
  }

  const showLocated = (grid: LocatedGrid) => {
    setLocated(grid)
    if (grid.lattice) {
      setMessage(null)
      setPhase('confirm')
    } else {
      setMessage(t.recognition.gridNotFound)
      setPhase('tap')
    }
  }

  const handleImage = (image: ImageData) => {
    session.current?.close()
    session.current = new RecognitionSession()
    const raster = { width: image.width, height: image.height, data: image.data }
    setSource(raster)
    setError(null)
    setPhase('locating')
    session.current.locate({ raster }).then(showLocated, fail)
  }

  const handleHint = (hint: GridHint) => {
    setPhase('locating')
    session.current!.locate({ hint }).then(showLocated, fail)
  }

  /** Lance la partie si les indices sont jouables ; sinon dit pourquoi. */
  const play = (check: CluesCheck): boolean => {
    if (check.ok) {
      loadPuzzle(check.puzzle)
      reset()
      return true
    }
    setError(
      check.reason === 'no-solution'
        ? t.recognition.errorNoSolution
        : t.recognition.errorSeveralSolutions,
    )
    return false
  }

  const checkAndPlay = async (rows: number[][], cols: number[][]) => {
    setChecking(true)
    setError(null)
    try {
      return play(await session.current!.check(rows, cols))
    } catch {
      setError(t.recognition.errorFailed)
      return false
    } finally {
      setChecking(false)
    }
  }

  const handleConfirm = async () => {
    setPhase('reading')
    try {
      const result = await session.current!.read()
      setReading(result)
      const best = result.decode.best
      // En mode diagnostic, la lecture est toujours montrée, même sûre
      if (result.decode.status === 'verified' && best && !useDebugStore.getState().debug) {
        if (await checkAndPlay(best.rows, best.cols)) return
      }
      setPhase('review')
    } catch {
      fail()
    }
  }

  const back: Partial<Record<Phase, () => void>> = {
    tap: () => setPhase('upload'),
    confirm: () => setPhase('upload'),
    review: () => setPhase('confirm'),
  }

  const titles: Record<Phase, string> = {
    upload: mode === 'image' ? t.import.phaseUploadImage : t.import.phaseUploadCamera,
    locating: t.recognition.phaseLocating,
    tap: t.recognition.phaseTap,
    confirm: t.recognition.phaseConfirmGrid,
    reading: t.recognition.phaseReading,
    review: t.recognition.phaseReview,
  }

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-brd bg-surface-card p-4 shadow-sm">
      <div className="flex items-center gap-2">
        {back[phase] && (
          <button
            onClick={back[phase]}
            className="cursor-pointer text-sm text-txt-muted transition-colors hover:text-txt-secondary"
            aria-label={t.common.back}
          >
            ←
          </button>
        )}
        <h3 className="font-semibold text-txt">{titles[phase]}</h3>
      </div>

      {error && phase !== 'review' && <p className="text-sm text-status-error">{error}</p>}

      {phase === 'upload' &&
        (mode === 'image' ? (
          <ImageUploader onImage={handleImage} />
        ) : (
          <CameraCapture onCapture={handleImage} />
        ))}

      {(phase === 'locating' || phase === 'reading') && (
        <div className="flex justify-center py-4">
          <Spinner />
        </div>
      )}

      {phase === 'tap' && source && (
        <>
          {message && <p className="text-sm text-warn-text">{message}</p>}
          <GridTapSelector raster={source} onHint={handleHint} />
        </>
      )}

      {phase === 'confirm' && located?.lattice && (
        <GridPreview
          raster={located.rectified}
          lattice={located.lattice}
          ms={located.ms}
          onConfirm={handleConfirm}
          onReject={() => {
            setMessage(null)
            setPhase('tap')
          }}
        />
      )}

      {phase === 'review' && located && reading && (
        <ClueReview
          raster={located.rectified}
          lines={reading.lines}
          toReview={linesToReview(reading)}
          failed={reading.decode.status === 'failed'}
          ms={reading.ms}
          busy={checking}
          error={error}
          onSubmit={checkAndPlay}
        />
      )}
    </div>
  )
}
