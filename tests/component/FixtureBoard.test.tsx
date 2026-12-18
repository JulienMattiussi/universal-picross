import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import FixtureBoard from '@/components/benchmark/FixtureBoard'
import { checkFixture } from '@/lib/image/benchmarks/checkFixture'
import type { OcrFixture } from '@/lib/image/benchmarks'

const fixture: OcrFixture = {
  id: 'mini',
  label: 'Mini 3×2',
  imageUrl: '',
  size: { rows: 2, cols: 3 },
  rowClues: [[3], [1, 1]],
  colClues: [[2], [1], [2]],
}

describe('FixtureBoard', () => {
  it('rend une case par cellule de la grille et tous les indices', () => {
    render(<FixtureBoard fixture={fixture} cellSize={20} />)
    expect(screen.getAllByRole('gridcell')).toHaveLength(6)
    // 3 + 1 + 1 (lignes) et 2 + 1 + 2 (colonnes)
    expect(screen.getAllByText('1')).toHaveLength(3)
    expect(screen.getAllByText('2')).toHaveLength(2)
    expect(screen.getAllByText('3')).toHaveLength(1)
  })

  it('noircit exactement les cases remplies de la solution', () => {
    const { solution } = checkFixture(fixture)
    render(<FixtureBoard fixture={fixture} solution={solution} cellSize={20} />)
    const filled = screen
      .getAllByRole('gridcell')
      .filter((c) => c.className.includes('bg-cell-filled'))
    expect(filled).toHaveLength(5)
  })

  it('place les indices après la grille quand ils sont à droite et en bas', () => {
    render(<FixtureBoard fixture={{ ...fixture, clueLayout: 'bottom-right' }} cellSize={20} />)
    const firstCell = screen.getAllByRole('gridcell')[0]
    expect(firstCell.style.gridRow).toBe('1')
    expect(firstCell.style.gridColumn).toBe('1')
    expect(screen.getByText('3').style.gridColumn).toBe('4')
  })
})
