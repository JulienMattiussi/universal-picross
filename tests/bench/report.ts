import { GRID_SHAPE_LABELS, type GridShape } from '@/lib/image/benchmarks'

/** Mise en forme des résultats des bancs : texte brut dans la sortie des tests. */

export const print = (text: string) => process.stdout.write(`${text}\n`)

export function table(headers: string[], rows: (string | number)[][]): string {
  const cells = [headers, ...rows.map((r) => r.map(String))]
  const widths = headers.map((_, c) => Math.max(...cells.map((r) => r[c].length)))
  const line = (r: string[]) => r.map((v, c) => v.padEnd(widths[c])).join('  ')
  return [line(cells[0]), widths.map((w) => '-'.repeat(w)).join('  '), ...cells.slice(1).map(line)]
    .map((l) => `  ${l}`)
    .join('\n')
}

const SHAPES = Object.keys(GRID_SHAPE_LABELS) as GridShape[]

/** Taux de réussite par forme de grille (régulière ou penchée), cumulés mesure par mesure. */
export class ShapeTally {
  private readonly counts = new Map<string, Record<GridShape, { ok: number; total: number }>>()

  add(measure: string, shape: GridShape, ok: number | boolean, total = 1) {
    if (!this.counts.has(measure))
      this.counts.set(measure, { regular: { ok: 0, total: 0 }, tilted: { ok: 0, total: 0 } })
    const c = this.counts.get(measure)![shape]
    c.ok += Number(ok)
    c.total += total
  }

  table(): string {
    const cell = ({ ok, total }: { ok: number; total: number }) =>
      total === 0 ? '-' : `${ok}/${total} (${Math.round((100 * ok) / total)} %)`
    return table(
      ['mesure', ...SHAPES.map((s) => `grille ${GRID_SHAPE_LABELS[s]}`)],
      [...this.counts].map(([measure, c]) => [measure, ...SHAPES.map((s) => cell(c[s]))]),
    )
  }
}
