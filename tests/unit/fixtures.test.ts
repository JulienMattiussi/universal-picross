import { describe, it, expect } from 'vitest'
import { OCR_FIXTURES } from '@/lib/image/benchmarks'
import { checkFixture } from '@/lib/image/benchmarks/checkFixture'
import type { OcrFixture } from '@/lib/image/benchmarks'

const base: OcrFixture = {
  id: 'test',
  label: 'test',
  imageUrl: '',
  size: { rows: 2, cols: 2 },
  rowClues: [[2], [1]],
  colClues: [[2], [1]],
}

describe('checkFixture', () => {
  it('valide une fixture cohérente à solution unique', () => {
    const check = checkFixture(base)
    expect(check.ok).toBe(true)
    expect(check.solution).toEqual([
      [true, true],
      [true, false],
    ])
  })

  it('signale des totaux lignes / colonnes différents', () => {
    const check = checkFixture({ ...base, colClues: [[2], [2]] })
    expect(check.rowTotal).toBe(3)
    expect(check.colTotal).toBe(4)
    expect(check.ok).toBe(false)
  })

  it('signale une ligne dont les indices ne tiennent pas', () => {
    const check = checkFixture({ ...base, rowClues: [[1, 1], [1]], colClues: [[1], [1, 1]] })
    expect(check.overlongLines).toEqual(['L1', 'C2'])
    expect(check.ok).toBe(false)
  })

  it('signale une solution ambiguë', () => {
    const check = checkFixture({ ...base, rowClues: [[1], [1]], colClues: [[1], [1]] })
    expect(check.solutionCount).toBe(2)
    expect(check.ok).toBe(false)
  })
})

// Garde-fou du corpus : chaque solution transcrite doit être cohérente et unique.
describe.each(OCR_FIXTURES)('fixture $id', (fixture) => {
  it('a des indices cohérents et une solution unique', () => {
    const check = checkFixture(fixture)
    expect(check).toMatchObject({
      sizeMatches: true,
      overlongLines: [],
      solutionCount: 1,
    })
    expect(check.rowTotal).toBe(check.colTotal)
  })
})
