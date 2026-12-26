// Crash only an isolated worker thread, never an already running Trozy server.
// Run from the repository root with TROZY_SYSTEM_DIR set to a private directory under tmp.
import assert from 'node:assert/strict';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { mkdtempSync } from 'node:fs';
import { once } from 'node:events';
import { resolve, sep } from 'node:path';
import { randomBytes } from 'node:crypto';
import { projectDirectory } from '../../../src/shared/project-paths.mjs';

const bill = 'HD-10-101';
const payment = {invoiceId:bill,amount:50000,method:'cash',requestId:'pa5-recovery-001'};
if (!isMainThread) {
  const {createApp} = await import('../../../src/backend/server.mjs');
  const app = createApp({dbPath:workerData.db, seed:workerData.first, secureCookies:false});
  if (workerData.first) {
    app.server.prependListener('request',(req,res)=>{
      if (req.url !== '/api/actions/payment-record') return;
      // The payment handler completed but the browser never receives the acknowledgement.
      const end = res.end;
      res.end = function(...args) {
        if (res.statusCode!==200) return end.apply(this,args);
        parentPort.postMessage({committed:app.store.get('invoices',bill).paid});
        process.exit(0);
      };
    });
  }
  app.server.listen(0,'127.0.0.1');
  await once(app.server,'listening');
  parentPort.postMessage({port:app.server.address().port});
  parentPort.once('message',async()=>{
    const integrity=app.store.db.prepare('PRAGMA integrity_check').get().integrity_check;
    const receipts=app.store.list('payments').filter(x=>x.receiptRequestId===payment.requestId);
    const income=app.store.list('transactions').filter(x=>x.type==='income' && x.sourceId===receipts[0]?.id);
    await app.close();
    parentPort.postMessage({integrity,receipts:receipts.length,income:income.length,amount:income[0]?.amount});
    parentPort.close();
  });
} else {
  const folder=projectDirectory(process.env.TROZY_SYSTEM_DIR||'');
  assert.ok(folder && folder.startsWith(resolve('tmp')+sep));
  const db=resolve(mkdtempSync(resolve(folder,'restart-')),'fixture.sqlite');
  const env={...process.env,TROZY_DATA_KEY:randomBytes(32).toString('hex'),SMTP_HOST:'',SMTP_FROM:'',SMTP_PASS:'',SMTP_USER:'',
    GEMINI_API_KEY:'',GEMINI_API_KEYS:'',TROZY_PUBLIC_URL:'http://127.0.0.1',TROZY_AI_ENABLED:'false',TROZY_AI_AUTO_START:'false',
    TROZY_METER_READER_ENABLED:'false',TROZY_METER_AUTOMATIC_ENABLED:'false',TROZY_METER_VISION_FALLBACK:'false'};
  let server,origin,cookie;
  async function open(first){
    server=new Worker(new URL(import.meta.url),{workerData:{first,db},env});
    const [{port}]=await once(server,'message');
    origin='http://127.0.0.1:'+port;
  }
  function send(path,body){
    return fetch(origin+'/api/'+path,{method:body?'POST':'GET',signal:AbortSignal.timeout(8000),
      headers:{Origin:origin,'Content-Type':'application/json',...(cookie?{Cookie:cookie}:{})},
      body:body?JSON.stringify(body):undefined});
  }
  async function read(){
    const r=await send('invoices/'+bill);
    assert.equal(r.status,200);
    return (await r.json()).paid;
  }
  try{
    await open(true);
    const auth=await send('auth/login',{email:'chu@trozy.vn',password:'Trozy@2026'});
    assert.equal(auth.status,200);
    cookie=auth.headers.get('set-cookie').split(';')[0];
    await auth.arrayBuffer();
    const before=await read();
    const commit=once(server,'message',{signal:AbortSignal.timeout(8000)}),exited=once(server,'exit');
    const start=performance.now();
    const lost=assert.rejects(send('actions/payment-record',payment),/fetch failed|terminated/);
    const reads=Promise.allSettled(Array.from({length:10},read));
    const [{committed}]=await commit;
    await lost;
    await exited;
    const wave=await reads;
    assert.equal(committed,before+payment.amount);
    for(const r of wave)if(r.status==='fulfilled')assert.ok([before,committed].includes(r.value));
    const restart=performance.now();
    await open(false);
    assert.equal(await read(),committed);
    const ready=performance.now();
    const retries=await Promise.all(Array.from({length:10},async()=>{
      const response=await send('actions/payment-record',payment);
      assert.equal(response.status,200);
      return (await response.json()).id;
    }));
    assert.ok(retries[0]);
    assert.equal(new Set(retries).size,1);
    assert.equal(await read(),committed);
    const result=once(server,'message');
    server.postMessage('close');
    const [audit]=await result;
    assert.deepEqual(audit,{integrity:'ok',receipts:1,income:1,amount:payment.amount});
    console.log(JSON.stringify({lostAcknowledgement:true,concurrentReads:wave.length,
      interrupted:wave.filter(r=>r.status==='rejected').length,retries:retries.length,afterRestartMs:Math.round(ready-restart),
      fromWriteMs:Math.round(ready-start),...audit}));
  }finally{await server?.terminate();}
}
