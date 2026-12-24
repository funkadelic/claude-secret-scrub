import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    include: ['hooks/**/*.test.ts'],
    // Claude Code supplies this module only under `claude plugin test`.
    alias: {
      'claude-code/testing': fileURLToPath(
        new URL('./test/claude-code-testing.ts', import.meta.url),
      ),
    },
    coverage: {
      provider: 'v8',
      include: ['hooks/**/*.ts'],
      exclude: ['hooks/**/*.test.ts'],
      reporter: ['text', 'lcov'],
      thresholds: { 100: true },
    },
  },
})
