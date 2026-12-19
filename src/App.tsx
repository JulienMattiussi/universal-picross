import { useEffect, useState } from 'react'
import HomePage, { type ImportMode } from '@/pages/HomePage'
import GamePage from '@/pages/GamePage'
import OptionsPage from '@/pages/OptionsPage'
import FixtureReviewPage from '@/pages/FixtureReviewPage'
import LibraryPage from '@/pages/LibraryPage'
import { useDebugStore } from '@/store/debugStore'
import { useGameStore } from '@/store/gameStore'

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

type Page = 'home' | 'game' | 'options' | 'fixtures' | 'library'

export default function App() {
  const { debug, toggle } = useDebugStore()
  const [page, setPage] = useState<Page>('home')
  const [importMode, setImportMode] = useState<ImportMode | undefined>()
  /** Page où revient le bouton retour du jeu. */
  const [gameOrigin, setGameOrigin] = useState<'home' | 'library'>('home')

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

  const handleImport = (mode: ImportMode) => {
    // Reset le jeu précédent pour que l'import reparte de zéro
    useGameStore.setState({
      puzzle: null,
      grid: [],
      status: 'idle',
      cheated: false,
      libraryId: null,
    })
    setImportMode(mode)
    setGameOrigin('home')
    setPage('game')
  }

  const handleGenerated = () => {
    setImportMode(undefined)
    setGameOrigin('home')
    setPage('game')
  }

  const handlePlayFromLibrary = () => {
    setImportMode(undefined)
    setGameOrigin('library')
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
          onLibrary={() => setPage('library')}
        />
      )}
      {page === 'game' && (
        <GamePage
          importMode={importMode}
          onBack={gameOrigin === 'library' ? () => setPage('library') : goHome}
        />
      )}
      {page === 'library' && <LibraryPage onBack={goHome} onPlay={handlePlayFromLibrary} />}
      {page === 'options' && <OptionsPage onBack={goHome} />}
      {page === 'fixtures' && <FixtureReviewPage onBack={goHome} />}

      {debug && (
        <div className="fixed top-3 right-3 flex gap-2 items-center">
          <DebugChip label="fixtures" onClick={() => setPage('fixtures')} />
        </div>
      )}
    </>
  )
}
