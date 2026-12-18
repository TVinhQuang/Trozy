// Local, synthetic HTTP tests. No configurable remote target, real users or logins.
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { performance } from 'node:perf_hooks';
import { hashToken } from '../src/backend/db.mjs';

Object.assign(process.env, {
  SMTP_HOST:'', SMTP_USER:'', SMTP_PASS:'', GEMINI_API_KEY:'', GEMINI_API_KEYS:'',
  TROZY_AI_ENABLED:'false', TROZY_METER_READER_ENABLED:'false', TROZY_METER_AUTOMATIC_ENABLED:'false',
});
const { createApp } = await import('../src/backend/server.mjs');
const app = createApp({dbPath:':memory:', seed:true, secureCookies:false});
const s=app.store;
const results=[];
function populate(first,last) {
  const room=s.get('rooms','room_101'), tenant=s.get('tenants','tenant_01');
  const contract=s.get('contracts','contract_01'), invoice=s.get('invoices','HD-10-101');
  assert.ok(room && tenant && contract && invoice);
  const account=s.db.prepare(`INSERT INTO users(id,name,email,password_hash,role,tenant_id,landlord_id,verified,created_at)
    SELECT ?,?,?,password_hash,role,?,landlord_id,verified,created_at FROM users WHERE id='user_tenant'`);
  s.transaction(()=>{
    for(let n=first;n<=last;n++){
      const roomId='sim-room-'+n, tenantId='sim-tenant-'+n, userId='sim-user-'+n, contractId='sim-contract-'+n;
      const email='load-'+n+'@example.test', name='Fixture '+n;
      account.run(userId,name,email,tenantId);
      s.put('rooms',{...room,id:roomId,code:'QA-'+n});
      s.put('tenants',{...tenant,id:tenantId,roomId,userId,email,name});
      s.put('contracts',{...contract,id:contractId,roomId,tenantId,code:'QA-C-'+n});
      for(const month of [9,10,11]){
        const period='2026-'+String(month).padStart(2,'0');
        s.put('invoices',{...invoice,id:'QA-'+n+'-'+month,roomId,tenantId,contractId,period,dueDate:period+'-05',paid:invoice.total});
      }
    }
  });
}
function session(id) {
  const token=randomBytes(32).toString('hex');
  s.db.prepare('INSERT INTO sessions(token_hash,user_id,expires_at) VALUES(?,?,?)').run(hashToken(token),id,Date.now()+3600000);
  return 'trozy_session='+token;
}
try {
  await new Promise(r=>app.server.listen(0,'127.0.0.1',r));
  const url='http://127.0.0.1:'+app.server.address().port+'/api/bootstrap';
  const cookies=[session('owner_demo')];
  const baseRooms=s.list('rooms','owner_demo').length;
  async function wave(size,rounds,offset=0){
    const times=[], failures=[];
    const rooms=s.list('rooms','owner_demo').length;
    const started=performance.now();
    for(let round=0;round<rounds;round++)await Promise.all(Array.from({length:size},async(_,index)=>{
      const n=index+offset,start=performance.now();
      try{
        const res=await fetch(url,{headers:{Cookie:cookies[n],'X-Trozy-Invoices':'summary'},signal:AbortSignal.timeout(60000)});
        assert.equal(res.status,200);
        const {user,data}=await res.json();
        assert.equal(user.id,n?'sim-user-'+n:'owner_demo');
        assert.equal(data.rooms.length,n?1:rooms);
        if(n){
          assert.equal(data.rooms[0].id,'sim-room-'+n);
          assert.equal(data.tenants.length,1);
          assert.equal(data.invoices.length,3);
          assert.ok(data.invoices.every(i=>i.tenantId==='sim-tenant-'+n));
          assert.equal(data.contracts.length,1);
          assert.equal(data.contracts[0].id,'sim-contract-'+n);
        }
        times.push(Math.round(performance.now()-start));
      }catch(error){failures.push(error.message);}
    }));
    times.sort((a,b)=>a-b);
    const quantile=q=>times[Math.ceil(times.length*q)-1];
    const result={rooms,concurrent:size,rounds,role:offset?'tenant':size===1?'owner':'mixed',
      passed:times.length,failed:failures.length,p50ms:quantile(.5),p95ms:quantile(.95),maxMs:times.at(-1),elapsedMs:Math.round(performance.now()-started)};
    results.push(result);console.error(JSON.stringify(result));
    assert.equal(failures.length,0,failures[0]);
  }
  populate(1,99);
  for(let n=1;n<=99;n++)cookies.push(session('sim-user-'+n));
  await wave(1,1,1);
  if(!process.argv.includes('--sample')){
    for(const size of [10,25,50,100])await wave(size,3);
    populate(100,2000-baseRooms);
    await wave(1,3);
    await wave(1,3,1);
    await wave(10,2);
    await wave(100,1);
  }
  console.log(JSON.stringify(results,null,2));
}finally {app.close();}
