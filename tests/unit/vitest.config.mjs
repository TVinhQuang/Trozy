import { defineConfig } from 'vitest/config';
import { fileURLToPath } from 'node:url';

const reports = 'pa/PA5/Unit';

export default defineConfig({
  envDir: false,
  cacheDir: '.cache/pa5-unit/vite',
  // The two existing pure node:test files use only its default test(name, fn) API.
  resolve: { alias: { 'node:test': fileURLToPath(new URL('./node-test-adapter.mjs', import.meta.url)) } },
  test: {
    include: ['tests/unit/*.spec.mjs', 'tests/anomalies.test.mjs', 'tests/meter-image-quality.test.mjs'],
    environment: 'node',
    restoreMocks: true,
    unstubGlobals: true,
    reporters: ['default', 'junit'],
    outputFile: { junit: reports + '/results.xml' },
    coverage: {
      enabled: true,
      provider: 'v8',
      include: ['src/**/*.{mjs,js,ts,tsx}'],
      exclude: ['**/*.d.ts', '**/*.d.mts'],
      clean: false,
      reportOnFailure: true,
      reportsDirectory: reports + '/coverage',
      reporter: ['json-summary', 'lcovonly', 'text-summary'],
      thresholds: { statements: 80 },
    },
  },
});
