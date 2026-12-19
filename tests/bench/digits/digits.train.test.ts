import { writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { it } from 'vitest'
import { OCR_FIXTURES } from '@/lib/image/benchmarks'
import {
  decodeDigitNet,
  forward,
  logSoftmax,
  type DigitNet,
  type EncodedDigitNet,
} from '@/lib/recognition/digitNet'
import { corpusGlyphs, gameOf, type LabeledGlyph } from './corpusGlyphs'
import { syntheticGlyphs } from './syntheticGlyphs'
import { trainNet, type Sample } from './trainNet'
import { print, ShapeTally } from '../report'

/**
 * `make train-digits` : entraîne le classifieur de chiffres et réécrit ses poids.
 *
 * 1. Mesure honnête : pour chaque jeu du corpus, un réseau entraîné sans ce jeu le lit. La
 *    température qui rend ces lectures les plus vraisemblables est retenue (calibration).
 * 2. Modèle livré : entraîné sur tout (chiffres synthétiques et corpus), avec cette température,
 *    poids sur 8 bits dans src/lib/recognition/digitWeights.ts.
 */

const SYNTHETIC_PER_BASE = 10
/** Chaque chiffre du corpus compte pour autant d'exemples (il y en a peu, mais ce sont les vrais). */
const CORPUS_REPEAT = 3
const EPOCHS = 15
const OUT = resolve(import.meta.dirname, '../../../src/lib/recognition/digitWeights.ts')

const trainingSet = (synth: Sample[], corpus: LabeledGlyph[]) => [
  ...synth,
  ...corpus.flatMap((g) => new Array<Sample>(CORPUS_REPEAT).fill(g)),
]

const rank = (net: DigitNet, g: LabeledGlyph, temperature = 1) => {
  const lp = logSoftmax(forward(net, g.features).logits, temperature)
  return { lp, order: [...lp.keys()].sort((a, b) => lp[b] - lp[a]) }
}

function quantize(values: Float32Array) {
  const max = values.reduce((m, v) => Math.max(m, Math.abs(v)), 0) || 1
  const scale = max / 127
  const bytes = Int8Array.from(values, (v) => Math.round(v / scale))
  return { scale, data: Buffer.from(bytes.buffer).toString('base64') }
}

it('entraîne et écrit le classifieur de chiffres', async () => {
  const synth = await syntheticGlyphs(SYNTHETIC_PER_BASE)
  const corpus = await corpusGlyphs()
  print(`\nExemples : ${synth.length} synthétiques, ${corpus.length} du corpus`)

  // 1. Mesure honnête, jeu par jeu
  const heldOut: { glyph: LabeledGlyph; net: DigitNet }[] = []
  const rows: string[] = []
  for (const game of [...new Set(corpus.map((g) => gameOf(g.fixture)))]) {
    const net = trainNet(
      trainingSet(
        synth,
        corpus.filter((g) => gameOf(g.fixture) !== game),
      ),
      { epochs: EPOCHS },
    )
    const test = corpus.filter((g) => gameOf(g.fixture) === game)
    const top1 = test.filter((g) => rank(net, g).order[0] === g.label).length
    const top2 = test.filter((g) => rank(net, g).order.slice(0, 2).includes(g.label)).length
    rows.push(`  ${game.padEnd(26)} ${`${top1}/${test.length}`.padEnd(9)} ${top2}/${test.length}`)
    for (const glyph of test) heldOut.push({ glyph, net })
  }
  let temperature = 1
  let best = -Infinity
  for (let t = 1; t <= 4; t += 0.05) {
    const ll = heldOut.reduce((acc, { glyph, net }) => acc + rank(net, glyph, t).lp[glyph.label], 0)
    if (ll > best) [temperature, best] = [Number(t.toFixed(2)), ll]
  }
  const top1 = heldOut.filter(({ glyph, net }) => rank(net, glyph).order[0] === glyph.label).length
  print('\nLecture des chiffres, chaque jeu lu par un réseau entraîné sans lui')
  print(`  ${'jeu'.padEnd(26)} ${'en tête'.padEnd(9)} dans les 2 premiers`)
  rows.forEach((r) => print(r))
  print(`  Total : ${top1}/${heldOut.length} ; température retenue ${temperature}`)
  const byShape = new ShapeTally()
  for (const { glyph, net } of heldOut) {
    const shape = OCR_FIXTURES.find((f) => f.id === glyph.fixture)!.grid
    byShape.add('chiffres lus justes', shape, rank(net, glyph).order[0] === glyph.label)
  }
  print(byShape.table())
  print(`  Log-vraisemblance moyenne : ${(best / heldOut.length).toFixed(3)}`)

  // 2. Modèle livré
  const net = trainNet(trainingSet(synth, corpus), { epochs: EPOCHS })
  const encoded: EncodedDigitNet = {
    inputs: net.inputs,
    hidden: net.hidden,
    temperature,
    w1: quantize(net.w1),
    b1: [...net.b1].map((v) => Number(v.toFixed(5))),
    w2: quantize(net.w2),
    b2: [...net.b2].map((v) => Number(v.toFixed(5))),
  }
  const shipped = decodeDigitNet(encoded)
  const agree = corpus.filter((g) => rank(shipped, g).order[0] === rank(net, g).order[0]).length
  print(`  Poids sur 8 bits : même lecture que le modèle d'origine sur ${agree}/${corpus.length}`)
  writeFileSync(
    OUT,
    `// Généré par \`make train-digits\` (tests/bench/digits/digits.train.test.ts) : ne pas modifier.\n` +
      `import type { EncodedDigitNet } from '@/lib/recognition/digitNet'\n\n` +
      `export const DIGIT_WEIGHTS: EncodedDigitNet = ${JSON.stringify(encoded)}\n`,
  )
  print(`  Écrit : ${OUT}\n`)
}, 1_800_000)
