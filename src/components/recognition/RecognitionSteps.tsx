import { useTranslation } from '@/i18n/useTranslation'

interface RecognitionStepsProps {
  /** Étape en cours, à partir de 1. */
  current: number
}

/** Les étapes de l'import, numérotées : image, grille, indices. */
export default function RecognitionSteps({ current }: RecognitionStepsProps) {
  const t = useTranslation()
  const steps = [t.recognition.stepImage, t.recognition.stepGrid, t.recognition.stepClues]
  return (
    <ol className="flex items-center gap-2 text-xs">
      {steps.map((label, i) => {
        const n = i + 1
        const state = n < current ? 'done' : n === current ? 'current' : 'todo'
        return (
          <li
            key={label}
            aria-current={state === 'current' ? 'step' : undefined}
            className="flex items-center gap-1.5"
          >
            {i > 0 && <span className="h-px w-3 bg-brd-strong" aria-hidden="true" />}
            <span
              className={[
                'flex h-5 w-5 items-center justify-center rounded-full font-semibold',
                state === 'current'
                  ? 'bg-primary-500 text-txt-inverse'
                  : state === 'done'
                    ? 'bg-primary-100 text-primary-700'
                    : 'border border-brd-strong text-txt-muted',
              ].join(' ')}
            >
              {n}
            </span>
            <span className={state === 'current' ? 'font-medium text-txt' : 'text-txt-muted'}>
              {label}
            </span>
          </li>
        )
      })}
    </ol>
  )
}
