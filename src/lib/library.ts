import type { PicrossPuzzle } from './types'

/** D'où vient un picross de la picrossothèque. */
export type LibrarySource = 'grid' | 'subject'

/** Meilleur résultat obtenu : réussi seul, avec le solveur, ou pas encore. */
export type LibraryStatus = 'unsolved' | 'cheated' | 'solved'

export interface LibraryEntry {
  id: string
  /** Date de création (ms depuis l'époque Unix). */
  createdAt: number
  source: LibrarySource
  /** Vignette de la photo d'origine (data URL JPEG), vide si elle n'a pas pu être faite. */
  thumbnail: string
  puzzle: PicrossPuzzle
  status: LibraryStatus
  /** Meilleur temps d'une réussite sans le solveur, en secondes. */
  bestSeconds: number | null
  /** Nombre de parties lancées. */
  plays: number
}

/** Même picross : mêmes indices (une même grille importée deux fois n'est gardée qu'une fois). */
export function samePuzzle(a: PicrossPuzzle, b: PicrossPuzzle): boolean {
  return JSON.stringify(a.clues) === JSON.stringify(b.clues)
}

export function withPlay(entry: LibraryEntry): LibraryEntry {
  return { ...entry, plays: entry.plays + 1 }
}

/** Ajoute une partie gagnée : le statut ne fait que progresser, le meilleur temps que baisser. */
export function withResult(
  entry: LibraryEntry,
  result: { seconds: number; cheated: boolean },
): LibraryEntry {
  if (result.cheated) {
    return entry.status === 'unsolved' ? { ...entry, status: 'cheated' } : entry
  }
  const bestSeconds =
    entry.bestSeconds === null ? result.seconds : Math.min(entry.bestSeconds, result.seconds)
  return { ...entry, status: 'solved', bestSeconds }
}

/** Durée au format mm:ss (les minutes peuvent dépasser 59). */
export function formatDuration(seconds: number): string {
  const minutes = Math.floor(seconds / 60)
  return `${String(minutes).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`
}
