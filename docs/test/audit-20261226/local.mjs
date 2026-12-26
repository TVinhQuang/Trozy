// Chạy từ gốc Trozy với Node 24. Chỉ dữ liệu mẫu trong bộ nhớ, không gọi nhà cung cấp.
import {once} from 'node:events';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {randomBytes} from 'node:crypto';
import assert from 'node:assert/strict';
Object.assign(process.env,{TROZY_DATA_KEY:randomBytes(32).toString('hex'),SMTP_HOST:'',SMTP_FROM:'',SMTP_USER:'',SMTP_PASS:'',GEMINI_API_KEY:'',GEMINI_API_KEYS:'',TROZY_PUBLIC_URL:'http://127.0.0.1',TROZY_AI_ENABLED:'false',TROZY_AI_AUTO_START:'false',TROZY_METER_VISION_ENABLED:'off'});
const localFetch=globalThis.fetch;
globalThis.fetch=(u,...a)=>{assert.equal(new URL(u.url||u).hostname,'127.0.0.1');return localFetch(u,...a)};
const {createApp}=await import(pathToFileURL(resolve('src/backend/server.mjs')));
const results=[], roomId='room_101',propertyId='property_01',contractId='contract_01',id=contractId;
const nov={roomId,period:'2026-11'},dec={roomId,period:'2026-12'};
const reason='Đối chiếu QA độc lập',oldBill='HD-10-101';
const fixed={effectiveFrom:'2026-11-01',electricMethod:'fixed',electricFixedFee:40000,waterMethod:'fixed',waterFixedFee:49000};
const reading={...nov,propertyId,electricOld:1362,electricNew:1442,waterOld:120,waterNew:126};
async function run(name,task,options={}){
 const app=createApp({dbPath:':memory:',seed:true,secureCookies:false,distPath:process.env.TROZY_QA_DIST||resolve('dist'),...options});
 app.server.listen(0,'127.0.0.1');await once(app.server,'listening');
 const origin='http://127.0.0.1:'+app.server.address().port;
 const sessions={},trace=[];
 async function login(who){
   const r=await fetch(origin+'/api/auth/login',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify({email:who+'@trozy.vn',password:'Trozy@2026'})});
   assert.equal(r.status,200);return r.headers.get('set-cookie').split(';')[0];
 }
 async function req(path,b,role='chu',method=b?'POST':'GET',allowError=false){
  const r=await fetch(origin+'/api/'+path,{method,headers:{Cookie:sessions[role]??=await login(role),Origin:origin,'Content-Type':'application/json'},body:b?JSON.stringify(b):undefined});
  const o=await r.json();trace.push([role,method,path,r.status]);
  if(!r.ok&&!allowError)throw Error(path+' '+r.status+' '+o.error);
  return allowError?{status:r.status,body:o}:o;
 }
 const act=(a,b,w)=>req('actions/'+a,b,w), tryAct=(a,b,w)=>req('actions/'+a,b,w,'POST',true);
 const patch=(p,b)=>req(p,b,'chu','PATCH');
 const cfg=()=>patch('settings/settings_property_01',fixed);
 const finalize=async b=>{const r=await req('readings',b);return act('reading-finalize',{id:r.id,confirmAnomaly:true})};
 const issue=async b=>{const p=await act('invoice-preview',b);return act('invoice-issue',{...b,previewToken:p.previewToken})};
 const checkout=async(damage)=>{
  await cfg();
  const {moveOutId}=await act('contract-end',{id,endDate:'2026-12-31',reason});
  await patch('handovers/'+moveOutId,{date:'2026-12-31',condition:'Đã kiểm tra tài sản QA'});
  if(damage)await act('handover-damage',{id:moveOutId,damages:[damage]});
  for(const role of ['chu','thue'])await act('handover-confirm',{id:moveOutId},role);
 };
 const endBill={...dec,contractId,finalInvoice:true,rent:3500000};
 const pay=async invoiceId=>{
  const inv=await req('invoices/'+invoiceId);
  return act('payment-record',{invoiceId,amount:inv.total-inv.paid,method:'cash',requestId:'qa-26-'+invoiceId});
 };
 const verdict=(ok,observed)=>({status:ok?'Pass':'Fail',observed});
 try{
  const data=await task({app,origin,login,act,tryAct,req,patch,cfg,finalize,issue,checkout,endBill,pay,verdict});
  results.push({name,...data,trace});
 }catch(e){results.push({name,status:'Error',error:e.message,trace})}
 finally{app.server.closeAllConnections();await app.close()}
}
import {readFileSync} from 'node:fs';
const photo=readFileSync('tests/fixtures/meter-synthetic.png').toString('base64');
const upload=(req,purpose='meter',role='thue')=>req('files',{name:'demo.png',purpose,type:'image/png',data:photo,propertyId,roomId},role);
async function submit(req,utility='electric'){
 const f=await upload(req);
 return req('meter/submissions',{...nov,utility,photos:[{fileId:f.id}]},'thue');
}
async function prepare(t,damage){
 await t.checkout(damage);
 const bill=await t.issue(t.endBill);
 const old=await t.pay(oldBill);
 const receipt=await t.pay(bill.id);
 return {bill,old,receipt};
}
async function close(t){
 const plan=await t.act('deposit-settlement-create',{contractId,deductions:[]});
 await t.act('deposit-settlement-respond',{id:plan.id,decision:'accept'},'thue');
 const refund=await t.act('deposit-settlement-refund',{id:plan.id});
 const closed=await t.act('tenancy-close',{id});
 assert.equal(closed.status,'ended');
 return refund;
}
function finish(extra={}){
 console.log(JSON.stringify({runtime:process.version,...extra,results},null,2));
 if(results.some(r=>r.status==='Error'))process.exitCode=2;
 else if(results.some(r=>r.status==='Fail'))process.exitCode=1;
}
export {run,finish,prepare,close,submit,upload,nov,dec,reading,reason,oldBill,contractId,roomId,propertyId};
