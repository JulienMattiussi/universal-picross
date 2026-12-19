import { render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { TextWithGridIcon } from '@/components/recognition/GridIcon'
import RecognitionSteps from '@/components/recognition/RecognitionSteps'
import { useI18nStore } from '@/i18n/i18nStore'

describe('RecognitionSteps', () => {
  beforeEach(() => useI18nStore.setState({ locale: 'fr' }))

  it('numérote les étapes et marque celle en cours', () => {
    render(<RecognitionSteps current={2} />)
    const steps = screen.getAllByRole('listitem')
    expect(steps.map((s) => s.textContent)).toEqual(['1Image', '2Grille', '3Indices'])
    expect(steps[1]).toHaveAttribute('aria-current', 'step')
    expect(steps[0]).not.toHaveAttribute('aria-current')
  })
})

describe('TextWithGridIcon', () => {
  it('place l’icône à la place de {icon}', () => {
    const { container } = render(
      <h3>
        <TextWithGridIcon text="Est-ce bien la grille {icon} ?" />
      </h3>,
    )
    expect(container.textContent).toBe('Est-ce bien la grille  ?')
    expect(container.querySelector('svg')).not.toBeNull()
  })
})
