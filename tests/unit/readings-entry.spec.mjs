import { it } from 'vitest';
import './dom-loader.mjs';

it('readings-entry interactions in an isolated document', async () => {
  await import('../../scripts/check-readings-entry.mjs');
}, 60000);
