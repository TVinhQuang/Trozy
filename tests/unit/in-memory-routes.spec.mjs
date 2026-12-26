// Exercise the same handler assertions with Request/Response in process.
// The Node runner still verifies the real transport separately.
import { vi } from 'vitest';
import { dispatchNode } from '../fixtures/route-test-app.mjs';

vi.mock('node:test', () => import('./node-test-adapter.mjs'));
vi.mock('../../src/backend/server.mjs', async importOriginal => {
  const original = await importOriginal();
  return { ...original, createApp(options) {
    const app = original.createApp(options);
    const origin = 'http://127.0.0.1:8181';
    vi.spyOn(app.server, 'listen').mockImplementation((_port, _host, listening) => {
      vi.spyOn(app.server, 'address').mockReturnValue({ port: 8181 });
      vi.stubGlobal('fetch', (url, options) => {
        const request = new Request(url, options);
        if (new URL(request.url).origin !== origin) throw Error('Unexpected external request');
        return dispatchNode(app, request);
      });
      // Let initial reminders finish just as they do before the first HTTP request.
      setImmediate(listening);
      return app.server;
    });
    return app;
  }};
});
import '../security.test.mjs';
import '../backend.test.mjs';
import '../ai-api.test.mjs';
import '../meter-reader-api.test.mjs';
import '../meter-manual-review.test.mjs';
