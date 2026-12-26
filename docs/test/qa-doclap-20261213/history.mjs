// Keep rooms and sessions fixed. Add only confirmed numeric history, no files or OCR.
import './runtime.mjs';
import {once} from 'node:events';
import {Worker} from 'node:worker_threads';
import {read} from './probe.mjs';
import {randomBytes} from 'node:crypto';
import {hashToken} from '../../../src/backend/db.mjs';
const {createApp}=await import('../../../src/backend/server.mjs');
const app=createApp({seed:true,dbPath:':memory:',secureCookies:false});
const store=app.store,owner='owner_demo';
const list=store.list.bind(store);
let counts={};
store.list=(key,...args)=>{
  const rows=list(key,...args);
  if(['readings','notifications','contracts'].includes(key)){
    counts[key]??={calls:0,rows:0};
    counts[key].calls++;counts[key].rows+=rows.length;
  }
  return rows;
};
function session(id){
  const key=randomBytes(32).toString('hex');
  store.db.prepare('INSERT INTO sessions(token_hash,user_id,expires_at) VALUES(?,?,?)').run(hashToken(key),id,Date.now()+600000);
  return 'trozy_session='+key;
}
try{
  app.server.listen(0,'127.0.0.1');await once(app.server,'listening');
  const url='http://127.0.0.1:'+app.server.address().port+'/api/bootstrap';
  const room=store.get('rooms','room_101'),tenant=store.get('tenants','tenant_01'),contract=store.get('contracts','contract_01');
  const accounts=store.db.prepare(`INSERT INTO users(id,name,email,password_hash,role,tenant_id,landlord_id,verified,created_at)
    SELECT ?,?,?,password_hash,role,?,landlord_id,verified,created_at FROM users WHERE id='user_tenant'`);
  const ids=[owner,'user_tenant'];
  const total=400,extra=total-list('rooms',owner).length;
  store.transaction(()=>{
    for(let i=1;i<=extra;i++){
      const roomId='hist-'+i,tenantId='person-'+i,userId='account-'+i,email=userId+'@example.test';
      store.put('rooms',{...room,id:roomId,code:'H-'+i});
      accounts.run(userId,tenantId,email,tenantId);ids.push(userId);
      store.put('tenants',{...tenant,id:tenantId,userId,name:tenantId,roomId,email});
      store.put('contracts',{...contract,id:'contract-hist-'+i,roomId,tenantId});
    }
  });
  const stress=process.argv.includes('--stress');
  const sessions=ids.slice(0,stress?50:10).map(session);
  const rooms=list('rooms',owner);
  const initial=new Set(list('readings',owner).map(r=>r.roomId));
  const toFill=rooms.filter(r=>!initial.has(r.id));
  const template=list('readings',owner)[0];
  let filled=0;
  const request=i=>({url,session:sessions[i],id:ids[i],rooms:i?1:total});
  async function measure(indices){
    const batch=indices.map(request);
    if(indices.length===1||!process.argv.includes('--independent'))return Promise.all(batch.map(read));
    const client=new Worker(new URL('./probe.mjs',import.meta.url),{workerData:batch});
    try{return (await once(client,'message'))[0];}
    finally{await client.terminate();}
  }
  async function wave(indices,reps){
    const times=[];
    counts={};
    for(let round=0;round<reps;round++)times.push(...await measure(indices));
    times.sort((a,b)=>a-b);
    console.log(JSON.stringify({rooms:total,withHistory:filled+initial.size,readings:list('readings',owner).length,
      user:indices.length>1?'mixed':indices[0]?'tenant':'owner',concurrent:indices.length,rounds:reps,
      timesMs:times,medianMs:(times[Math.floor((times.length-1)/2)]+times[Math.floor(times.length/2)])/2,
      readingsListCalls:counts.readings.calls/times.length,
      readingRowsDecodedPerRequest:counts.readings.rows/times.length}));
  }
  await read(request(1));
  for(const n of stress?[total]:[initial.size,50,100,200,total]){
    store.transaction(()=>{
      while(filled+initial.size<n){
        const current=toFill[filled++];
        for(let m=0;m<4;m++)store.put('readings',{...template,id:'hist-r-'+current.id+'-'+m,roomId:current.id,
          period:'2026-'+String(7+m).padStart(2,'0'),confirmed:true,
          electricOld:1000+100*m,electricNew:1100+100*m+(stress&&m===3?700:0),waterOld:200+5*m,waterNew:205+5*m});
      }
    });
    await wave([1],3);
    await wave([0],1);
    if(stress){
      const notices=()=>list('notifications',owner).filter(r=>r.source==='utility-ai').map(r=>r.id).sort();
      const first=notices();
      for(let round=0;round<3;round++)await wave(sessions.map((_,i)=>i),1);
      console.log(JSON.stringify({initialAlerts:first.length,finalAlerts:notices().length,stable:JSON.stringify(first)===JSON.stringify(notices())}));
      if(first.length<extra||JSON.stringify(first)!==JSON.stringify(notices()))process.exitCode=1;
    }else if(n<=100||process.argv.includes('--extended'))await wave(sessions.map((_,i)=>i),1);
  }
}finally{await app.close();}
