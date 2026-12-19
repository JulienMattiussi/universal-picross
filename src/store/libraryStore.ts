import { create } from 'zustand'
import {
  samePuzzle,
  withPlay,
  withResult,
  type LibraryEntry,
  type LibrarySource,
} from '@/lib/library'
import type { PicrossPuzzle } from '@/lib/types'

const STORAGE_KEY = 'picross-library'

function load(): LibraryEntry[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) return JSON.parse(raw) as LibraryEntry[]
  } catch {
    /* ignore */
  }
  return []
}

function save(entries: LibraryEntry[]) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(entries))
  } catch {
    // Stockage plein : la picrossothèque reste juste en mémoire jusqu'au rechargement
  }
}

interface LibraryStore {
  /** Du plus récent au plus ancien. */
  entries: LibraryEntry[]
  /** Ajoute un picross (ou retrouve le même déjà rangé) et rend son identifiant. */
  add: (puzzle: PicrossPuzzle, source: LibrarySource, thumbnail: string) => string
  startPlay: (id: string) => void
  recordResult: (id: string, result: { seconds: number; cheated: boolean }) => void
  remove: (id: string) => void
}

export const useLibraryStore = create<LibraryStore>((set, get) => {
  const update = (entries: LibraryEntry[]) => {
    save(entries)
    set({ entries })
  }
  const updateOne = (id: string, change: (entry: LibraryEntry) => LibraryEntry) =>
    update(get().entries.map((e) => (e.id === id ? change(e) : e)))

  return {
    entries: load(),

    add: (puzzle, source, thumbnail) => {
      const existing = get().entries.find((e) => samePuzzle(e.puzzle, puzzle))
      if (existing) return existing.id
      const entry: LibraryEntry = {
        id: crypto.randomUUID(),
        createdAt: Date.now(),
        source,
        thumbnail,
        puzzle,
        status: 'unsolved',
        bestSeconds: null,
        plays: 0,
      }
      update([entry, ...get().entries])
      return entry.id
    },

    startPlay: (id) => updateOne(id, withPlay),
    recordResult: (id, result) => updateOne(id, (e) => withResult(e, result)),
    remove: (id) => update(get().entries.filter((e) => e.id !== id)),
  }
})
