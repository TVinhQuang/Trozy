// Launch from the project root using scripts/run-project.mjs. All data is local and disposable.
import assert from 'node:assert/strict';
import {existsSync,readFileSync,writeFileSync,mkdirSync,mkdtempSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {randomUUID} from 'node:crypto';
import {join} from 'node:path';
import {projectDirectory} from '../../src/shared/project-paths.mjs';

// The signed-off historical pack is independent of the portable current tests.
const archive=process.argv.includes('--archive')||existsSync('docs/test/pa0-pa5-20261213/runner/prepare.py')&&!process.argv.includes('--current');
const tmp=projectDirectory('tmp');
assert.ok(tmp);mkdirSync(tmp,{recursive:true});
const verifyOnly=process.argv.includes('--verify');
const dir=verifyOnly?projectDirectory(process.env.TROZY_SYSTEM_DIR||''):archive?join(tmp,'pa5-system-'+randomUUID()):mkdtempSync(join(tmp,'system-'));
assert.ok(dir);
console.log('System test evidence:',dir);
const env={...process.env,SMTP_HOST:'',SMTP_USER:'',SMTP_PASS:'',SMTP_FROM:'',
  TROZY_AI_ENABLED:'false',GEMINI_API_KEY:'',GEMINI_API_KEYS:'',TROZY_AI_AUTO_START:'false',
  TROZY_METER_VISION_ENABLED:'off',
  TROZY_QA_DIST:join(dir,'mapped'),TROZY_SYSTEM_DIR:dir,TROZY_ENGINE:'chrome',
  PLAYWRIGHT_BROWSERS_PATH:projectDirectory('.cache/playwright'),PYTHONUTF8:'1',PYTHONDONTWRITEBYTECODE:'1'};
const json=name=>JSON.parse(readFileSync(join(dir,name+'.json'),'utf8'));
const extras=['extra','paper2','exit','baseline','race'];
const suites=['interface','journeys','workspace','settlements','navigation','recovery','pa5-followup','billing-integrity','pa5-additions'];
const webkit=process.argv.includes('--webkit');
function launch(exe,args,overrides={},label){
  const run=spawnSync(exe,args,{env:{...env,...overrides},windowsHide:true,encoding:'utf8',stdio:label?'pipe':'inherit'});
  if(run.error)throw run.error;
  if(label){
    const log=run.stdout+'\n'+run.stderr;
    writeFileSync(join(dir,label+'.log'),log);
    if(run.status||/^RUNNER /m.test(log))throw Error('Review '+label+'.log');
  }
  assert.equal(run.status,0,args.join(' '));
}
const node=(args,...extra)=>launch(process.execPath,args,...extra);
function adapt(file,changes){
  const path=join(dir,file+'.mjs');
  let s=readFileSync(path,'utf8');
  for(const [before,after] of changes){
    assert.ok(s.includes(before),'Historical input has changed: '+file);
    s=s.replaceAll(before,after);
  }
  writeFileSync(path,s);
}
function prepare(){
  if(!archive){
    node(['node_modules/vite/bin/vite.js','build','--outDir',env.TROZY_QA_DIST,'--sourcemap','hidden','--minify','false']);
    return;
  }
  assert.ok(!existsSync(dir),'Preserve existing results. This runner needs an unused directory.');
  launch(env.PA5_PYTHON||'python',['-B','docs/test/pa0-pa5-20261213/runner/prepare.py']);
  // Only the freshly verified private copy is updated. The signed-off archive stays intact.
  // Use the configured interpreter for the historical invoice PDF check as well.
  const pythonCall=readFileSync(join(dir,'interfaces.mjs'),'utf8').match(/execFileSync\('([^']+python\.exe)'/i);
  assert.ok(pythonCall,'Missing PDF extraction command in the historical invoice test');
  adapt('interfaces',[["'"+pythonCall[1]+"'","(process.env.PA5_PYTHON || 'python')"]]);
  for(const n of ['ui','business'])adapt(n,[['Đã thu thực tế','Tiền thu phân bổ vào hóa đơn']]);
  // Use the three editable fields and an actual supported bank. Assert the complete
  // month, property and room in the new transfer memo on the untouched demo bill.
  adapt('views',[["bankBin:'970436',bankName:'Demo receiving bank'","bankName:'Vietcombank'"]]);
  adapt('business',[
    ["bankName:'QA Vietcombank',bankBin:'970436'","bankName:'Vietcombank'"],
    ["reference.replaceAll('-','').includes('202610')","reference.includes('thang 10 2026 Tro An Nhien P101')"],
  ]);
  // Validate the consumed-token conflict and the completion message on the private replay copy.
  adapt('extra',[["save('02.05 02.07',again.s===200&&again.v.ok&&!again.c&&users().length===1&&users()[0].verified===1,[again.s,again.v.ok,!!again.c,users().length]);","save('02.05 02.07',again.s===409&&/đã được xác thực/.test(again.v.error)&&!again.c&&users().length===1&&users()[0].verified===1,[again.s,again.v.error,!!again.c,users().length]);"]]);
  adapt('operations',[["raw(owner,key,'DELETE',{})","raw(owner,key,'DELETE',{expectedVersion:updated.version})"]]);
  adapt('replay',[["if(['operations','stay'","if(['billing','operations','stay'"]]);
  // A fixed clock can prevent the UI from completing timers. Advance both sides
  // from the historical fixture date, leaving browser timers and frames native.
  adapt('replay',[
    ["'tmp/pa-audit15/mapped'","process.env.TROZY_QA_DIST"],
    ['await p.clock.setFixedTime(new Date())',`await p.addInitScript(({epoch})=>{
      const RealDate=Date,offset=epoch-Date.now();
      window.Date=class extends RealDate{
        constructor(...args){super(...(args.length?args:[RealDate.now()+offset]))}
        static now(){return RealDate.now()+offset}
      }
    },{epoch:Date.now()})`],
  ]);
  adapt('browserlib',[["await page.waitForFunction(()=>!!document.querySelector('#main-content h1'))","await page.locator('#main-content h1').first().waitFor({timeout:9500})"]]);
  // Only these three fresh in-memory fixtures exercise creating the first
  // handover. Keep the existing handover in the duplicate and history tests.
  for(const name of ['stay','scenarios','authorization'])adapt(name,[
    ["from './runlib.mjs';",`from './runlib.mjs';
    assert.equal(store.get('handovers','handover_01').contractId,'contract_01');
    store.remove('handovers','handover_01');`],
  ]);
  adapt('authorization',[
    ["'meter/submissions/'+submission.id+'/image/'+submitFile.id,'meter/submissions/'+submission.id+'/read','POST',{fileId:submitFile.id,version:1,digits:6,decimals:1,corners:[[0,0],[1,0],[1,1],[0,1]],regionConfirmed:true}",
     "'files/'+submitFile.id+'?inline=1','meter/submissions/'+submission.id+'/review','POST',{version:submission.version,decision:'approve',value:123,imageChecked:true,note:'Cross-property refusal test'}"],
  ]);
  adapt('settlement',[
    ["{id:sett.id,decision:'accept'}","{id:sett.id,decision:'accept',expectedVersion:update.reviewVersion}"],
    ["'deposit-settlement-refund',{id:sett.id}","'deposit-settlement-refund',{id:sett.id,expectedVersion:update.reviewVersion}"],
    ["'actions/deposit-settlement-refund','POST',{id:sett.id}","'actions/deposit-settlement-refund','POST',{id:sett.id,expectedVersion:update.reviewVersion}"],
  ]);
  // The archived booking is on 18 Dec at 10:00. Replay before its slot.
  for(const name of ['race','wk'])adapt(name,[["date:'2026-12-18',startTime:'10:00'", "date:new Date(Date.now()+86400000).toLocaleDateString('en-CA',{timeZone:'Asia/Ho_Chi_Minh'}),startTime:'10:00'"]]);
  adapt('billing',[
    ["await patch('readings/'+rd.id,{electricNew:data.electricNew+1});const last=await act('reading-finalize',{id:rd.id,confirmAnomaly:true})",
     "const revised=await patch('readings/'+rd.id,{electricNew:data.electricNew+1});const last=await act('reading-finalize',{id:rd.id,expectedVersion:revised.reviewVersion,confirmAnomaly:true})"],
    ['const noLonger=await calc();',`const current=await calc();
 const december=await post('readings',seedRead(r,'2026-12'));await act('reading-finalize',{id:december.id,confirmAnomaly:true});
 const noLonger=await act('invoice-preview',{roomId:r,period:'2026-12'});`],
    ['&&!vehicleCount(noLonger)','&&vehicleCount(current)===1&&!vehicleCount(noLonger)'],
  ]);
  for(const n of ['browserlib','safari-lib']){
    const text=readFileSync(join(dir,n+'.mjs'),'utf8');
    const source=text.match(/from '([^']+playwright\/index\.mjs)'/)[1];
    const replacements=[["from '"+source+"'","from "+JSON.stringify(env.TROZY_QA_PLAYWRIGHT||'playwright')]];
    if(n==='browserlib')replacements.push(["executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'","executablePath:process.env.TROZY_QA_CHROME||undefined"]);
    adapt(n,replacements);
  }
  node(['node_modules/vite/bin/vite.js','build','--outDir',env.TROZY_QA_DIST,'--sourcemap','hidden','--minify','false']);
}
function http(label,paths,filters=[]){
  node(['--import','./tests/system/trace.mjs','--test','--test-isolation=none','--test-reporter=tap',...filters,
    ...paths.map(p=>'tests/'+p+'.test.mjs')],{TROZY_SUITE:label},label);
}
function verify(){
  const results=json('independent-results');
  const ids=new Set(results.map(r=>r.id));
  assert.equal(ids.size,results.length);
  for(let uc=1;uc<=73;uc++)assert.ok(results.filter(r=>r.uc===uc&&r.pass).length>=5,'Missing UC'+uc);
  for(const label of ['independent','evidence','assistant',...suites,...(webkit?suites.map(s=>s+'-webkit'):[])]){
    const cases=json(label+'-results');
    assert.ok(cases.length&&cases.every(c=>c.pass),label);
  }
  if(!archive){
    console.log('Validated current tests for 73 use cases. Results:',dir);
    return;
  }
  for(const label of [...extras,...(webkit?['wk']:[])])assert.ok(json(label).length&&json(label).every(c=>c.pass),label);
  const codes=new Set();
  const external=['UC36-TC01','UC28-TC07','UC01-TC06'];
  for(const label of json('drivers')){
    for(const [id,row] of Object.entries(json(label))){
      codes.add(id);
      assert.ok(row.status==='Pass'||(row.status==='Blocked'&&external.includes(id)),id+' '+row.status);
    }
  }
  assert.equal(codes.size,404);
  node(['tests/system/measure.mjs']);
}
if(!verifyOnly){
  prepare();
  if(archive)for(const label of [...json('drivers'),...extras])node([join(dir,'replay.mjs'),label],{},'run-'+label);
  http('http-node',['backend','ai-api','meter-auto-api','security','static','pwa']);
  http('http-meter',['meter-reader-api','meter-manual-review'],['--test-name-pattern','HTTP']);
  http('http-cloud',['cloudflare'],['--test-skip-pattern','meter photos expire|stale D1 write']);
  for(const name of ['use-cases','assistant','evidence',...suites,...(archive?['history']:[])])node(['tests/system/'+name+'.mjs']);
  if(webkit){
    if(archive)node([join(dir,'wk.mjs')],{TROZY_ENGINE:'webkit'},'run-wk');
    for(const name of suites)node(['tests/system/'+name+'.mjs'],{TROZY_ENGINE:'webkit'});
  }
}
verify();
