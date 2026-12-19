import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import DrawingControls from '@/components/photoToPuzzle/DrawingControls'
import PixelPreview from '@/components/photoToPuzzle/PixelPreview'
import { useI18nStore } from '@/i18n/i18nStore'
import type { DrawSettings } from '@/lib/photo/drawing'

describe('DrawingControls', () => {
  beforeEach(() => useI18nStore.setState({ locale: 'fr' }))

  function setup(settings: DrawSettings) {
    const onChange = vi.fn()
    render(
      <DrawingControls
        gridSize={15}
        settings={settings}
        onGridSize={vi.fn()}
        onChange={onChange}
      />,
    )
    return onChange
  }

  it('monte le seuil quand on remplit davantage les cases sombres', () => {
    const onChange = setup({ threshold: 0.4, fillDark: true, clean: true })
    fireEvent.change(screen.getByLabelText('Remplissage'), { target: { value: '0.6' } })
    expect(onChange).toHaveBeenCalledWith({ threshold: 0.6, fillDark: true, clean: true })
  })

  it('baisse le seuil quand on remplit davantage les cases claires', () => {
    const onChange = setup({ threshold: 0.6, fillDark: false, clean: true })
    expect(screen.getByLabelText('Remplissage')).toHaveValue('0.4')
    fireEvent.change(screen.getByLabelText('Remplissage'), { target: { value: '0.7' } })
    expect(onChange.mock.calls[0][0].threshold).toBeCloseTo(0.3)
  })

  it('inverse et nettoie', () => {
    const onChange = setup({ threshold: 0.5, fillDark: true, clean: true })
    fireEvent.click(screen.getByLabelText(/Inverser/))
    expect(onChange).toHaveBeenLastCalledWith({ threshold: 0.5, fillDark: false, clean: true })
    fireEvent.click(screen.getByLabelText('Effacer les points isolés'))
    expect(onChange).toHaveBeenLastCalledWith({ threshold: 0.5, fillDark: true, clean: false })
  })
})

describe('PixelPreview', () => {
  it('fait ressortir les cases demandées', () => {
    render(
      <PixelPreview
        grid={[
          [true, false],
          [false, true],
        ]}
        highlight={[[0, 1]]}
      />,
    )
    const pixels = screen.getAllByTestId('pixel')
    expect(pixels[0]).toHaveClass('bg-cell-filled')
    expect(pixels[1]).toHaveClass('bg-primary-200')
    expect(pixels[2]).toHaveClass('bg-cell-empty')
  })
})
