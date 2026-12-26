// Cùng cách tạo lịch sử 24 kỳ như ../qa-20261226/perf.mjs.
// Một tài khoản mỗi vai trò. Đo theo đợt đồng thời, không quy đổi thành số người thật.
import {mkdtempSync} from 'node:fs';
import {cpus,platform} from 'node:os';
import {sep} from 'node:path';
import {projectDirectory} from '../../../src/shared/project-paths.mjs';
import {once} from 'node:events';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {randomBytes} from 'node:crypto';
import assert from 'node:assert/strict';
Object.assign(process.env,{TROZY_DATA_KEY:randomBytes(32).toString('hex'),SMTP_HOST:'',SMTP_FROM:'',SMTP_USER:'',SMTP_PASS:'',GEMINI_API_KEY:'',GEMINI_API_KEYS:'',TROZY_PUBLIC_URL:'http://127.0.0.1',TROZY_AI_ENABLED:'false',TROZY_AI_AUTO_START:'false',TROZY_METER_VISION_ENABLED:'off'});
const localFetch=globalThis.fetch;
globalThis.fetch=(u,...a)=>{assert.equal(new URL(u.url||u).hostname,'127.0.0.1');return localFetch(u,...a)};
const {createApp}=await import(pathToFileURL(resolve('src/backend/server.mjs')));
const tmp=projectDirectory(process.env.TROZY_SYSTEM_DIR||'');
assert.ok(tmp&&tmp.startsWith(resolve('tmp')+sep));
const dbPath=resolve(mkdtempSync(resolve(tmp,'stress-')),'qa.sqlite');
const distPath=resolve(process.env.TROZY_QA_DIST||'dist');
const qa={runtime:process.version,platform:platform(),cpu:cpus()[0].model,logical:cpus().length,api:[]};
const clock=()=>performance.now(), round=n=>Math.round(n*10)/10;
const stats=times=>{const sorted=times.slice().sort((a,b)=>a-b),q=x=>round(sorted[Math.ceil(times.length*x)-1]);return {n:times.length,p50:q(.5),p95:q(.95),max:q(1)}};
let app,origin,cookies;
async function open(path,seed){
 app=createApp({distPath,dbPath:path,seed,secureCookies:false});
 app.server.listen(0,'127.0.0.1');await once(app.server,'listening');
 origin='http://127.0.0.1:'+app.server.address().port;cookies={};
 for(const who of ['chu','thue']){
  const r=await fetch(origin+'/api/auth/login',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify({email:who+'@trozy.vn',password:'Trozy@2026'})});
  assert.equal(r.status,200);cookies[who]=r.headers.get('set-cookie').split(';')[0];await r.arrayBuffer();
 }
}
async function get(who){
 const t=clock(),res=await fetch(origin+'/api/bootstrap',{headers:{Cookie:cookies[who],Origin:origin,'X-Trozy-Invoices':'summary'}});
 const buf=await res.arrayBuffer(),data=JSON.parse(Buffer.from(buf).toString()).data;
 const ms=clock()-t;assert.equal(res.status,200);
 if(who==='thue')assert.ok(data.invoices.length&&data.invoices.every(x=>x.roomId==='room_101'));
 return {ms,rooms:data.rooms.length,invoices:data.invoices.length,bytes:buf.byteLength};
}
async function bench(label,who,concurrent,n){
 const {ms,...base}=await get(who);const samples=[];let errors=0;
 const start=clock();for(let i=0;i<n/concurrent;i++)await Promise.all(Array.from({length:concurrent},async()=>{
  try{const v=await get(who);assert.equal(v.invoices,base.invoices);samples.push(v.ms)}catch(e){errors++;console.error(e.message)}
 }));
 const result={label,who,concurrent,...base,errors,latencyMs:stats(samples),rps:round(samples.length*1000/(clock()-start))};qa.api.push(result);console.error(label,who,concurrent,result.latencyMs);
}
function expand(s,from,to){
 const [room,tenant,contract,bill,read,pay]=[['rooms','room_101'],['tenants','tenant_01'],['contracts','contract_01'],['invoices','HD-07-101'],['readings','reading_0_7'],['payments','payment_0_7']].map(a=>s.get(...a));
 s.transaction(()=>{
 for(let i=from;i<=to;i++){
  const roomId='qa_room_'+i,tenantId='qa_tenant_'+i,contractId='qa_contract_'+i;
  s.put('rooms',{...room,id:roomId,code:'QA-'+i});
  s.put('tenants',{...tenant,roomId,id:tenantId,name:'Test '+i,phone:'',email:'',userId:undefined,moveInDate:'2024-11-01'});
  s.put('contracts',{...contract,id:contractId,roomId,tenantId,startDate:'2024-11-01',endDate:'2027-08-31'});
  for(let m=0;m<24;m++){
   const period=new Date(Date.UTC(2024,10+m,1)).toISOString().slice(0,7),tag=i+'-'+period,invoiceId='QA-HD-'+tag;
   const numbers={roomId,period,electricOld:1000+86*m,electricNew:1086+86*m,waterOld:100+5*m,waterNew:105+5*m};
   s.put('invoices',{...bill,...numbers,id:invoiceId,tenantId,contractId,dueDate:period+'-05'});
   s.put('readings',{...read,...numbers,id:'qa_r_'+tag});
   s.put('payments',{...pay,roomId,tenantId,id:'qa_p_'+tag,invoiceId,date:period+'-04'});
  }
 }
 });
}
async function network(label){
 const {chromium}=await import(process.env.TROZY_QA_PLAYWRIGHT||'playwright');
 const browser=await chromium.launch({executablePath:process.env.TROZY_QA_CHROME,
  args:['--disable-background-networking','--no-first-run','--disable-component-update','--disable-breakpad']});
 qa.chrome=browser.version();
 qa.network??=[];
 try{
  for(const who of ['chu','thue'])for(let i=1;i<=3;i++){
   const [name,value]=cookies[who].split('=');
   const ctx=await browser.newContext({serviceWorkers:'block',locale:'vi-VN',viewport:{width:390,height:844}});
   await ctx.route('**/*',route=>route.request().url().startsWith(origin+'/')?route.continue():route.abort());
   await ctx.addCookies([{name,value,url:origin}]);
   try{
    const p=await ctx.newPage(),session=await ctx.newCDPSession(p);
    await session.send('Network.enable');
    await session.send('Network.setCacheDisabled',{cacheDisabled:true});
    await session.send('Network.emulateNetworkConditions',{offline:false,latency:80,downloadThroughput:1250000,uploadThroughput:250000});
    await p.addInitScript(()=>{
     for(const id of ['user_tenant','owner_demo'])localStorage.setItem('trozy.install-guide.'+id,'dismissed');
     window.shiftTotal=0;
     new PerformanceObserver(l=>{for(const e of l.getEntries())if(!e.hadRecentInput)window.shiftTotal+=e.value}).observe({type:'layout-shift',buffered:true});
    });
    const response=p.waitForResponse(r=>r.url().includes('/api/bootstrap'));
    await p.goto(origin+'/#dashboard',{waitUntil:'domcontentloaded'});
    const code=(await response).status();
    await p.locator('#main-content h1').first().waitFor();
    const ready=await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(performance.now())))));
    await p.waitForTimeout(700);
    const metrics=await p.evaluate(()=>{
     const b=performance.getEntriesByType('resource').find(e=>e.name.includes('/api/bootstrap'));
     return {payloadBytes:b?.encodedBodySize,bootstrapMs:Math.round(b?.duration),shift:window.shiftTotal,
      horizontal:document.documentElement.scrollWidth-innerWidth};
    });
    assert.ok(metrics.payloadBytes>0);assert.equal(code,200);
    const row={label,who,i,code,readyMs:Math.round(ready),...metrics};qa.network.push(row);console.error(label,who,i,row.readyMs);
   }finally{await ctx.close()}
  }
 }finally{await browser.close()}
}
try{
 await open(dbPath,true);
 for(const [from,to] of [[1,100],[101,300]]){
  expand(app.store,from,to);
  const label='plus'+to;
  if(process.argv.includes('--network')){await network(label);continue}
  for(const c of [1,10,25,50])await bench(label,'chu',c,c===1?30:100);
  await bench(label,'thue',25,100);
 }
 console.log(JSON.stringify(qa,null,2));
 if(qa.api.some(r=>r.errors))process.exitCode=1;
}finally{await app?.close()}
