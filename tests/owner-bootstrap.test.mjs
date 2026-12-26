import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {createApp} from '../src/backend/server.mjs';
import {ownerSummaryCache} from '../src/backend/owner-bootstrap.mjs';

async function setup(t){
  const dir=mkdtempSync(join(tmpdir(),'trozy-owner-'));
  const path=join(dir,'db.sqlite');
  const app=createApp({dbPath:path,seed:true,secureCookies:false});
  t.after(async()=>{app.server.closeAllConnections();await app.close();rmSync(dir,{recursive:true,force:true});});
  await new Promise(resolve=>app.server.listen(0,'127.0.0.1',resolve));
  const origin='http://127.0.0.1:'+app.server.address().port;
  const post=(route,body,cookie)=>fetch(origin+'/api/'+route,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json',...(cookie?{cookie}:{})},body:JSON.stringify(body)});
  async function login(name){
    const r=await post('auth/login',{email:name+'@trozy.vn',password:'Trozy@2026'});
    assert.equal(r.status,200);
    return r.headers.get('set-cookie').split(';')[0];
  }
  async function fetchData(cookie,summary=true,route='bootstrap'){
    const r=await fetch(origin+'/api/'+route,{headers:{cookie,...(summary?{'X-Trozy-Invoices':'summary'}:{})}});
    assert.equal(r.status,200);assert.equal(r.headers.get('cache-control'),'no-store');
    return r.json();
  }
  const reads={invoices:0,readings:0};
  const list=app.store.list;
  app.store.list=(name,...args)=>{if(Object.hasOwn(reads,name))reads[name]++;return list(name,...args);};
  return {path,login,post,fetchData,reads,store:app.store,origin};
}

test('owner summary · gzip and plain representations stay private, equivalent and fresh',async t=>{
  const {origin,login,post}=await setup(t);
  const cookie=await login('chu');
  async function get(accept,encoded){
    const r=await fetch(origin+'/api/bootstrap',{headers:{cookie,'X-Trozy-Invoices':'summary','Accept-Encoding':accept}});
    assert.equal(r.headers.get('content-encoding'),encoded?'gzip':null);
    assert.match(r.headers.get('vary')||'',/Accept-Encoding/i);
    assert.equal(r.headers.get('cache-control'),'no-store');
    return r.json();
  }
  const a=await get('gzip',true);
  assert.deepEqual(await get('gzip;q=0, identity',false),a);
  assert.deepEqual(await get('identity',false),a);
  const invoiceId='HD-10-101',balance=x=>x.data.invoices.find(b=>b.id===invoiceId).paid;
  assert.equal((await post('actions/payment-record',{invoiceId,amount:50000,method:'cash',requestId:'test-refresh-gzip'},cookie)).status,200);
  assert.equal(balance(await get('br, gzip;q=0.7',true)),balance(a)+50000);
});
test('owner summary · load each large ledger once, reuse identical reads and keep roles and details separate',async t=>{
  const {login,fetchData,reads}=await setup(t);
  const owner=await login('chu'),other=await login('khac'),tenant=await login('thue');
  // The startup reminder pass can run during login. Measure only the authenticated requests.
  reads.invoices=reads.readings=0;
  const first=await fetchData(owner);
  assert.ok(first.data.invoices.every(i=>i.summary&&!i.items));
  assert.deepEqual(reads,{invoices:1,readings:1});
  assert.deepEqual(await fetchData(owner),first);
  assert.deepEqual(reads,{invoices:1,readings:1});
  const full=await fetchData(owner,false);
  assert.ok(full.data.invoices.every(i=>i.items?.length));
  const next=await fetchData(other);
  assert.equal(next.user.id,'owner_other');
  assert.ok(next.data.invoices.every(i=>!first.data.invoices.some(f=>f.id===i.id)));
  const own=await fetchData(tenant);
  assert.equal(own.data.invoices.length,4);
  assert.ok(own.data.invoices.every(i=>i.tenantId==='tenant_01'&&i.items?.length));
});
test('owner summary · latest payment, edits through a second connection and revoked sessions are visible immediately',async t=>{
  const {path,login,post,fetchData,store,origin}=await setup(t);
  const owner=await login('chu'),invoiceId='HD-10-101';
  const before=await fetchData(owner);
  const bill=x=>x.data.invoices.find(i=>i.id===invoiceId);
  const receipt=await post('actions/payment-record',{invoiceId,amount:50000,method:'cash',requestId:'owner-refresh-01'},owner);
  assert.equal(receipt.status,200);
  const after=await fetchData(owner);
  assert.equal(bill(after).paid,bill(before).paid+50000);
  assert.notEqual(after.revision,before.revision);
  assert.equal((await fetchData(owner,true,'meter/updates')).revision,after.revision);
  const db=new DatabaseSync(path);
  try{db.prepare("UPDATE records SET data=json_set(data,'$.code','new-code') WHERE collection='rooms' AND id='room_101'").run();}finally{db.close();}
  assert.equal((await fetchData(owner)).data.rooms.find(r=>r.id==='room_101').code,'new-code');
  store.db.prepare("DELETE FROM sessions").run();
  const denied=await fetch(origin+'/api/bootstrap',{headers:{cookie:owner,'X-Trozy-Invoices':'summary'}});
  assert.equal(denied.status,401);
});

test('owner summary · expires at local midnight and never reuses oversized responses',t=>{
  t.mock.timers.enable({apis:['Date'],now:Date.parse('2026-12-31T16:59:59Z')});
  const db=new DatabaseSync(':memory:'),cache=ownerSummaryCache(db);
  t.after(()=>{cache.clear();db.close();});
  const user={role:'landlord',id:'a'};
  cache.remember(user,cache.stamp(),Buffer.from('{}'),'first');
  assert.equal(cache.lookup(user).revision,'first');
  assert.equal(cache.lookup({...user,id:'b'}),undefined);
  assert.equal(cache.lookup({...user,role:'tenant'}),undefined);
  t.mock.timers.tick(1000);
  assert.equal(cache.lookup(user),undefined);
  cache.remember(user,cache.stamp(),Buffer.alloc(8*1024*1024+1),'large');
  assert.equal(cache.lookup(user),undefined);
});
