import test from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import {openStore,id,now} from '../src/backend/db.mjs';
import {seedDemo} from '../src/backend/seed.mjs';
import {createMeterSubmissionService} from '../src/backend/meter-submissions.mjs';
import {createMeterReaderService} from '../src/backend/meter-reader-service.mjs';
import {createMeterAutomaticService} from '../src/backend/meter-automatic.mjs';
import {ready} from './fixtures/meter-readout.mjs';
async function until(check){for(let i=0;i<400;i++){const result=check();if(result)return result;await new Promise(resolve=>setTimeout(resolve,5));}assert.fail('automatic job did not reach expected state');}
async function setup(t,run=async input=>ready(input),options={}){
 const store=openStore(':memory:');seedDemo(store);
 const user=key=>store.db.prepare('SELECT * FROM users WHERE id=?').get(key),owner=user('owner_demo'),tenant=user('user_tenant');
 const service=createMeterSubmissionService(store),reader=createMeterReaderService(store,{visionEnabled:()=>true,visionRun:run});let auto=createMeterAutomaticService(store,reader,{retryMs:5,...options});
 t.after(async()=>{await auto.close();store.close();});
 const bytes=await sharp('tests/fixtures/meter-synthetic.png').resize(240,90).png().toBuffer();
 function submit(utility='electric',sourceBytes=bytes){
  const fileId=id('file');store.db.prepare('INSERT INTO files(id,owner_id,uploader_id,property_id,tenant_id,room_id,name,type,bytes,created_at) VALUES(?,?,?,?,?,?,?,?,?,?)').run(fileId,owner.id,tenant.id,'property_01','tenant_01','room_101','meter.png','image/png',sourceBytes,now());
  const receipt=service.submitPhotos(tenant,{roomId:'room_101',period:'2026-11',utility,photos:[{fileId}]});return {receipt,fileId};
 }
 return {store,owner,tenant,service,reader,bytes,get auto(){return auto;},submit,async restart(){await auto.close();auto=createMeterAutomaticService(store,reader,{retryMs:5,...options});return auto;}};
}

test('restart never uploads a historical job created before the API switch',async t=>{
 let calls=0;const f=await setup(t,input=>{calls++;return ready(input);});
 const {receipt,fileId}=f.submit();f.auto.enqueue(receipt.id);await f.auto.close();
 f.store.db.prepare("UPDATE meter_reader_jobs SET engine='legacy',status='queued'").run();
 await f.restart();await new Promise(resolve=>setTimeout(resolve,25));
 assert.equal(calls,0);assert.equal(f.auto.get(f.owner,receipt.id,fileId).proposal,null);
 f.auto.retry(f.owner,receipt.id,{fileId,version:1});
 await until(()=>f.auto.get(f.owner,receipt.id,fileId).status==='ready');
 assert.equal(calls,1);
});
test('job retries are bounded and manual retry can recover after API recovery',async t=>{
 let available=false,calls=0;const f=await setup(t,async input=>{calls++;if(!available)throw Object.assign(new Error('offline'),{status:503});return ready(input);});
 const {receipt,fileId}=f.submit();f.auto.enqueue(receipt.id);
 await until(()=>f.auto.get(f.owner,receipt.id,fileId).status==='unavailable');assert.equal(calls,3);
 await new Promise(resolve=>setTimeout(resolve,25));assert.equal(calls,3);
 available=true;assert.equal(f.auto.retry(f.owner,receipt.id,{fileId,version:1}).status,'queued');
 await until(()=>f.auto.get(f.owner,receipt.id,fileId).status==='ready');assert.equal(calls,4);
});

test('processing is serialized; shutdown cancels and restart recovers only durable jobs',async t=>{
 let calls=0,inFlight=0,maxFlight=0,block=true;
 const f=await setup(t,async input=>{calls++;inFlight++;maxFlight=Math.max(maxFlight,inFlight);try{if(block)await new Promise(resolve=>input.signal.addEventListener('abort',resolve,{once:true}));return ready(input);}finally{inFlight--;}});
 const one=f.submit(),two=f.submit('water');f.auto.enqueue(one.receipt.id);f.auto.enqueue(two.receipt.id);
 await until(()=>calls===1);const reloading=f.restart();block=false;await reloading;
 await until(()=>f.auto.get(f.owner,one.receipt.id,one.fileId).status==='ready'&&f.auto.get(f.owner,two.receipt.id,two.fileId).status==='ready');
 assert.equal(maxFlight,1);assert.equal(calls,3);assert.equal(f.store.db.prepare('SELECT count(*) AS n FROM meter_reader_proposals').get().n,2);
});

test('expired process leases recover after restart, while a live lease cannot be stolen',async t=>{
 let calls=0;const f=await setup(t,async input=>{calls++;return ready(input);});
 const {receipt,fileId}=f.submit();f.auto.enqueue(receipt.id);await f.auto.close();
 f.store.db.prepare("UPDATE meter_reader_jobs SET status='processing',lease_token='old-process',lease_until=?,attempts=1").run(Date.now()+10000);
 await f.restart();await new Promise(resolve=>setTimeout(resolve,15));assert.equal(calls,0);
 await f.auto.close();f.store.db.prepare('UPDATE meter_reader_jobs SET lease_until=0').run();await f.restart();
 await until(()=>f.auto.get(f.owner,receipt.id,fileId).status==='ready');assert.equal(calls,1);
});

test('owner polling hides ready proposals after billing, tenancy or baseline changes',async t=>{
 for(const change of ['billing','tenancy','baseline'])await t.test(change,async t=>{
  const f=await setup(t);const {receipt,fileId}=f.submit();f.auto.enqueue(receipt.id);
  await until(()=>f.auto.get(f.owner,receipt.id,fileId).status==='ready');
  if(change==='billing')f.store.put('invoices',{id:id('invoice'),ownerId:f.owner.id,propertyId:'property_01',roomId:'room_101',period:'2026-11',status:'issued'});
  if(change==='tenancy'){const tenant=f.store.get('tenants','tenant_01');f.store.put('tenants',{...tenant,status:'left'});}
  if(change==='baseline'){const previous=f.store.list('readings',f.owner.id).filter(row=>row.roomId==='room_101'&&row.confirmed).sort((a,b)=>b.period.localeCompare(a.period))[0];f.store.put('readings',{...previous,electricNew:previous.electricNew+1});}
  const stale=f.auto.get(f.owner,receipt.id,fileId);assert.equal(stale.status,'needs_review');assert.equal(stale.proposal,null);
 });
});

test('source and submission changes during inference cannot persist a late automatic proposal',async t=>{
 for(const change of ['source','version'])await t.test(change,async t=>{
  let release;const f=await setup(t,async input=>{await new Promise(resolve=>{release=resolve;});return ready(input);});
  const {receipt,fileId}=f.submit();f.auto.enqueue(receipt.id);await until(()=>release);
  if(change==='source')f.store.db.prepare('UPDATE files SET bytes=? WHERE id=?').run(Buffer.from('changed'),fileId);
  else{const row=f.store.get('meterSubmissions',receipt.id);f.store.put('meterSubmissions',{...row,version:2});}
  release();await until(()=>f.store.db.prepare('SELECT status FROM meter_reader_jobs WHERE submission_id=?').get(receipt.id).status==='needs_review');
  assert.equal(f.store.db.prepare('SELECT count(*) AS n FROM meter_reader_proposals').get().n,0);assert.equal(f.auto.get(f.owner,receipt.id,fileId).proposal,null);
 });
});
