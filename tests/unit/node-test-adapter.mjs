import { test, vi, afterAll } from 'vitest';
export { afterAll as after };

// Keep the same assertions when the shared SQLite/D1 suites run under V8 coverage.
// Only the subset of node:test used by the selected suites is supported here.
export default function sharedTest(name, run) {
  if (typeof run !== 'function') throw new Error('Expected test(name, function)');
  test(name, async ({ onTestFinished }) => {
    const context = {
      async test(label,body){
        const cleanup=[];
        try{ await body({...context,after:fn=>cleanup.push(fn)}); }
        catch(error){error.message=String(label)+': '+error.message;throw error;}
        finally{for(const fn of cleanup.reverse())await fn();}
      },
      after: cleanup => onTestFinished(() => cleanup()),
      mock: {
        method: (object, key, replacement) => vi.spyOn(object, key).mockImplementation(replacement),
        timers: {
          enable({ apis, now }) {
            if (apis.length !== 1 || apis[0] !== 'Date') throw new Error('Only Date mocking is supported');
            vi.useFakeTimers({ toFake: ['Date'], now });
            onTestFinished(() => { vi.useRealTimers(); });
          },
        },
      },
    };
    await run(context);
  });
}
