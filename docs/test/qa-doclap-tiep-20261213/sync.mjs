import {start,engine,button,dialog,field,goto,verdict} from '../qa-doclap-20261213/runtime.mjs';
import {projectDirectory} from '../../../src/shared/project-paths.mjs';
import {join} from 'node:path';
import assert from 'node:assert/strict';
const {login,store,version,close,errors}=await start();
const log=data=>console.log(JSON.stringify(data));
log({engine,version});
const shots=process.env.TROZY_QA_SCREENSHOTS&&projectDirectory(process.env.TROZY_QA_SCREENSHOTS);
const shot=async(p,name)=>{if(shots)await p.screenshot({path:join(shots,engine+'-'+name+'.png'),animations:'disabled'});};
async function test(name,fn){
  try{await fn();}catch(e){log({inconclusive:name,reason:e.message.slice(0,430)});process.exitCode=2;}
}
const bootstrap=p=>p.evaluate(async()=> (await (await fetch('/api/bootstrap')).json()).data);
const send=(p,path,body,method='POST')=>p.evaluate(async({path,body,method})=>{
  const res=await fetch('/api/'+path,{method,headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
  return {status:res.status,data:await res.json()};
},{path,body,method});
// Two owner sessions and one tenant, same contract, same edit.
const rev=p=>p.evaluate(async ()=> (await (await fetch('/api/meter/updates')).json()).revision);
const poll=async(p,path)=> (await p.waitForResponse(r=>r.url().endsWith(path)&&r.status()===200,{timeout:13500})).json();
const amount=p=>p.locator('main .stats-grid').first().innerText().then(t=>Number(t.replaceAll('.','').match(/\d+/)?.[0]));
try{
 const writer=await login('chu',1366,860),other=await login('chu',1280,850),tenant=await login('thue');
 await test('deposit-sync',async()=>{
  await goto(other,'deposits','Tiền cọc & hoàn cọc');
  await goto(tenant,'deposits','Tiền cọc & hoàn cọc');
  const before=await amount(other),tenantBefore=await amount(tenant);
  assert.equal(tenantBefore,3500000);
  assert.ok(before>tenantBefore);
  await other.bringToFront();
  const initial=await rev(other);
  const post=await send(writer,'actions/deposit-record',{contractId:'contract_01',type:'refund',amount:250000,date:'2026-12-13',note:'Đồng bộ giữa các phiên'});
  assert.equal(post.status,200);
  const start=Date.now(),first=await poll(other,'/api/meter/updates'),second=await poll(other,'/api/meter/updates');
  const otherValue=await amount(other);
  const api=(await bootstrap(other)).deposits.reduce((s,d)=>s+(d.type==='receipt'?1:-1)*d.amount,0);
  log({id:'second-owner',before,api,afterPolls:otherValue,ms:Date.now()-start,unchangedRevision:first.revision===initial&&second.revision===initial,visible:await other.evaluate(()=>document.visibilityState)});
  verdict('new-deposit-total-visible',otherValue,api);
  await other.reload();await goto(other,'deposits','Tiền cọc & hoàn cọc');
  verdict('owner-reloaded',await amount(other),api);
  await tenant.bringToFront();
  await poll(tenant,'/api/tenant/updates');
  await tenant.locator('main .stats-grid').getByText(/3.250.000/).first().waitFor({timeout:6500});
  verdict('tenant-live-deposit',await amount(tenant),3250000);
  await shot(tenant,'deposit-live');
 });
 verdict('page-errors',errors,[]);
}finally{await close();}
