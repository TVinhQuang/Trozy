import { it } from 'vitest';
import './dom-loader.mjs';

it('rooms-ui interactions in an isolated document', async () => {
  await import('../../scripts/check-rooms-ui.mjs');
}, 60000);
