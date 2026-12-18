import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import Cell from '@/components/game/Cell'

const defaultProps = {
  state: 'unknown' as const,
  row: 0,
  col: 0,
  size: 32,
}

describe('Cell', () => {
  it('se rend sans erreur', () => {
    render(<Cell {...defaultProps} />)
    expect(screen.getByRole('gridcell')).toBeInTheDocument()
  })

  it('affiche le bon aria-label', () => {
    render(<Cell {...defaultProps} row={1} col={2} />)
    expect(screen.getByRole('gridcell')).toHaveAttribute('aria-label', 'Case 2,3 : unknown')
  })

  it("affiche une croix pour l'état marked", () => {
    render(<Cell {...defaultProps} state="marked" />)
    expect(screen.getByRole('gridcell').querySelector('svg')).toBeInTheDocument()
  })

  it("n'affiche pas de croix pour l'état filled", () => {
    render(<Cell {...defaultProps} state="filled" />)
    expect(screen.getByRole('gridcell').querySelector('svg')).toBeNull()
  })

  it("applique la classe d'erreur quand isError=true", () => {
    render(<Cell {...defaultProps} isError={true} />)
    expect(screen.getByRole('gridcell').className).toContain('bg-error-cell')
  })
})
