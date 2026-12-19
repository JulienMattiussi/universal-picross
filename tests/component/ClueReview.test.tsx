import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import ClueReview from '@/components/recognition/ClueReview'
import { useI18nStore } from '@/i18n/i18nStore'
import type { ReviewLine } from '@/lib/recognition/recognizePuzzle'

const raster = { width: 4, height: 4, data: new Uint8ClampedArray(64) }
const box = { x0: 0, y0: 0, x1: 2, y1: 2 }
const lines: ReviewLine[] = [
  { line: { axis: 'row', index: 0 }, box, proposals: [[2]] },
  { line: { axis: 'row', index: 1 }, box, proposals: [[1, 1], [11]] },
  { line: { axis: 'col', index: 0 }, box, proposals: [[3]] },
]

const renderReview = (onSubmit = vi.fn()) => {
  render(
    <ClueReview
      raster={raster}
      lines={lines}
      toReview={[{ axis: 'row', index: 1 }]}
      failed={false}
      ms={420}
      busy={false}
      error={null}
      onSubmit={onSubmit}
    />,
  )
  return onSubmit
}

describe('ClueReview', () => {
  beforeEach(() => useI18nStore.setState({ locale: 'fr' }))

  it('ne montre que les lignes douteuses, avec les autres lectures possibles', () => {
    renderReview()
    expect(screen.getByRole('textbox', { name: 'Ligne 2' })).toHaveValue('1 1')
    expect(screen.queryByRole('textbox', { name: 'Ligne 1' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: '11' })).toBeInTheDocument()
    expect(screen.getByText('(en 0,4 s)')).toBeInTheDocument()
  })

  it('reprend une autre lecture d’un geste et rend tous les indices', () => {
    const onSubmit = renderReview()
    fireEvent.click(screen.getByRole('button', { name: '11' }))
    fireEvent.click(screen.getByRole('button', { name: 'Jouer' }))
    expect(onSubmit).toHaveBeenCalledWith([[2], [11]], [[3]])
  })

  it('signale une saisie invalide sans rien envoyer', () => {
    const onSubmit = renderReview()
    fireEvent.change(screen.getByRole('textbox', { name: 'Ligne 2' }), { target: { value: '1 x' } })
    fireEvent.click(screen.getByRole('button', { name: 'Jouer' }))
    expect(onSubmit).not.toHaveBeenCalled()
    expect(screen.getByText(/Indice invalide/)).toBeInTheDocument()
    // Toutes les lignes sont alors montrées
    expect(screen.getByRole('textbox', { name: 'Ligne 1' })).toBeInTheDocument()
  })
})
