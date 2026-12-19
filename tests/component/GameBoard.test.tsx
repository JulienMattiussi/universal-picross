import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import GameBoard from '@/components/game/GameBoard'
import type { PlayGrid } from '@/lib/types'

function makePlayGrid(rows: number, cols: number): PlayGrid {
  return Array.from({ length: rows }, () => Array(cols).fill('unknown'))
}

describe('GameBoard', () => {
  it('rend la grille et les indices', () => {
    const puzzle = {
      rows: 5,
      cols: 5,
      clues: {
        rows: [[5], [1, 1], [5], [1, 1], [5]],
        cols: [[5], [1, 1, 1], [1, 1, 1], [1, 1, 1], [5]],
      },
    }
    const grid = makePlayGrid(5, 5)
    render(<GameBoard puzzle={puzzle} grid={grid} onFill={vi.fn()} onMark={vi.fn()} />)
    expect(screen.getByRole('grid')).toBeInTheDocument()
    expect(screen.getAllByRole('gridcell').length).toBeGreaterThanOrEqual(25)
  })

  it('affiche les indices numériques des lignes', () => {
    const puzzle = {
      rows: 3,
      cols: 3,
      clues: {
        rows: [[3], [0], [2]],
        cols: [[2], [1], [2]],
      },
    }
    const grid = makePlayGrid(3, 3)
    render(<GameBoard puzzle={puzzle} grid={grid} onFill={vi.fn()} onMark={vi.fn()} />)
    // Les chiffres 3, 2 doivent apparaître dans les indices
    const allText = screen.getAllByText('3')
    expect(allText.length).toBeGreaterThan(0)
  })
})
