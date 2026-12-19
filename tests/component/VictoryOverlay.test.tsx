import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import VictoryOverlay from '@/components/game/VictoryOverlay'
import { useI18nStore } from '@/i18n/i18nStore'

describe('VictoryOverlay', () => {
  beforeEach(() => useI18nStore.setState({ locale: 'fr' }))

  it('félicite avec le temps de résolution et se ferme', () => {
    render(<VictoryOverlay cheated={false} time="02:13" />)
    expect(screen.getByRole('dialog', { name: 'Bravo !' })).toBeInTheDocument()
    expect(screen.getByText(/Résolu en 02:13/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Continuer' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('reste ouverte quand on touche le fond (le clic qui suit le toucher gagnant)', () => {
    render(<VictoryOverlay cheated={false} time="00:09" />)
    fireEvent.click(screen.getByRole('dialog'))
    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })

  it('taquine le tricheur sans afficher de temps', () => {
    render(<VictoryOverlay cheated time="00:05" />)
    expect(screen.getByRole('dialog', { name: 'Tricheur !' })).toBeInTheDocument()
    expect(screen.queryByText(/Résolu en/)).not.toBeInTheDocument()
  })
})
