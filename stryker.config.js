// Run by hand as `npm run test:mutation`. Not in CI and not a gate.
export default {
  testRunner: 'vitest',
  mutate: ['hooks/**/*.ts', '!hooks/**/*.test.ts'],
  reporters: ['clear-text', 'html', 'json', 'progress'],
  coverageAnalysis: 'perTest',
}
