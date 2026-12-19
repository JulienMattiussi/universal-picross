import { act, fireEvent, render, renderHook, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import LibraryPage from '@/pages/LibraryPage'
import { useI18nStore } from '@/i18n/i18nStore'
import { puzzleFromSolution } from '@/lib/generator'
import { useGameStore } from '@/store/gameStore'
import { useLibraryStore } from '@/store/libraryStore'
import { useLibraryRecording } from '@/hooks/useLibrary'

const puzzle = puzzleFromSolution([
  [true, false],
  [true, true],
])

describe('LibraryPage', () => {
  beforeEach(() => {
    localStorage.clear()
    useI18nStore.setState({ locale: 'fr' })
    useLibraryStore.setState({ entries: [] })
  })

  it('invite à créer des picross quand elle est vide', () => {
    render(<LibraryPage onBack={vi.fn()} onPlay={vi.fn()} />)
    expect(screen.getByText(/Aucun picross pour l'instant/)).toBeInTheDocument()
  })

  it('montre la source, le statut et le meilleur temps, et relance la partie', () => {
    const id = useLibraryStore.getState().add(puzzle, 'subject', '')
    useLibraryStore.getState().recordResult(id, { seconds: 83, cheated: false })
    const onPlay = vi.fn()
    render(<LibraryPage onBack={vi.fn()} onPlay={onPlay} />)

    const card = screen.getByRole('listitem')
    expect(within(card).getByText(/Photo de sujet/)).toBeInTheDocument()
    expect(within(card).getByText(/Réussi/)).toBeInTheDocument()
    expect(within(card).getByText(/Meilleur temps 01:23/)).toBeInTheDocument()

    fireEvent.click(within(card).getByRole('button', { name: 'Jouer' }))
    expect(onPlay).toHaveBeenCalled()
    expect(useGameStore.getState()).toMatchObject({ puzzle, libraryId: id, status: 'playing' })
    expect(useLibraryStore.getState().entries[0].plays).toBe(1)
  })

  it('supprime après confirmation', () => {
    useLibraryStore.getState().add(puzzle, 'grid', '')
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    render(<LibraryPage onBack={vi.fn()} onPlay={vi.fn()} />)
    fireEvent.click(screen.getByRole('button', { name: 'Supprimer' }))
    expect(screen.queryByRole('listitem')).not.toBeInTheDocument()
  })
})

describe('useLibraryRecording', () => {
  it('note la victoire du picross en cours', () => {
    const id = useLibraryStore.getState().add(puzzle, 'grid', '')
    useGameStore.getState().loadPuzzle(puzzle, id)
    renderHook(() => useLibraryRecording())
    act(() => useGameStore.setState({ elapsedSeconds: 30, status: 'solved' }))
    expect(useLibraryStore.getState().entries[0]).toMatchObject({
      status: 'solved',
      bestSeconds: 30,
    })
  })
})
