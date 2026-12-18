import type { SolutionGrid } from '@/lib/types'
import type { OcrFixture } from '@/lib/image/benchmarks'

interface FixtureBoardProps {
  fixture: OcrFixture
  /** Si fournie, les cases remplies de la solution sont noircies. */
  solution?: SolutionGrid | null
  cellSize: number
}

/**
 * Grille de picross en lecture seule, reconstruite depuis la solution transcrite d'une fixture.
 * Les indices sont placés du même côté que sur l'image d'origine pour faciliter la relecture.
 */
export default function FixtureBoard({ fixture, solution, cellSize }: FixtureBoardProps) {
  const { rowClues, colClues } = fixture
  const R = rowClues.length
  const C = colClues.length
  const maxRowClues = Math.max(...rowClues.map((c) => c.length))
  const maxColClues = Math.max(...colClues.map((c) => c.length))
  const flipped = fixture.clueLayout === 'bottom-right'
  const thick = R % 5 === 0 && C % 5 === 0

  // Position (1-based, CSS grid) de la première case de la grille
  const firstRow = flipped ? 1 : maxColClues + 1
  const firstCol = flipped ? 1 : maxRowClues + 1

  const clueClass = (alt: boolean) =>
    `flex items-center justify-center font-semibold text-txt ${alt ? 'bg-surface-tertiary' : 'bg-surface-secondary'}`

  const items: React.ReactNode[] = []

  colClues.forEach((clue, j) => {
    clue.forEach((value, t) => {
      const row = flipped ? firstRow + R + t : maxColClues - clue.length + 1 + t
      items.push(
        <div
          key={`c${j}-${t}`}
          className={clueClass(j % 2 === 1)}
          style={{ gridRow: row, gridColumn: firstCol + j }}
        >
          {value}
        </div>,
      )
    })
  })

  rowClues.forEach((clue, i) => {
    clue.forEach((value, t) => {
      const col = flipped ? firstCol + C + t : maxRowClues - clue.length + 1 + t
      items.push(
        <div
          key={`r${i}-${t}`}
          className={clueClass(i % 2 === 1)}
          style={{ gridRow: firstRow + i, gridColumn: col }}
        >
          {value}
        </div>,
      )
    })
  })

  for (let i = 0; i < R; i++) {
    for (let j = 0; j < C; j++) {
      const classes = [
        'border-r border-b border-brd-strong',
        solution?.[i]?.[j] ? 'bg-cell-filled' : 'bg-cell-empty',
        j === 0 || (thick && j % 5 === 0) ? 'border-l-2 border-l-brd-heavy' : '',
        i === 0 || (thick && i % 5 === 0) ? 'border-t-2 border-t-brd-heavy' : '',
        j === C - 1 ? 'border-r-2 border-r-brd-heavy' : '',
        i === R - 1 ? 'border-b-2 border-b-brd-heavy' : '',
      ]
      items.push(
        <div
          key={`g${i}-${j}`}
          role="gridcell"
          className={classes.filter(Boolean).join(' ')}
          style={{ gridRow: firstRow + i, gridColumn: firstCol + j }}
        />,
      )
    }
  }

  return (
    <div
      role="grid"
      aria-label={`Grille ${fixture.label}`}
      className="grid tabular-nums"
      style={{
        gridTemplateColumns: `repeat(${maxRowClues + C}, ${cellSize}px)`,
        gridTemplateRows: `repeat(${maxColClues + R}, ${cellSize}px)`,
        fontSize: cellSize * 0.55,
      }}
    >
      {items}
    </div>
  )
}
