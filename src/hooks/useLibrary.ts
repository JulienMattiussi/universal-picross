import { useEffect } from 'react'
import type { LibraryEntry, LibrarySource } from '@/lib/library'
import type { PicrossPuzzle } from '@/lib/types'
import { useGameStore } from '@/store/gameStore'
import { useLibraryStore } from '@/store/libraryStore'

/** Lancer une partie en la rangeant dans la picrossothèque. */
export function useLibraryPlay() {
  const loadPuzzle = useGameStore((s) => s.loadPuzzle)
  const { add, startPlay } = useLibraryStore.getState()

  return {
    /** Range un picross créé depuis une photo (ou retrouve le même) et le lance. */
    playNew: (puzzle: PicrossPuzzle, source: LibrarySource, thumbnail: string) => {
      const id = add(puzzle, source, thumbnail)
      startPlay(id)
      loadPuzzle(puzzle, id)
    },
    playEntry: (entry: LibraryEntry) => {
      startPlay(entry.id)
      loadPuzzle(entry.puzzle, entry.id)
    },
  }
}

/** Note dans la picrossothèque chaque victoire d'un de ses picross (temps, solveur ou non). */
export function useLibraryRecording() {
  const status = useGameStore((s) => s.status)

  useEffect(() => {
    if (status !== 'solved') return
    // Lu à la victoire, pas depuis le rendu : le chrono et `cheated` y sont à jour
    const { libraryId, elapsedSeconds, cheated } = useGameStore.getState()
    if (libraryId) {
      useLibraryStore.getState().recordResult(libraryId, { seconds: elapsedSeconds, cheated })
    }
  }, [status])
}
