import { it } from 'vitest';
import './dom-loader.mjs';

it('scroll-navigation interactions in an isolated document', async () => {
  await import('../../scripts/check-scroll-navigation.mjs');
}, 60000);
