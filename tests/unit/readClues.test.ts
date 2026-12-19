import { describe, expect, it } from 'vitest'
import {
  DIGIT_CLASSES,
  classifyDigit,
  decodeDigitNet,
  logSoftmax,
} from '@/lib/recognition/digitNet'
import { FEATURE_COUNT, GLYPH_SIZE, glyphFeatures } from '@/lib/recognition/glyphFeatures'
import { lineReadings, shippedDigitNet } from '@/lib/recognition/readClues'
import type { Box } from '@/lib/recognition/types'
import type { LineSegmentations } from '@/lib/recognition/clueNumbers'
import { PIXEL_FONTS } from '../bench/digits/pixelFonts'

/** Un chiffre en police pixel agrandi `scale` fois, encre pleine, dans une image à marge de 2 px. */
function drawGlyph(rows: string[], scale: number) {
  const width = rows[0].length * scale + 4
  const height = rows.length * scale + 4
  const ink = new Float32Array(width * height)
  const mask = new Uint8Array(width * height)
  rows.forEach((row, y) =>
    [...row].forEach((c, x) => {
      if (c !== '#') return
      for (let j = 0; j < scale; j++)
        for (let i = 0; i < scale; i++) {
          const p = (y * scale + j + 2) * width + x * scale + i + 2
          ink[p] = 80
          mask[p] = 1
        }
    }),
  )
  const box: Box = { x0: 2, y0: 2, x1: width - 2, y1: height - 2 }
  return { ink, mask, width, box }
}

describe('glyphFeatures', () => {
  it('rend une image fixe, contraste ramené à 1, proportion en dernière valeur', () => {
    const g = drawGlyph(PIXEL_FONTS.classic[1], 3)
    const f = glyphFeatures(g.ink, g.mask, g.width, g.box)
    expect(f.length).toBe(FEATURE_COUNT)
    expect(Math.max(...f.slice(0, -1))).toBeCloseTo(1)
    expect(f[FEATURE_COUNT - 1]).toBeCloseTo(5 / 7)
  })

  it('donne presque la même entrée à deux tailles du même chiffre', () => {
    const at = (scale: number) => {
      const g = drawGlyph(PIXEL_FONTS.classic[8], scale)
      return glyphFeatures(g.ink, g.mask, g.width, g.box)
    }
    const small = at(2)
    const large = at(5)
    const diff = small.reduce((acc, v, i) => acc + Math.abs(v - large[i]), 0)
    expect(diff / (GLYPH_SIZE * GLYPH_SIZE)).toBeLessThan(0.05)
  })
})

describe('digitNet', () => {
  it('donne des log-probabilités normalisées', () => {
    const lp = logSoftmax(Float32Array.from([1, 2, 3, 0, 0, 0, 0, 0, 0, -1]), 1.5)
    expect([...lp].reduce((a, v) => a + Math.exp(v), 0)).toBeCloseTo(1)
  })

  it('décode des poids sur 8 bits (octet signé × échelle)', () => {
    const bytes = (values: number[]) =>
      Buffer.from(Int8Array.from(values).buffer).toString('base64')
    const net = decodeDigitNet({
      inputs: 2,
      hidden: 1,
      temperature: 1,
      w1: { scale: 0.5, data: bytes([2, -4]) },
      b1: [0],
      w2: { scale: 0.1, data: bytes([...Array(DIGIT_CLASSES).keys()].map((k) => k - 5)) },
      b2: new Array(DIGIT_CLASSES).fill(0),
    })
    expect([...net.w1]).toEqual([1, -2])
    expect(net.w2[0]).toBeCloseTo(-0.5)
    // Entrée (3, 1) : couche cachée 1·3 - 2·1 = 1, sorties (k - 5)·0,1 : le 9 en tête
    const lp = classifyDigit(net, Float32Array.from([3, 1]))
    expect([...lp].indexOf(Math.max(...lp))).toBe(9)
  })

  it('le modèle livré lit les chiffres d\u2019une police pixel classique', () => {
    const net = shippedDigitNet()
    expect(net.inputs).toBe(FEATURE_COUNT)
    PIXEL_FONTS.classic.forEach((rows, digit) => {
      const g = drawGlyph(rows, 3)
      const lp = classifyDigit(net, glyphFeatures(g.ink, g.mask, g.width, g.box))
      expect([...lp].indexOf(Math.max(...lp))).toBe(digit)
    })
  })
})

describe('lineReadings', () => {
  // Une boîte par chiffre ; x0 désigne le chiffre lu (presque sûr), x1 le second choix
  const box = (digit: number, second = digit): Box => ({ x0: digit, y0: 0, x1: second, y1: 0 })
  const digitOf = (b: Box) =>
    Float32Array.from({ length: DIGIT_CLASSES }, (_, d) =>
      d === b.x0 ? Math.log(0.9) : d === b.x1 ? Math.log(0.09) : Math.log(0.001),
    )
  const line = (...segmentations: { numbers: Box[][]; logProb: number }[]): LineSegmentations => ({
    line: { axis: 'row', index: 0 },
    segmentations,
  })

  it('combine découpage et chiffres, du plus probable au moins probable', () => {
    const l = line(
      { numbers: [[box(1), box(2)]], logProb: Math.log(0.6) },
      { numbers: [[box(1)], [box(2)]], logProb: Math.log(0.4) },
    )
    const readings = lineReadings(l, 15, digitOf)
    expect(readings.slice(0, 2).map((r) => r.clue)).toEqual([[12], [1, 2]])
  })

  it('écarte les nombres trop grands pour la ligne et les zéros en tête', () => {
    const l = line({ numbers: [[box(1), box(2)]], logProb: 0 })
    expect(lineReadings(l, 10, digitOf).every((r) => r.clue[0] <= 10)).toBe(true)
    const zero = line({ numbers: [[box(0, 1), box(5)]], logProb: 0 })
    expect(lineReadings(zero, 20, digitOf)[0].clue).toEqual([15])
  })

  it('écarte les lectures qui ne tiennent pas dans la ligne', () => {
    const l = line({ numbers: [[box(3)], [box(3, 1)]], logProb: 0 })
    const readings = lineReadings(l, 5, digitOf)
    expect(readings[0].clue).toEqual([3, 1])
    expect(readings.every((r) => r.clue[0] + r.clue[1] + 1 <= 5)).toBe(true)
  })

  it('lit une ligne sans indice, ou un « 0 » seul, comme une ligne vide', () => {
    expect(lineReadings(line({ numbers: [], logProb: 0 }), 5, digitOf)[0].clue).toEqual([0])
    expect(lineReadings(line({ numbers: [[box(0)]], logProb: 0 }), 5, digitOf)[0].clue).toEqual([0])
  })

  it('additionne les découpages qui donnent la même lecture', () => {
    const l = line(
      { numbers: [[box(3)]], logProb: Math.log(0.5) },
      { numbers: [[box(3)]], logProb: Math.log(0.5) },
    )
    const [first] = lineReadings(l, 5, digitOf)
    expect(first.clue).toEqual([3])
    expect(first.logProb).toBeCloseTo(Math.log(0.9))
  })
})
