import config from '../../tests/unit/vitest.config.mjs';
config.test.outputFile.junit = 'tmp/pa-audit15/results.xml';
config.test.coverage.reportsDirectory = 'tmp/pa-audit15/coverage';
config.cacheDir = 'tmp/pa-audit15/cache';
export default config;
