// Reuse the Node assertions in the unit coverage run. No HTTP server or external provider.
import { vi } from 'vitest';
vi.mock('node:test', () => import('./node-test-adapter.mjs'));
import '../anomalies.test.mjs';
import '../billing-integrity.test.mjs';
import '../history-scope.test.mjs';
import '../invoice-explanation.test.mjs';
import '../invoice-history.test.mjs';
import '../property-management.test.mjs';
import '../reading-consumption.test.mjs';
import '../privacy-requests.test.mjs';
