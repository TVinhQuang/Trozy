// Reuse the Node assertions in the unit coverage run. No HTTP server or external provider.
import { vi } from 'vitest';
vi.mock('node:test', () => import('./node-test-adapter.mjs'));
import '../meter-auto-jobs.test.mjs';
import '../meter-capture-api.test.mjs';
import '../meter-image-quality.test.mjs';
import '../meter-submissions.test.mjs';
import '../meter-photo-only.test.mjs';
