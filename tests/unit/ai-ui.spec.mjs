import { it } from 'vitest';
import './dom-loader.mjs';

it('ai-ui interactions in an isolated document', async () => {
  await import('../../scripts/check-ai-ui.mjs');
}, 60000);
