import { useState } from 'react'
import Button from '@/components/ui/Button'
import Duration from '@/components/recognition/Duration'
import RasterCanvas from '@/components/recognition/RasterCanvas'
import { useTranslation } from '@/i18n/useTranslation'
import { formatClue, parseClue, type ReviewLine } from '@/lib/recognition/recognizePuzzle'
import type { LineRef, Raster } from '@/lib/recognition/types'

interface ClueReviewProps {
  /** Image redressée, d'où sont tirés les extraits des indices. */
  raster: Raster
  lines: ReviewLine[]
  /** Lignes à faire confirmer ; les autres ne s'affichent que sur demande. */
  toReview: LineRef[]
  failed: boolean
  ms: number
  busy: boolean
  error: string | null
  onSubmit: (rows: number[][], cols: number[][]) => void
}

const keyOf = (l: LineRef) => `${l.axis}-${l.index}`

/** Confirmation des lignes douteuses : l'extrait de l'image, la lecture retenue, les autres possibles. */
export default function ClueReview({
  raster,
  lines,
  toReview,
  failed,
  ms,
  busy,
  error,
  onSubmit,
}: ClueReviewProps) {
  const t = useTranslation()
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(lines.map((l) => [keyOf(l.line), formatClue(l.proposals[0] ?? [0])])),
  )
  const [showAll, setShowAll] = useState(toReview.length === 0)
  const [invalid, setInvalid] = useState<string[]>([])
  const doubtful = new Set(toReview.map(keyOf))
  const shown = showAll ? lines : lines.filter((l) => doubtful.has(keyOf(l.line)))

  const label = (l: LineRef) =>
    (l.axis === 'row' ? t.recognition.rowLabel : t.recognition.colLabel).replace(
      '{n}',
      String(l.index + 1),
    )

  const submit = () => {
    const parsed = lines.map((l) => ({ line: l.line, clue: parseClue(values[keyOf(l.line)]) }))
    const bad = parsed.filter((p) => p.clue === null).map((p) => keyOf(p.line))
    setInvalid(bad)
    if (bad.length > 0) {
      setShowAll(true)
      return
    }
    const axis = (a: LineRef['axis']) =>
      parsed.filter((p) => p.line.axis === a).map((p) => p.clue as number[])
    onSubmit(axis('row'), axis('col'))
  }

  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-txt-secondary">
        {failed ? t.recognition.reviewFailed : t.recognition.reviewIntro} <Duration ms={ms} />
      </p>
      <ul className="flex flex-col gap-3">
        {shown.map((l) => {
          const key = keyOf(l.line)
          return (
            <li key={key} className="flex items-start gap-3">
              {/* Agrandi (les indices font souvent quelques pixels) : une ligne à la largeur
                  disponible, une colonne à hauteur fixe */}
              <div className="flex min-w-0 flex-1 justify-center">
                <RasterCanvas
                  raster={raster}
                  crop={l.box}
                  maxSide={480}
                  className={[
                    'max-w-full rounded border border-brd bg-surface [image-rendering:pixelated]',
                    l.line.axis === 'row' ? 'h-auto w-full' : 'h-40 w-auto',
                  ].join(' ')}
                  label={label(l.line)}
                />
              </div>
              <div className="flex w-28 shrink-0 flex-col gap-1">
                <label className="flex flex-col gap-1 text-xs text-txt-muted">
                  {label(l.line)}
                  <input
                    value={values[key]}
                    onChange={(e) => setValues({ ...values, [key]: e.target.value })}
                    inputMode="numeric"
                    className={[
                      'w-full rounded border bg-surface px-2 py-1 font-mono text-sm text-txt',
                      invalid.includes(key) ? 'border-status-error' : 'border-brd-strong',
                    ].join(' ')}
                  />
                </label>
                <div className="flex flex-wrap gap-1">
                  {l.proposals.slice(1).map((p) => (
                    <button
                      key={formatClue(p)}
                      type="button"
                      onClick={() => setValues({ ...values, [key]: formatClue(p) })}
                      className="cursor-pointer rounded border border-brd px-1.5 font-mono text-xs text-txt-secondary hover:border-primary-400"
                    >
                      {formatClue(p)}
                    </button>
                  ))}
                </div>
              </div>
            </li>
          )
        })}
      </ul>
      {!showAll && (
        <Button variant="ghost" size="sm" onClick={() => setShowAll(true)}>
          {t.recognition.showAll}
        </Button>
      )}
      {invalid.length > 0 && (
        <p className="text-sm text-status-error">{t.recognition.errorInvalid}</p>
      )}
      {error && <p className="text-sm text-status-error">{error}</p>}
      <Button onClick={submit} disabled={busy}>
        {t.recognition.play}
      </Button>
    </div>
  )
}
