import { useEffect, useState } from 'react'
import HomePage, { type ImportMode } from '@/pages/HomePage'
import GamePage from '@/pages/GamePage'
import OptionsPage from '@/pages/OptionsPage'
import TemplatesPage from '@/pages/TemplatesPage'
import OcrBenchmarkPage from '@/pages/OcrBenchmarkPage'
import FixtureReviewPage from '@/pages/FixtureReviewPage'
import { useDebugStore } from '@/store/debugStore'
import { useGameStore } from '@/store/gameStore'
import { useSettingsStore } from '@/store/settingsStore'
import { isOCRCached, preloadOCR } from '@/lib/preloadOCR'

function DebugChip({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      className="bg-surface-inverse text-txt-inverse text-xs font-mono px-2 py-0.5 rounded-full select-none cursor-pointer hover:opacity-80"
      onClick={onClick}
    >
      {label}
    </button>
  )
}

type Page = 'home' | 'game' | 'options' | 'templates' | 'ocr-bench' | 'fixtures'

export default function App() {
  const { debug, toggle } = useDebugStore()
  const [page, setPage] = useState<Page>('home')
  const [importMode, setImportMode] = useState<ImportMode | undefined>()

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.key === 'd') {
        e.preventDefault()
        toggle()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [toggle])

  // Préchargement OCR silencieux si le mode offline est activé
  useEffect(() => {
    const { offlineMode } = useSettingsStore.getState()
    if (!offlineMode) return
    isOCRCached().then((cached) => {
      if (!cached) preloadOCR()
    })
  }, [])

  const handleImport = (mode: ImportMode) => {
    // Reset le jeu précédent pour que l'import reparte de zéro
    useGameStore.setState({ puzzle: null, grid: [], status: 'idle', cheated: false })
    setImportMode(mode)
    setPage('game')
  }

  const handleGenerated = () => {
    setImportMode(undefined)
    setPage('game')
  }

  const goHome = () => {
    setPage('home')
    setImportMode(undefined)
  }

  return (
    <>
      {page === 'home' && (
        <HomePage
          onImport={handleImport}
          onGenerated={handleGenerated}
          onOptions={() => setPage('options')}
        />
      )}
      {page === 'game' && <GamePage importMode={importMode} onBack={goHome} />}
      {page === 'options' && <OptionsPage onBack={goHome} />}
      {page === 'templates' && <TemplatesPage onBack={goHome} />}
      {page === 'ocr-bench' && <OcrBenchmarkPage onBack={goHome} />}
      {page === 'fixtures' && <FixtureReviewPage onBack={goHome} />}

      {debug && (
        <div className="fixed top-3 right-3 flex gap-2 items-center">
          <DebugChip label="ocr-bench" onClick={() => setPage('ocr-bench')} />
          <DebugChip label="fixtures" onClick={() => setPage('fixtures')} />
          <DebugChip label="templates" onClick={() => setPage('templates')} />
        </div>
      )}
    </>
  )
}
