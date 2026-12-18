import { it } from 'vitest';
import './dom-loader.mjs';

it('shell-ui interactions in an isolated document', async () => {
  await import('../../scripts/check-shell-ui.mjs');
}, 60000);
