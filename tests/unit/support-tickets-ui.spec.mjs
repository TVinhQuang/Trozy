import { it } from 'vitest';
import './dom-loader.mjs';

it('support-tickets-ui interactions in an isolated document', async () => {
  await import('../../scripts/check-support-tickets-ui.mjs');
}, 60000);
