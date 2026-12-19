import type { SolutionGrid } from '@/lib/types'

interface PixelPreviewProps {
  grid: SolutionGrid
  maxSize?: number
  /** Cases à faire ressortir (en orange), par exemple celles que la retouche a changées. */
  highlight?: [number, number][]
}

export default function PixelPreview({ grid, maxSize = 280, highlight = [] }: PixelPreviewProps) {
  const rows = grid.length
  const cols = grid[0]?.length ?? 0
  const cellSize = Math.floor(maxSize / Math.max(rows, cols))
  const highlighted = new Set(highlight.map(([r, c]) => `${r},${c}`))

  const cellClass = (filled: boolean, r: number, c: number) => {
    if (highlighted.has(`${r},${c}`)) return filled ? 'bg-primary-600' : 'bg-primary-200'
    return filled ? 'bg-cell-filled' : 'bg-cell-empty'
  }

  return (
    <div
      className="inline-grid border-2 border-brd-heavy rounded"
      style={{
        gridTemplateColumns: `repeat(${cols}, ${cellSize}px)`,
        gridTemplateRows: `repeat(${rows}, ${cellSize}px)`,
      }}
    >
      {grid.flatMap((row, r) =>
        row.map((filled, c) => (
          <div
            key={`${r}-${c}`}
            data-testid="pixel"
            className={cellClass(filled, r, c)}
            style={{ width: cellSize, height: cellSize }}
          />
        )),
      )}
    </div>
  )
}
