import { once } from 'node:events';
import { randomBytes } from 'node:crypto';
import { writeFileSync, existsSync, mkdtempSync, unlinkSync, rmdirSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { projectDirectory } from '../src/shared/project-paths.mjs';

// Run with scripts/run-project.mjs. Never access configured production data or external services.
const minutes=Number(process.argv[2]??120), report=projectDirectory(process.argv[3]||'tmp/history-soak.json');
if(!report||existsSync(report)||!Number.isFinite(minutes)||minutes<=0||minutes>1440||!report.startsWith(projectDirectory('tmp')+join('/'))||!report.endsWith('.json'))throw Error('Supply minutes and a new project tmp/*.json path');
const dir=mkdtempSync(join(projectDirectory('tmp'),'soak-'));
const dbPath=join(dir,'synthetic.sqlite');
Object.assign(process.env,{TROZY_DATA_KEY:randomBytes(32).toString('hex'),TROZY_PUBLIC_URL:'http://127.0.0.1',SMTP_HOST:'',SMTP_USER:'',SMTP_PASS:'',GEMINI_API_KEYS:'',GEMINI_API_KEY:'',TROZY_AI_ENABLED:'false',TROZY_AI_AUTO_START:'false',TROZY_METER_READER_ENABLED:'false',TROZY_METER_AUTOMATIC_ENABLED:'false'});
const {createApp}=await import('../src/backend/server.mjs');
const app=createApp({dbPath,seed:true,secureCookies:false}),{store}=app;
const ownerId='owner_demo',propertyId='property_01',roomCount=100,months=120;
const times={tenant:[],owner:[]},errors=[];
function summary(samples){
  const sorted=samples.slice().sort((a,b)=>a-b);
  const percentile=p=>Math.round(sorted[Math.ceil(p*sorted.length)-1]||0);
  return {requests:samples.length,p50:percentile(.5),p95:percentile(.95),max:percentile(1)};
}
try{
  store.transaction(()=>{
    for(let r=0;r<roomCount;r++){
      const roomId='test-room-'+r,tenantId='test-tenant-'+r;
      const scope={propertyId,ownerId,roomId,tenantId};
      store.put('rooms',{ownerId,propertyId,id:roomId,code:'LOAD'+r,price:2100000,status:'occupied'});
      store.put('tenants',{...scope,id:tenantId,status:'active',name:'Load '+r});
      for(let i=0;i<months;i++){
        const period=new Date(Date.UTC(2016,i,1)).toISOString().slice(0,7),ref=r+'-'+period;
        store.put('readings',{id:'test-read-'+ref,ownerId,propertyId,roomId,period,confirmed:true,electricOld:i*90,electricNew:i*90+90,waterOld:i*5,waterNew:i*5+5});
        const invoiceId='test-bill-'+ref;
        store.put('invoices',{...scope,id:invoiceId,period,dueDate:period+'-05',status:'issued',total:2300000,paid:2300000});
        store.put('payments',{...scope,id:'test-pay-'+ref,invoiceId,amount:2300000,kind:'receipt',date:period+'-03'});
      }
    }
  });
  app.server.listen(0,'127.0.0.1');await once(app.server,'listening');
  const origin='http://127.0.0.1:'+app.server.address().port;
  async function login(name){
    const response=await fetch(origin+'/api/auth/login',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify({email:name+'@trozy.vn',password:'Trozy@2026'})});
    if(!response.ok)throw Error('login '+response.status);
    await response.text();return response.headers.get('set-cookie').split(';')[0];
  }
  const users=[];
  for(let i=0;i<5;i++)users.push(await login('thue'));
  const owner=await login('chu');
  let bytes=0, failures=0,peakRss=0, rounds=0,maxGapMs=0;
  async function load(role,cookie){
    const start=performance.now();
    try{
      const response=await fetch(origin+'/api/bootstrap',{headers:{Cookie:cookie,'X-Trozy-Invoices':'summary'},signal:AbortSignal.timeout(30000)});
      if(!response.ok)throw Error('bootstrap '+response.status);
      const text=await response.text(),{user,data}=JSON.parse(text);bytes+=Buffer.byteLength(text);
      if(role==='tenant'?(user.role!=='tenant'||!data.readings.length||data.readings.some(x=>x.roomId!=='room_101')||!data.invoices.length||data.invoices.some(x=>x.tenantId!=='tenant_01')||data.payments.some(x=>x.tenantId!=='tenant_01')):(user.role!=='landlord'||data.invoices.length<12000))throw Error('Unexpected scope');
      times[role].push(performance.now()-start);
    }catch(error){failures++;if(errors.length<5)errors.push(String(error));}
  }
  const start=Date.now();let last=start,nextOwner=start,nextReport=start;
  do{
    const now=Date.now(),batch=users.map(cookie=>load('tenant',cookie));
    if(now>=nextOwner){batch.push(load('owner',owner));nextOwner=now+60000;}
    maxGapMs=Math.max(maxGapMs,now-last);last=now;rounds++;
    await Promise.all(batch);
    peakRss=Math.max(peakRss,process.memoryUsage().rss);
    const elapsed=Date.now()-start,done=elapsed>=minutes*60000;
    if(now>=nextReport||done){
      const state={start:new Date(start).toISOString(),elapsedMs:elapsed,done,roomCount,months,rounds,maxGapMs,tenant:summary(times.tenant),owner:summary(times.owner),failures,errors,bytes,peakRss};
      writeFileSync(report,JSON.stringify(state,null,2));console.log(JSON.stringify(state));
      nextReport=now+60000;
    }
    if(done)break;
    await delay(Math.max(0,Math.min(2000-(Date.now()-now),minutes*60000-elapsed)));
  }while(true);
  if(failures)process.exitCode=1;
}finally{
  await app.close();
  unlinkSync(dbPath);rmdirSync(dir);
}
