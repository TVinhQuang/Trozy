// Run API use cases against the real Node handler with an isolated in-memory store.
// Browser-only scenarios stay in tests/system. No listener, SMTP or model access.
import { vi, test } from 'vitest';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createApp } from '../../src/backend/server.mjs';
import { dispatchNode } from '../fixtures/route-test-app.mjs';

const origin = 'http://127.0.0.1';
vi.mock('../system/harness.mjs', () => ({
  scenario(uc, name, run) {
    if ([43, 44, 62].includes(uc)) return; // browser and downloads
    test('UC' + uc + ' ' + name, async () => {
      for (const key of ['SMTP_HOST','SMTP_USER','SMTP_PASS','SMTP_FROM','GEMINI_API_KEY','GEMINI_API_KEYS']) vi.stubEnv(key,'');
      for (const key of ['AI_ENABLED','AI_AUTO_START','METER_READER_ENABLED','METER_AUTOMATIC_ENABLED','METER_VISION_FALLBACK']) vi.stubEnv('TROZY_'+key,'false');
      vi.stubEnv('TROZY_PUBLIC_URL', origin);
      vi.stubGlobal('fetch', () => { throw Error('Unexpected external request'); });
      const app = createApp({ dbPath: ':memory:', seed: true, secureCookies: false, ...run.options });
      const send = (path, options) => dispatchNode(app, new Request(origin + '/api/' + path, options));
      try {
        const sessions = {};
        const login=async role=>{
          if(!role)return '';
          if(!sessions[role]){
            const response=await send('auth/login',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},
              body:JSON.stringify({email:role+'@trozy.vn',password:'Trozy@2026'})});
            assert.equal(response.status,200);
            sessions[role]=response.headers.get('set-cookie').split(';')[0];
          }
          return sessions[role];
        };
        async function call(path,body,role='chu',status=200,method=body===undefined?'GET':'POST'){
          const res=await send(path,{method,headers:{Origin:origin,Cookie:await login(role),'Content-Type':'application/json'},
            body:body===undefined?undefined:JSON.stringify(body)});
          const obj=res.headers.get('content-type')?.includes('json')?await res.json():Buffer.from(await res.arrayBuffer());
          assert.ok([status].flat().includes(res.status),path+' expected '+status+' received '+res.status+' '+(obj.error||''));
          if(res.status>=400)assert.ok(obj.error,'Expected a business error response');
          return obj;
        }
        await run({ call, login, origin, store: app.store });
      } finally {
        await app.close();
      }
    });
  },
  photo: readFileSync(new URL('../fixtures/meter-synthetic.png', import.meta.url)).toString('base64'),
  run: async () => {},
}));
await import('../system/use-cases.mjs');
