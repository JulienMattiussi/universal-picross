import { beforeEach, describe, expect, it } from 'vitest'
import { puzzleFromSolution } from '@/lib/generator'
import { formatDuration, withPlay, withResult, type LibraryEntry } from '@/lib/library'
import { centerSquare } from '@/lib/thumbnail'
import { useLibraryStore } from '@/store/libraryStore'

const puzzleA = puzzleFromSolution([
  [true, false],
  [true, true],
])
const puzzleB = puzzleFromSolution([
  [true, true],
  [false, true],
])

function entry(over: Partial<LibraryEntry> = {}): LibraryEntry {
  return {
    id: 'a',
    createdAt: 0,
    source: 'grid',
    thumbnail: '',
    puzzle: puzzleA,
    status: 'unsolved',
    bestSeconds: null,
    plays: 0,
    ...over,
  }
}

describe('résultats', () => {
  it('compte les parties', () => {
    expect(withPlay(withPlay(entry())).plays).toBe(2)
  })

  it('garde le meilleur temps des réussites sans solveur', () => {
    const once = withResult(entry(), { seconds: 90, cheated: false })
    expect(once).toMatchObject({ status: 'solved', bestSeconds: 90 })
    expect(withResult(once, { seconds: 120, cheated: false }).bestSeconds).toBe(90)
    expect(withResult(once, { seconds: 40, cheated: false }).bestSeconds).toBe(40)
  })

  it('le solveur ne fait jamais reculer une réussite', () => {
    expect(withResult(entry(), { seconds: 5, cheated: true })).toMatchObject({
      status: 'cheated',
      bestSeconds: null,
    })
    const solved = entry({ status: 'solved', bestSeconds: 60 })
    expect(withResult(solved, { seconds: 5, cheated: true })).toBe(solved)
  })

  it('formate les durées', () => {
    expect(formatDuration(0)).toBe('00:00')
    expect(formatDuration(75)).toBe('01:15')
    expect(formatDuration(3725)).toBe('62:05')
  })
})

describe('libraryStore', () => {
  beforeEach(() => {
    localStorage.clear()
    useLibraryStore.setState({ entries: [] })
  })

  it('range les picross du plus récent au plus ancien, sans doublon, et les sauvegarde', () => {
    const { add } = useLibraryStore.getState()
    const a = add(puzzleA, 'grid', 'data:a')
    const b = add(puzzleB, 'subject', 'data:b')
    expect(add(puzzleA, 'grid', 'data:autre')).toBe(a)
    expect(useLibraryStore.getState().entries.map((e) => e.id)).toEqual([b, a])
    expect(JSON.parse(localStorage.getItem('picross-library')!)).toHaveLength(2)
  })

  it('note les parties et les résultats, et supprime', () => {
    const store = useLibraryStore.getState()
    const id = store.add(puzzleA, 'grid', '')
    store.startPlay(id)
    store.recordResult(id, { seconds: 42, cheated: false })
    expect(useLibraryStore.getState().entries[0]).toMatchObject({
      plays: 1,
      status: 'solved',
      bestSeconds: 42,
    })
    store.remove(id)
    expect(useLibraryStore.getState().entries).toEqual([])
  })
})

describe('centerSquare', () => {
  it('garde le carré centré', () => {
    // 3×1 : pixels de luminosité 10, 20, 30 ; le carré centré est celui du milieu
    const data = new Uint8ClampedArray([10, 10, 10, 255, 20, 20, 20, 255, 30, 30, 30, 255])
    const square = centerSquare({ width: 3, height: 1, data })
    expect(square.width).toBe(1)
    expect(Array.from(square.data)).toEqual([20, 20, 20, 255])
  })
})
