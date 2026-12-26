import config from './vitest.config.mjs';
config.test.include=['tests/unit/*.spec.mjs'];
config.test.outputFile.junit='tmp/pa-audit15/only.xml';
config.test.coverage.reportsDirectory='tmp/pa-audit15/only';
export default config;
