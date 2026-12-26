import { defineConfig } from 'vitest/config';

const reports = 'pa/PA5/Unit';

export default defineConfig({
  envDir: false,
  cacheDir: '.cache/pa5-unit/vite',
  test: {
    // Module and component tests include isolated request handlers. Network suites run separately.
    include: ['tests/unit/*.spec.mjs'],
    exclude: process.env.TROZY_UNIT_NO_ROUTES === '1' ? ['tests/unit/*-routes.spec.mjs'] : [],
    testTimeout: 20000,
    maxWorkers: 4,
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
      thresholds: { statements: 80, branches: 80 },
    },
  },
});
