import { useMemo } from 'react'
import FixtureBoard from '@/components/benchmark/FixtureBoard'
import { GRID_SHAPE_LABELS, OCR_FIXTURES, type OcrFixture } from '@/lib/image/benchmarks'
import { checkFixture, type FixtureCheck } from '@/lib/image/benchmarks/checkFixture'

interface FixtureReviewPageProps {
  onBack: () => void
}

const SOLUTION_LABEL = ['aucune solution', 'solution unique', 'plusieurs solutions']

function CheckSummary({ check }: { check: FixtureCheck }) {
  const problems = [
    !check.sizeMatches && 'nombre de lignes / colonnes différent de la taille déclarée',
    check.rowTotal !== check.colTotal &&
      `totaux différents : lignes ${check.rowTotal}, colonnes ${check.colTotal}`,
    check.overlongLines.length > 0 && `indices trop longs : ${check.overlongLines.join(', ')}`,
    check.solutionCount !== 1 && SOLUTION_LABEL[check.solutionCount],
  ].filter(Boolean)

  if (check.ok) {
    return (
      <p className="text-sm text-status-success">
        ✓ Totaux {check.rowTotal} / {check.colTotal}, solution unique
      </p>
    )
  }
  return <p className="text-sm text-status-error">✗ {problems.join(' · ')}</p>
}

function FixtureSection({ fixture }: { fixture: OcrFixture }) {
  const check = useMemo(() => checkFixture(fixture), [fixture])
  const { rows, cols } = fixture.size
  const maxClues = Math.max(...[...fixture.rowClues, ...fixture.colClues].map((c) => c.length))
  const cellSize = Math.max(20, Math.min(28, Math.floor(880 / (Math.max(rows, cols) + maxClues))))

  return (
    <section className="flex flex-col gap-3 border-t border-brd pt-6">
      <div>
        <h2 className="text-lg font-semibold text-txt">
          {fixture.label}{' '}
          <span className="font-normal text-txt-muted">
            {cols}×{rows} · grille {GRID_SHAPE_LABELS[fixture.grid]} ·{' '}
            <span className="font-mono">{fixture.id}</span>
          </span>
        </h2>
        <CheckSummary check={check} />
      </div>
      <div className="flex flex-wrap items-start gap-10">
        <figure className="flex flex-col gap-1">
          <figcaption className="text-xs text-txt-muted">Image d'origine</figcaption>
          <img
            src={fixture.imageUrl}
            alt={fixture.label}
            className="max-w-[640px] max-h-[640px] border border-brd"
          />
        </figure>
        <figure className="flex flex-col gap-1">
          <figcaption className="text-xs text-txt-muted">Grille reconstruite</figcaption>
          <FixtureBoard fixture={fixture} cellSize={cellSize} />
        </figure>
        <figure className="flex flex-col gap-1">
          <figcaption className="text-xs text-txt-muted">Grille résolue</figcaption>
          <FixtureBoard fixture={fixture} solution={check.solution} cellSize={cellSize} />
        </figure>
      </div>
    </section>
  )
}

/**
 * Page de debug : relecture des solutions transcrites à la main pour le banc OCR.
 * Chaque image est mise à côté de la grille reconstruite et de sa résolution.
 */
export default function FixtureReviewPage({ onBack }: FixtureReviewPageProps) {
  return (
    <main className="flex flex-col gap-6 py-6 px-4 min-h-svh">
      <header className="flex items-center justify-between max-w-7xl">
        <button
          onClick={onBack}
          className="text-sm text-txt-muted hover:text-txt-secondary transition-colors cursor-pointer"
        >
          ← Accueil
        </button>
        <h1 className="text-2xl font-bold text-txt">Fixtures OCR</h1>
        <div />
      </header>
      <p className="text-sm text-txt-secondary max-w-3xl">
        Pour chaque image : la grille reconstruite avec les indices transcrits (même disposition que
        l'original), puis sa résolution. Une erreur de transcription rend presque toujours les
        totaux incohérents ou la solution non unique.
      </p>
      {OCR_FIXTURES.map((f) => (
        <FixtureSection key={f.id} fixture={f} />
      ))}
    </main>
  )
}
