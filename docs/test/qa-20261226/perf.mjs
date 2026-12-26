// Chạy từ gốc Trozy với Node 24. Chỉ dữ liệu mẫu trong thư mục tạm, không gọi nhà cung cấp.
import {once} from 'node:events';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {randomBytes} from 'node:crypto';
import assert from 'node:assert/strict';
Object.assign(process.env,{TROZY_DATA_KEY:randomBytes(32).toString('hex'),SMTP_HOST:'',SMTP_FROM:'',SMTP_USER:'',SMTP_PASS:'',GEMINI_API_KEY:'',GEMINI_API_KEYS:'',TROZY_PUBLIC_URL:'http://127.0.0.1',TROZY_AI_ENABLED:'false',TROZY_AI_AUTO_START:'false',TROZY_METER_READER_ENABLED:'false',TROZY_METER_AUTOMATIC_ENABLED:'false',TROZY_METER_VISION_FALLBACK:'false'});
const localFetch=globalThis.fetch;
globalThis.fetch=(u,...a)=>{assert.equal(new URL(u.url||u).hostname,'127.0.0.1');return localFetch(u,...a)};
const {createApp}=await import(pathToFileURL(resolve('src/backend/server.mjs')));
import {mkdtempSync,readFileSync,statSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {cpus,platform} from 'node:os';
const directory=mkdtempSync(resolve(process.env.TROZY_SYSTEM_DIR||'tmp','perf26-'));
const dbPath=resolve(directory,'perf.sqlite'),distPath=resolve(process.env.TROZY_QA_DIST);
const chromium=(await import(process.env.TROZY_QA_PLAYWRIGHT||'playwright')).chromium;
const qa={runtime:process.version,platform:platform(),cpu:cpus()[0].model,logical:cpus().length,api:[],web:[],nav:[]};
const clock=()=>performance.now(), round=n=>Math.round(n*10)/10;
const stats=times=>{const sorted=times.slice().sort((a,b)=>a-b),q=x=>round(sorted[Math.ceil(times.length*x)-1]);return {n:times.length,p50:q(.5),p95:q(.95),max:q(1)}};
let app,origin,cookies,browser;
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
function expand(s){
 const [room,tenant,contract,bill,read,pay]=[['rooms','room_101'],['tenants','tenant_01'],['contracts','contract_01'],['invoices','HD-07-101'],['readings','reading_0_7'],['payments','payment_0_7']].map(a=>s.get(...a));
 s.transaction(()=>{
 for(let i=1;i<=100;i++){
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
 s.put('tenants',{...tenant,identityNumber:'909090909090'});
 s.db.prepare("INSERT INTO files (id,owner_id,uploader_id,name,type,bytes,created_at) VALUES (?,?,?,?,?,?,?)").run('qa_blob',room.ownerId,room.ownerId,'test.txt','text/plain',Buffer.from('Trozy QA 26'),'2026-12-26');
 });
}
function snapshot(db){
 const sum=createHash('sha256');const sizes={};
 for(const name of ['records','users','files','access_events','sessions','schema_migrations']){
  const rows=db.prepare('SELECT * FROM '+name+' ORDER BY rowid').all();
  sizes[name]=rows.length;for(const row of rows)sum.update(JSON.stringify(row));
 }
 return {sizes,digest:sum.digest('hex')};
}
async function restore(){
 const t=clock(),dest=resolve(directory,'backup'),copy=resolve(dest,'trozy.sqlite');
 const child=spawnSync(process.execPath,['src/backend/backup.mjs',dest],{env:{...process.env,TROZY_DB_PATH:dbPath},encoding:'utf8'});
 assert.equal(child.status,0,child.stderr);
 const backupMs=round(clock()-t),db=new DatabaseSync(copy,{readOnly:true});
 const a=snapshot(app.store.db),b=snapshot(db);
 const integrity=db.prepare('PRAGMA integrity_check').get().integrity_check;
 const protectedId=!db.prepare("SELECT data FROM records WHERE collection='tenants' AND id='tenant_01'").get().data.includes('909090909090');
 db.close();await app.close();
 const t2=clock();await open(copy,false);const owner=await get('chu'),tenant=await get('thue');
 qa.backup={backupMs,reopenAndLoginMs:round(clock()-t2),dbBytes:statSync(copy).size,sizes:a.sizes,equal:a.digest===b.digest,integrity,protectedId,
 identityRestored:app.store.get('tenants','tenant_01').identityNumber==='909090909090',
 blobRestored:Buffer.from(app.store.fileInfo('qa_blob').bytes).toString()==='Trozy QA 26',ownerInvoices:owner.invoices,tenantInvoices:tenant.invoices};
 await app.close();
}
async function web(label,who,count,scan=false){
 const width=who==='chu'?1366:390,height=who==='chu'?900:844;
 const timings=[];
 for(let i=0;i<count;i++){
  const ctx=await browser.newContext({viewport:{width,height},serviceWorkers:'block',locale:'vi-VN',timezoneId:'Asia/Ho_Chi_Minh'});
  try{
   await ctx.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
   const [name,value]=cookies[who].split('=');
   await ctx.addCookies([{name,value,url:origin}]);
   const p=await ctx.newPage();p.setDefaultTimeout(12000);
   p.on('pageerror',e=>qa.nav.push({who,label,error:e.message.slice(0,120)}));
   await p.addInitScript(()=>{
    for(const n of ['user_tenant','owner_demo'])localStorage.setItem('trozy.install-guide.'+n,'dismissed');
    window.qa={lcp:0,cls:0};
    new PerformanceObserver(l=>{for(const e of l.getEntries())window.qa.lcp=e.startTime}).observe({type:'largest-contentful-paint',buffered:true});
    new PerformanceObserver(l=>{for(const e of l.getEntries())if(!e.hadRecentInput)window.qa.cls+=e.value}).observe({type:'layout-shift',buffered:true});
   });
   await p.goto(origin+'/#dashboard',{waitUntil:'domcontentloaded'});
   await p.locator('#main-content h1').first().waitFor();
   const ready=await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(performance.now())))));
   await p.waitForTimeout(650);
   const time=await p.evaluate(()=>({ttfb:performance.getEntriesByType('navigation')[0].responseStart,fcp:performance.getEntriesByName('first-contentful-paint')[0]?.startTime,bytes:performance.getEntriesByType('resource').reduce((s,e)=>s+e.transferSize,0),...window.qa}));
   timings.push({ready:round(ready),...time});
   if(scan&&i===0){
    const tabs=[...readFileSync('src/frontend/navigation.ts','utf8').split('const items =')[0].matchAll(/\{ id:'(\w+)', label:'([^']+)', icon:[^}]+\}/g)].filter(x=>who==='chu'||x[0].includes('tenant:true')).map(x=>x[1]);
    for(const tab of tabs){
     await p.goto(origin+'/?qa='+tab+'#'+tab,{waitUntil:'domcontentloaded'});
     await p.locator('#main-content h1').first().waitFor();
     await p.waitForTimeout(220);
     qa.nav.push({who,width,tab,...await p.evaluate(()=>({hash:location.hash,h1:document.querySelector('#main-content h1')?.innerText,overflow:document.documentElement.scrollWidth-innerWidth,alert:!!document.querySelector('[role=alert]')}))});
    }
   }
  }finally{await ctx.close()}
 }
 const keys=['ready','lcp','fcp','ttfb','bytes'];
 const row={label,who,width,height,metrics:Object.fromEntries(keys.map(key=>[key,stats(timings.map(x=>x[key]))])),maxCls:Math.max(...timings.map(x=>x.cls)),timings};
 qa.web.push(row);console.error(label,who,'ready',row.metrics.ready);
}
try{
 await open(dbPath,true);
 for(const label of ['seed','plus100']){
  if(label==='plus100')expand(app.store);
  for(const who of ['chu','thue'])for(const c of [1,10])await bench(label,who,c,c===1?30:50);
  browser=await chromium.launch({executablePath:process.env.TROZY_QA_CHROME,headless:true,args:['--disable-background-networking','--no-first-run','--disable-component-update','--disable-breakpad']});
  qa.chrome=browser.version();
  for(const who of ['chu','thue'])await web(label,who,5,label==='seed');
  await browser.close();browser=null;
 }
 await restore();
}finally{
 await browser?.close();if(app){app.server.closeAllConnections();await app.close()}
 console.log(JSON.stringify(qa,null,2));
}
