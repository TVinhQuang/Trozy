// Reuse the Node assertions in the unit coverage run. No HTTP server or external provider.
import { vi } from 'vitest';
vi.mock('node:test', () => import('./node-test-adapter.mjs'));
import '../gemini-rotation.test.mjs';
import '../cloudflare.test.mjs';
