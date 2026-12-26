// Fixed room count and account mix, varying the length of the meter history.
import '../qa-doclap-20261213/runtime.mjs';
import {once} from 'node:events';
import {Worker} from 'node:worker_threads';
import {randomBytes} from 'node:crypto';
import {hashToken} from '../../../src/backend/db.mjs';
import assert from 'node:assert/strict';
const {createApp}=await import('../../../src/backend/server.mjs');
const app=createApp({seed:true,dbPath:':memory:',secureCookies:false});
const store=app.store,owner='owner_demo';
const total=400,parallel=10;
const session=id=>{
  const token=randomBytes(32).toString('hex');
  store.db.prepare('INSERT INTO sessions(token_hash,user_id,expires_at) VALUES(?,?,?)').run(hashToken(token),id,Date.now()+600000);
  return 'trozy_session='+token;
};
try{
 app.server.listen(0,'127.0.0.1');await once(app.server,'listening');
 const url='http://127.0.0.1:'+app.server.address().port+'/api/bootstrap';
 const ids=[owner,'user_tenant'],room=store.get('rooms','room_101'),tenant=store.get('tenants','tenant_01'),contract=store.get('contracts','contract_01');
 const extra=total-store.list('rooms',owner).length;
 const add=store.db.prepare(`INSERT INTO users(id,name,email,password_hash,role,tenant_id,landlord_id,verified,created_at)
    SELECT ?,?,?,password_hash,role,?,landlord_id,verified,created_at FROM users WHERE id='user_tenant'`);
 const sample=store.list('readings',owner)[0];
 store.transaction(()=>{
  for(let i=1;i<=extra;i++){
   const roomId='hist-'+i,tenantId='person-'+i,userId='account-'+i,email=userId+'@example.test';
   store.put('rooms',{...room,id:roomId,code:'H-'+i});
   add.run(userId,tenantId,email,tenantId);ids.push(userId);
   store.put('tenants',{...tenant,id:tenantId,userId,name:tenantId,roomId,email});
   store.put('contracts',{...contract,id:'contract-hist-'+i,roomId,tenantId});
  }
 });
 const batch=ids.slice(0,parallel).map((id,i)=>({url,id,session:session(id),rooms:i?1:total}));
 let count=0,decoded=0;
 const list=store.list.bind(store);
 store.list=(key,...args)=>{const rows=list(key,...args);if(key==='readings'){count++;decoded+=rows.length;}return rows;};
 const wave=async n=>{
   const w=new Worker(new URL('../qa-doclap-20261213/probe.mjs',import.meta.url),{workerData:batch.slice(0,n)});
   try{return (await once(w,'message'))[0];}finally{await w.terminate();}
 };
 let old=0;
 for(const months of [4,12,24]){
  store.transaction(()=>{
   for(let i=1;i<=extra;i++)for(let m=old;m<months;m++){
    const period=new Date(Date.UTC(2026,9-m,1)).toISOString().slice(0,7);
    store.put('readings',{...sample,id:'hist-'+i+'-'+period,roomId:'hist-'+i,period,confirmed:true,
      electricOld:5000-100*m,electricNew:5100-100*m,waterOld:500-5*m,waterNew:505-5*m});
   }
  });
  old=months;
  const tenantData=await fetch(url,{headers:{Cookie:batch[2].session,'X-Trozy-Invoices':'summary'}}).then(r=>r.json());
  assert.equal(tenantData.user.id,ids[2]);
  assert.deepEqual(tenantData.data.readings.map(r=>r.period).sort(),['2026-07','2026-08','2026-09','2026-10']);
  const alerts=()=>list('notifications',owner).filter(n=>n.source==='utility-ai').map(n=>n.id).sort();
  const initial=alerts();
  const single=[];
  for(let i=0;i<3;i++){
   const t=performance.now();
   const res=await fetch(url,{headers:{Cookie:batch[2].session,'X-Trozy-Invoices':'summary'}});
   assert.equal(res.status,200);
   const obj=await res.json();assert.equal(obj.data.readings.length,4);
   single.push(Math.round(performance.now()-t));
  }
  count=decoded=0;
  const times=[];
  for(let i=0;i<4;i++)times.push(...await wave(parallel));
  times.sort((a,b)=>a-b);single.sort((a,b)=>a-b);
  assert.deepEqual(initial,alerts());
  console.log(JSON.stringify({total,extra,months,readings:list('readings',owner).length,parallel,rounds:4,single,tenantVisible:4,stableAlerts:initial.length,readingsCalls:count/times.length,rowsRead:decoded/times.length,median:(times[19]+times[20])/2,p95:times[37],max:times[39],times}));
 }
}finally{await app.close();}
