import { defineConfig } from 'vitest/config'
import bench from './vitest.bench.config.ts'

// Entraînement du classifieur de chiffres (`make train-digits`) : réécrit
// src/lib/recognition/digitWeights.ts. Séparé du banc, car plus long. Pas de mergeConfig :
// il concatène les `include`, et le banc tournerait avec.
export default defineConfig({
  ...bench,
  test: { ...bench.test, include: ['tests/bench/**/*.train.test.ts'], testTimeout: 1_800_000 },
})
