import { defineConfig } from 'vitest/config'
import { resolve } from 'path'

// Banc de reconnaissance : tourne dans Node (images décodées par sharp), à part des tests
// unitaires car plus long. Lancer avec `make bench`.
export default defineConfig({
  resolve: {
    alias: {
      '@': resolve(import.meta.dirname, 'src'),
    },
  },
  test: {
    environment: 'node',
    include: ['tests/bench/**/*.bench.test.ts'],
    testTimeout: 600_000,
  },
})
