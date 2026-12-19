import { describe, expect, it } from 'vitest'
import { freePicross2c } from '@/lib/image/benchmarks/fixtures/freePicross2c'
import {
  formatClue,
  linesToReview,
  parseClue,
  puzzleFromClues,
  type PuzzleReading,
} from '@/lib/recognition/recognizePuzzle'
import type { DecodeResult } from '@/lib/recognition/types'

describe('parseClue', () => {
  it('lit des nombres séparés par des espaces ou des virgules', () => {
    expect(parseClue('3 1  2')).toEqual([3, 1, 2])
    expect(parseClue('3,1')).toEqual([3, 1])
  })

  it('lit une saisie vide ou « 0 » comme une ligne vide', () => {
    expect(parseClue('')).toEqual([0])
    expect(parseClue(' 0 ')).toEqual([0])
  })

  it('refuse ce qui n’est pas un indice', () => {
    expect(parseClue('3 a')).toBeNull()
    expect(parseClue('3 0 1')).toBeNull()
  })

  it('s’écrit comme il se lit', () => {
    expect(parseClue(formatClue([4, 10, 1]))).toEqual([4, 10, 1])
  })
})

describe('puzzleFromClues', () => {
  it('rend un puzzle jouable, avec sa solution, si elle est unique', () => {
    const check = puzzleFromClues(freePicross2c.rowClues, freePicross2c.colClues)
    expect(check.ok).toBe(true)
    if (check.ok) expect(check.puzzle.solution).toHaveLength(freePicross2c.size.rows)
  })

  it('refuse des indices sans solution', () => {
    const rows = freePicross2c.rowClues.map((c, i) => (i === 0 ? [1] : c))
    expect(puzzleFromClues(rows, freePicross2c.colClues)).toEqual({
      ok: false,
      reason: 'no-solution',
    })
  })

  it('refuse des indices à plusieurs solutions', () => {
    // Deux diagonales possibles
    expect(puzzleFromClues([[1], [1]], [[1], [1]])).toEqual({
      ok: false,
      reason: 'several-solutions',
    })
  })
})

describe('linesToReview', () => {
  const box = { x0: 0, y0: 0, x1: 1, y1: 1 }
  const reading = (decode: Partial<DecodeResult>): PuzzleReading => ({
    decode: {
      status: 'needs-review',
      best: null,
      corrections: [],
      doubtfulLines: [],
      alternatives: [],
      stats: { statesExplored: 0, solverCalls: 0 },
      ...decode,
    } as DecodeResult,
    lines: [
      { line: { axis: 'row', index: 0 }, box, proposals: [] },
      { line: { axis: 'row', index: 1 }, box, proposals: [] },
      { line: { axis: 'col', index: 0 }, box, proposals: [] },
    ],
    ms: 0,
  })

  it('rend les lignes douteuses et celles qui changent dans une combinaison rivale', () => {
    const lines = linesToReview(
      reading({
        doubtfulLines: [{ axis: 'col', index: 0 }],
        alternatives: [
          { rows: [], cols: [], logProb: 0, differingLines: [{ axis: 'row', index: 1 }] },
        ],
      }),
    )
    expect(lines).toEqual([
      { axis: 'row', index: 1 },
      { axis: 'col', index: 0 },
    ])
  })

  it('rend toutes les lignes quand la lecture a échoué', () => {
    expect(linesToReview(reading({ status: 'failed' }))).toHaveLength(3)
  })
})
