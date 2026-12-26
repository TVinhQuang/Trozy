import test from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import {createConnection} from 'node:net';
import {createApp} from '../src/backend/server.mjs';
import {HttpError} from '../src/backend/domain.mjs';

import {createGeminiClient} from '../src/ai/gemini.mjs';
function response(input,override={}){
 const data={reading:13010,readable:true,uncertain:false,unit:input.utility==='water'?'m3':'kWh',reason:'Rõ',...override};
 return createGeminiClient({env:()=>({GEMINI_API_KEY:'fixture',GEMINI_MODELS:'test'}),fetchImpl:async()=>Response.json({candidates:[{finishReason:'STOP',content:{parts:[{text:JSON.stringify(data)}]}}]})}).geminiVisionMeter(input);
}
const ready=input=>response(input);
async function poll(request,path,status='ready'){for(let i=0;i<200;i++){const result=await request(path);if(result.body.status===status)return result.body;await new Promise(resolve=>setTimeout(resolve,5));}assert.fail('automatic API did not finish');}
async function setup(t,run=ready,enabled=true){
 const calls=[],app=createApp({dbPath:':memory:',seed:true,meterAutomatic:{retryMs:5,maxAttempts:1},
  meterReader:{visionEnabled:()=>enabled,visionRun:input=>{calls.push(input);return run(input,input);}}});
 await new Promise(resolve=>app.server.listen(0,'127.0.0.1',resolve));t.after(async()=>{app.server.closeAllConnections();await app.close();});
 const base=`http://127.0.0.1:${app.server.address().port}/api`;
 function client(){let cookie='';return async(path,body,method=body===undefined?'GET':'POST',headers={})=>{
  const response=await fetch(base+path,{method,headers:{...(cookie?{Cookie:cookie}:{}),...(body===undefined?{}:{'Content-Type':'application/json'}),...headers},...(body===undefined?{}:{body:JSON.stringify(body)})});
  if(response.headers.get('set-cookie'))cookie=response.headers.get('set-cookie').split(';')[0];return {status:response.status,body:await response.json()};
 };}
 const owner=client(),tenant=client(),other=client(),anonymous=client();
 for(const [request,email] of [[owner,'chu@trozy.vn'],[tenant,'thue@trozy.vn'],[other,'khac@trozy.vn']])assert.equal((await request('/auth/login',{email,password:'Trozy@2026'})).status,200);
 const data=(await sharp('tests/fixtures/meter-synthetic.png').resize(240,90).png().toBuffer()).toString('base64');
 async function submit(request=tenant,roomId='room_101',utility='electric'){
  const uploaded=await request('/files',{name:'meter.png',type:'image/png',roomId,data});assert.equal(uploaded.status,201);
  const sent=await request(request===tenant?'/meter/submissions':'/meter/owner-evidence',{roomId,period:'2026-11',utility,photos:[{fileId:uploaded.body.id}]});
  assert.equal(sent.status,request===tenant?202:201);return {sent:sent.body,fileId:uploaded.body.id,path:`/meter/submissions/${sent.body.id}/automatic?fileId=${uploaded.body.id}`};
 }
 return {app,calls,owner,tenant,other,anonymous,submit,data};
}

test('Gemini is the only meter reader and its proposals are private to the owner',async t=>{
 const f=await setup(t);
 assert.equal((await f.owner('/bootstrap')).body.capabilities.B03,true);
 assert.equal((await f.owner('/ai/status')).body.features.B03,true);
 for(const utility of ['electric','water'])assert.equal((await f.owner('/meter/reader/status?utility='+utility)).body.engine,'gemini-vision');
 assert.equal((await f.tenant('/meter/reader/status?utility=electric')).status,403);assert.equal((await f.owner('/meter/reader/status?utility=gas')).status,400);
 const submission=await f.submit(),{sent,fileId,path}=submission;
 assert.equal((await f.anonymous(path)).status,401);assert.equal((await f.tenant(path)).status,403);assert.equal((await f.other(path)).status,404);
 const result=await poll(f.owner,path);
 assert.equal(result.proposal.reading.integerValue,13010);
 assert.equal(result.proposal.engine,'gemini-vision');
 assert.equal(result.proposal.requiresConfirmation,true);
 assert.equal(f.calls.length,1);assert.equal(f.calls[0].utility,'electric');
 assert.deepEqual(Object.keys(f.calls[0]).sort(),['bytes','height','mime','signal','utility','width']);
 assert.equal((await f.owner('/meter/profile')).status,404);
 assert.deepEqual(Object.keys(sent).sort(),['createdAt','id','period','photos','propertyId','roomId','status','tenantId','updatedAt','utility'].sort());
 for(const route of ['/bootstrap','/export','/meter/submissions']){
  const json=JSON.stringify((await f.tenant(route)).body);for(const secret of [result.proposal.id,'profileVersion','profileSource','meter-reader-jobs','meter-auto-proposal','13010.4'])assert.ok(!json.includes(secret));
 }
 assert.equal((await f.tenant('/meter_reader_jobs')).status,404);assert.equal((await f.owner('/meter_reader_jobs')).status,404);
 const retry=`/meter/submissions/${sent.id}/automatic/retry`;
 assert.equal((await f.tenant(retry,{fileId,version:1})).status,403);assert.equal((await f.other(retry,{fileId,version:1})).status,404);
 assert.equal((await f.owner(retry,{fileId,version:2})).status,409);assert.equal((await f.owner(retry,{fileId:'unknown',version:1})).status,403);
 assert.equal((await f.owner(retry,{fileId,version:1,host:'https://example.com'})).status,400);
});
test('owner photo upload schedules background reading without holding the upload or changing readings and invoices',async t=>{
 let release,entered=false;const f=await setup(t,async(input,{signal})=>{entered=true;await new Promise(resolve=>{release=resolve;signal.addEventListener('abort',resolve,{once:true});});return ready(input);});
 const before=JSON.stringify([f.app.store.list('readings'),f.app.store.list('invoices')]),submission=await f.submit(f.owner,'room_103','water');
 assert.equal(submission.sent.source,'owner');assert.equal(submission.sent.tenantId,null);
 for(let i=0;!entered&&i<100;i++)await new Promise(resolve=>setTimeout(resolve,5));assert.ok(entered);
 assert.equal((await f.owner(submission.path)).body.status,'processing');assert.equal(JSON.stringify([f.app.store.list('readings'),f.app.store.list('invoices')]),before);
 assert.ok(!(await f.tenant('/meter/submissions')).body.records.some(row=>row.id===submission.sent.id));release();
 const result=await poll(f.owner,submission.path);assert.equal(result.proposal.reading.unit,'m3');assert.equal(JSON.stringify([f.app.store.list('readings'),f.app.store.list('invoices')]),before);
});

for(const [label,run,status,enabled] of [
 ['uncertain',input=>response(input,{uncertain:true}),'needs_review',true],
 ['offline',async()=>{throw new Error('sensitive-provider-error')},'unavailable',true],
 ['disabled',ready,'unavailable',false]
])test('manual review remains available when API is '+label,async t=>{
 const f=await setup(t,run,enabled),{path,sent,fileId}=await f.submit();
 const result=await poll(f.owner,path,status);
 assert.equal(result.proposal,null);assert.doesNotMatch(JSON.stringify(result),/sensitive-provider-error/);
 assert.equal(f.calls.length,enabled?1:0);
 const review=await f.owner('/meter/submissions/'+sent.id+'/review',{version:1,decision:'approve',selectedFileId:fileId,imageChecked:true,value:13010,note:'Đã xem ảnh gốc'});
 assert.equal(review.status,200,JSON.stringify(review.body));assert.equal(review.body.submission.verificationSource,'manual');
});

test('approval binds the exact value to an unexpired proposal and selected image',async t=>{
 const f=await setup(t),{path,sent,fileId}=await f.submit();
 const {proposal}=await poll(f.owner,path);
 const input={version:1,decision:'approve',selectedFileId:fileId,imageChecked:true,value:13010,note:'Đã xem ảnh gốc',proposalId:proposal.id};
 const approve=overrides=>f.owner('/meter/submissions/'+sent.id+'/review',{...input,...overrides});
 assert.equal((await approve({imageChecked:false})).status,400);
 assert.equal((await approve({value:13011})).status,400);
 f.app.store.db.prepare('UPDATE meter_reader_proposals SET expires_at=0 WHERE id=?').run(proposal.id);
 assert.equal((await approve()).status,409);
 assert.equal((await f.owner(path)).body.proposal,null);
 const retry=await f.owner('/meter/submissions/'+sent.id+'/automatic/retry',{fileId,version:1});assert.equal(retry.status,202);
 const fresh=await poll(f.owner,path);input.proposalId=fresh.proposal.id;
 const approved=await approve();assert.equal(approved.status,200,JSON.stringify(approved.body));
 assert.equal(approved.body.submission.verificationSource,'gemini-vision-and-human');
 assert.equal((await approve()).status,409);
});
test('rereading an image invalidates the previous proposal even when both values match',async t=>{
 const f=await setup(t),{path,sent,fileId}=await f.submit();
 const {proposal}=await poll(f.owner,path);
 const retry=await f.owner('/meter/submissions/'+sent.id+'/automatic/retry',{fileId,version:1});
 assert.equal(retry.status,202);
 assert.notEqual((await poll(f.owner,path)).proposal.id,proposal.id);
 const stale=await f.owner('/meter/submissions/'+sent.id+'/review',{version:1,decision:'approve',value:13010,selectedFileId:fileId,imageChecked:true,proposalId:proposal.id,note:'Đã kiểm tra ảnh gốc'});
 assert.equal(stale.status,409);
});

test('photo submissions and their durable jobs roll back together when queue persistence fails',async t=>{
 for(const role of ['tenant','owner'])await t.test(role,async t=>{
  const f=await setup(t),request=role==='tenant'?f.tenant:f.owner,roomId=role==='tenant'?'room_101':'room_103',route=role==='tenant'?'/meter/submissions':'/meter/owner-evidence';
  const upload=await request('/files',{name:'meter.png',type:'image/png',roomId,data:f.data}),input={roomId,period:'2026-11',utility:'electric',photos:[{fileId:upload.body.id}]};
  const before=JSON.stringify([f.app.store.list('meterSubmissions'),f.app.store.list('notifications'),f.app.store.list('audits')]);
  const enqueue=f.app.meterAutomatic.enqueueCreated;
  f.app.meterAutomatic.enqueueCreated=row=>{enqueue(row);throw new HttpError(503,'queue persistence failed');};
  assert.equal((await request(route,input)).status,503);
  assert.equal(JSON.stringify([f.app.store.list('meterSubmissions'),f.app.store.list('notifications'),f.app.store.list('audits')]),before);
  assert.equal(f.app.store.db.prepare('SELECT count(*) AS n FROM meter_reader_jobs').get().n,0);
  f.app.meterAutomatic.enqueueCreated=enqueue;
  const sent=await request(route,input);assert.equal(sent.status,role==='tenant'?202:201);
  const job=f.app.store.db.prepare('SELECT * FROM meter_reader_jobs WHERE submission_id=?').get(sent.body.id);assert.equal(job.file_id,upload.body.id);assert.ok(['queued','processing','ready'].includes(job.status));
 });
});

test('shutdown stops accepting connections before waiting for the background worker to finish',async t=>{
 let entered=false,aborted=false,release;
 const f=await setup(t,async(input,{signal})=>{entered=true;await new Promise(resolve=>{release=resolve;signal.addEventListener('abort',()=>{aborted=true;},{once:true});});return ready(input);});
 await f.submit();for(let i=0;!entered&&i<100;i++)await new Promise(resolve=>setTimeout(resolve,5));assert.ok(entered);
 const port=f.app.server.address().port,closing=f.app.close();assert.equal(f.app.server.listening,false);assert.ok(aborted);
 const connection=await new Promise(resolve=>{const socket=createConnection({port,host:'127.0.0.1'});socket.once('error',error=>resolve(error.code));socket.once('connect',()=>{socket.destroy();resolve('connected');});});
 assert.notEqual(connection,'connected');release();await closing;assert.equal(f.app.close(),closing);
});
