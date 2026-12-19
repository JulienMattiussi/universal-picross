import { useEffect, useRef, useState } from 'react'
import GameBoard from '@/components/game/GameBoard'
import type { InputMode } from '@/components/game/GameGrid'
import InputModeToggle from '@/components/game/InputModeToggle'
import VictoryOverlay from '@/components/game/VictoryOverlay'
import ImportPanel from '@/components/importer/ImportPanel'
import PhotoToPuzzlePanel from '@/components/photoToPuzzle/PhotoToPuzzlePanel'
import RecognitionPanel from '@/components/recognition/RecognitionPanel'
import SolverPanel from '@/components/solver/SolverPanel'
import Button from '@/components/ui/Button'
import { useGame } from '@/hooks/useGame'
import { useTimer } from '@/hooks/useTimer'
import { useTranslation } from '@/i18n/useTranslation'
import { useDebugStore } from '@/store/debugStore'

interface GamePageProps {
  /** Mode d'entrée : 'image'/'camera' pour OCR, 'photo' pour photo-to-puzzle, undefined pour génération */
  importMode?: 'image' | 'camera' | 'photo'
  onBack: () => void
}

export default function GamePage({ importMode, onBack }: GamePageProps) {
  const { puzzle, grid, status, cheated, fillCell, markCell, clearCell, reset } = useGame()
  const t = useTranslation()
  const { formatted } = useTimer()
  const boardRef = useRef<HTMLDivElement>(null)
  const [inputMode, setInputMode] = useState<InputMode>('fill')
  const [importDone, setImportDone] = useState(!importMode)
  const [screenWidth, setScreenWidth] = useState(window.innerWidth)
  // Ancien import (Tesseract), gardé en mode diagnostic jusqu'à son retrait
  const { debug } = useDebugStore()
  const [legacyImport, setLegacyImport] = useState(false)

  useEffect(() => {
    const onResize = () => setScreenWidth(window.innerWidth)
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])

  // Calcul de la taille de cellule — contraint sur mobile uniquement
  const cellSize = (() => {
    if (!puzzle) return 32
    const MOBILE_BREAKPOINT = 640
    if (screenWidth >= MOBILE_BREAKPOINT) return 32
    const maxRowClueCount = Math.max(...puzzle.clues.rows.map((c) => c.length))
    const totalCols = maxRowClueCount + puzzle.cols
    // screenWidth - 32 (px-4 padding) - 4 (bordure grille)
    const available = screenWidth - 36
    return Math.max(12, Math.floor(available / totalCols))
  })()

  // Quand le puzzle est chargé depuis l'import, masquer l'ImportPanel
  // (ajustement pendant le rendu plutôt que dans un effet, cf. react.dev "you might not need an effect")
  if (importMode && !importDone && status === 'playing') {
    setImportDone(true)
  }

  const [prevPuzzle, setPrevPuzzle] = useState(puzzle)
  if (puzzle !== prevPuzzle) {
    setPrevPuzzle(puzzle)
    setInputMode('fill')
  }

  useEffect(() => {
    boardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }, [puzzle])

  const showImport = importMode && !importDone

  return (
    <main className="flex flex-col items-center gap-6 py-6 px-4 min-h-svh">
      {/* Breadcrumb */}
      <div className="w-full max-w-2xl">
        <button
          onClick={onBack}
          className="text-sm text-txt-muted hover:text-txt-secondary transition-colors cursor-pointer"
        >
          ← {t.common.back}
        </button>
      </div>

      {/* Flux import */}
      {showImport && (
        <div className="w-full max-w-sm">
          {importMode === 'photo' ? (
            <PhotoToPuzzlePanel />
          ) : legacyImport ? (
            <ImportPanel mode={importMode!} />
          ) : (
            <RecognitionPanel mode={importMode!} />
          )}
          {debug && importMode !== 'photo' && (
            <button
              onClick={() => setLegacyImport(!legacyImport)}
              className="mt-2 cursor-pointer text-xs text-txt-muted underline"
            >
              {legacyImport ? 'nouvel import' : 'ancien import (Tesseract)'}
            </button>
          )}
        </div>
      )}

      {/* Jeu */}
      {puzzle && importDone && (
        <>
          {/* Animation de victoire */}
          {status === 'solved' && <VictoryOverlay cheated={cheated} />}

          {/* Barre supérieure */}
          <div className="flex items-center justify-between w-full max-w-2xl">
            <span className="font-mono text-lg text-txt-secondary">{formatted}</span>
            {status === 'solved' && (
              <span
                className={
                  cheated ? 'text-status-error font-semibold' : 'text-status-success font-semibold'
                }
              >
                {cheated ? t.game.cheater : t.game.bravo}
              </span>
            )}
            <Button variant="ghost" size="sm" onClick={reset}>
              {t.common.restart}
            </Button>
          </div>

          {/* Plateau */}
          <div ref={boardRef} className="overflow-auto max-w-full">
            <GameBoard
              puzzle={puzzle}
              grid={grid}
              cellSize={cellSize}
              onFill={fillCell}
              onMark={markCell}
              onClear={clearCell}
              inputMode={inputMode}
            />
          </div>

          {/* Toggle fill / mark / erase */}
          <InputModeToggle value={inputMode} onChange={setInputMode} />

          {/* Solveur */}
          <div className="w-full max-w-sm">
            <SolverPanel />
          </div>
        </>
      )}
    </main>
  )
}
