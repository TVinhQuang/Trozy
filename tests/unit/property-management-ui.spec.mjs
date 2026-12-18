import { it } from 'vitest';
import './dom-loader.mjs';

it('property-management-ui interactions in an isolated document', async () => {
  await import('../../scripts/check-property-management-ui.mjs');
}, 60000);
