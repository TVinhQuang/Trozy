// Chạy từ gốc Trozy với Node 24. Chỉ dữ liệu mẫu trong bộ nhớ, không gọi nhà cung cấp.
import {once} from 'node:events';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {randomBytes} from 'node:crypto';
import assert from 'node:assert/strict';
Object.assign(process.env,{TROZY_DATA_KEY:randomBytes(32).toString('hex'),SMTP_HOST:'',SMTP_FROM:'',SMTP_USER:'',SMTP_PASS:'',GEMINI_API_KEY:'',GEMINI_API_KEYS:'',TROZY_PUBLIC_URL:'http://127.0.0.1',TROZY_AI_ENABLED:'false',TROZY_AI_AUTO_START:'false',TROZY_METER_READER_ENABLED:'false',TROZY_METER_AUTOMATIC_ENABLED:'false',TROZY_METER_VISION_FALLBACK:'false'});
const localFetch=globalThis.fetch;
globalThis.fetch=(u,...a)=>{assert.equal(new URL(u.url||u).hostname,'127.0.0.1');return localFetch(u,...a)};
const {createApp}=await import(pathToFileURL(resolve('src/backend/server.mjs')));
const results=[], roomId='room_101',propertyId='property_01',contractId='contract_01',id=contractId;
const nov={roomId,period:'2026-11'},dec={roomId,period:'2026-12'};
const reason='Đối chiếu QA độc lập',oldBill='HD-10-101';
const fixed={effectiveFrom:'2026-11-01',electricMethod:'fixed',electricFixedFee:40000,waterMethod:'fixed',waterFixedFee:49000};
const reading={...nov,propertyId,electricOld:1362,electricNew:1442,waterOld:120,waterNew:126};
async function run(name,task){
 const app=createApp({dbPath:':memory:',seed:true,secureCookies:false});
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
 const checkout=async()=>{
  await cfg();
  const {moveOutId}=await act('contract-end',{id,endDate:'2026-12-31',reason});
  await patch('handovers/'+moveOutId,{date:'2026-12-31',condition:'Đã kiểm tra tài sản QA'});
  for(const role of ['chu','thue'])await act('handover-confirm',{id:moveOutId},role);
 };
 const endBill={...dec,contractId,finalInvoice:true,rent:3500000};
 const pay=async invoiceId=>{
  const inv=await req('invoices/'+invoiceId);
  return act('payment-record',{invoiceId,amount:inv.total-inv.paid,method:'cash',requestId:'qa-26-'+invoiceId});
 };
 const verdict=(ok,observed)=>({status:ok?'Pass':'Fail',observed});
 try{
  const data=await task({act,tryAct,req,patch,cfg,finalize,issue,checkout,endBill,pay,verdict});
  results.push({name,...data,trace});
 }catch(e){results.push({name,status:'Error',error:e.message,trace})}
 finally{await app.close()}
}
await run('A01 UC27/32/33 · sửa điện sau khi lưu nháp',async({act,tryAct,req,patch,finalize,verdict})=>{
 const r=await finalize(reading),d=await act('invoice-draft',nov);
 await act('reading-unlock',{id:r.id,reason});
 await patch('readings/'+r.id,{electricNew:1452});
 const updated=await act('reading-finalize',{id:r.id,confirmAnomaly:true});
 const b=await tryAct('invoice-preview',{id:d.id});
 if(b.status>=400)return verdict(true,{blocked:b.body.error});
 const issue=await tryAct('invoice-issue',{id:d.id,previewToken:b.body.previewToken});
 const last=await req('readings/'+r.id);
 return verdict(issue.status>=400||issue.body.electricNew===updated.electricNew,{first:d.total,changed:updated.electricNew,expected:d.total+35000,preview:b.body.total,status:issue.status,billed:issue.body.electricNew,total:issue.body.total,finalReading:last.electricNew});
});
await run('A02 UC27 · sửa kỳ trước khi kỳ sau đã chốt',async({act,tryAct,req,patch,finalize,verdict})=>{
 const r=await finalize(reading),next=await finalize({...reading,...dec,electricOld:1442,electricNew:1492,waterOld:126,waterNew:130});
 const unlock=await tryAct('reading-unlock',{id:r.id,reason});
 if(unlock.status>=400)return verdict(true,{blocked:unlock.body.error});
 const change=await req('readings/'+r.id,{electricNew:1452},'chu','PATCH',true);
 if(change.status>=400)return verdict(true,{blocked:change.body.error});
 const done=await tryAct('reading-finalize',{id:r.id,confirmAnomaly:true});
 const dec2=await req('readings/'+next.id);
 return verdict(done.status>=400||!dec2.confirmed||dec2.electricOld===done.body.electricNew,{novClose:done.body.electricNew,decOpen:dec2.electricOld,bothConfirmed:done.body.confirmed&&dec2.confirmed,status:done.status});
});
await run('A03 UC32/52 · hóa đơn thường sau hóa đơn cuối cùng kỳ',async({checkout,issue,tryAct,endBill,req,verdict})=>{
 await checkout();const first=await issue(endBill);
 const p=await tryAct('invoice-preview',dec);
 if(p.status>=400)return verdict(true,{blocked:p.body.error});
 const r=await tryAct('invoice-issue',{...dec,previewToken:p.body.previewToken});
 const visible=(await req('bootstrap',undefined,'thue')).data.invoices.filter(x=>x.period===dec.period&&x.roomId===roomId);
 return verdict(r.status>=400||!r.body.total,{final:first.total,second:r.body.total,secondStatus:r.status,tenantBills:visible.map(x=>[x.finalInvoice,x.total])});
});
await run('A04 UC22/52 · lập hóa đơn cuối sai tháng bàn giao',async({checkout,tryAct,endBill,verdict})=>{
 await checkout();const wrong={...endBill,...nov};
 const p=await tryAct('invoice-preview',wrong);
 if(p.status>=400)return verdict(true,{blocked:p.body.error});
 const r=await tryAct('invoice-issue',{...wrong,previewToken:p.body.previewToken});
 return verdict(r.status>=400,{agreed:'2026-12-31',period:r.body.period,total:r.body.total,status:r.status});
});
await run('A05 UC22/41/52 · tạo nợ mới sau đóng lượt thuê',async({checkout,act,tryAct,issue,endBill,pay,req,verdict})=>{
 await checkout();const first=await issue(endBill);
 await pay(oldBill);await pay(first.id);
 const plan=await act('deposit-settlement-create',{contractId,deductions:[]});
 await act('deposit-settlement-respond',{id:plan.id,decision:'accept'},'thue');
 await act('deposit-settlement-refund',{id:plan.id});
 const c=await act('tenancy-close',{id});
 const b=await tryAct('invoice-preview',nov);
 if(b.status>=400)return verdict(true,{blocked:b.body.error});
 const r=await tryAct('invoice-issue',{...nov,previewToken:b.body.previewToken});
 const after=(await req('bootstrap',undefined,'thue')).data.invoices.find(x=>x.id===r.body.id);
 return verdict(r.status>=400,{contract:c.status,prior:'all settled',newDebt:r.body.total,period:r.body.period,status:r.status,tenantSaw:!!after});
});
await run('A06 UC32/33 · phát hành cùng một nháp tại hai cửa sổ',async({act,cfg,tryAct,req,verdict})=>{
 await cfg();const d=await act('invoice-draft',nov),b=await act('invoice-preview',{id:d.id});
 const xs=await Promise.all([1,2].map(()=>tryAct('invoice-issue',{id:d.id,previewToken:b.previewToken})));
 const visible=(await req('bootstrap',undefined,'thue')).data.invoices.filter(x=>x.period===nov.period);
 return verdict(xs.filter(x=>x.status===200).length===1&&visible.length===1,{statuses:xs.map(x=>x.status),visible:visible.length});
});
await run('A07 UC21/32 · tăng giá giữa kỳ',async({act,cfg,tryAct,verdict})=>{
 await cfg();await act('contract-renew',{id,endDate:'2027-08-31',effectiveDate:'2026-11-15',rent:3800000});
 const a=await tryAct('invoice-preview',nov),b=await act('invoice-preview',{...nov,rent:3623456}),c=await act('invoice-preview',dec);
 return verdict(a.status>=400&&b.rent===3623456&&c.rent===3800000,{noAgreedRent:a.status,explicit:b.rent,next:c.rent});
});
await run('A08 UC37/39 · gửi lặp báo chuyển và ghi thu một phần',async({act,req,verdict})=>{
 const b={invoiceId:oldBill,amount:125000,requestId:'qa-26-report'};
 const before=await req('invoices/'+oldBill);
 const x=await act('payment-report-transfer',b,'thue'),y=await act('payment-report-transfer',b,'thue');
 const mid=await req('invoices/'+oldBill);
 const v={invoiceId:oldBill,reportId:x.id,amount:125000,method:'transfer',requestId:'qa-26-receipt'};
 const rec=await act('payment-record',v);const again=await act('payment-record',v);
 const after=await req('invoices/'+oldBill);
 return verdict(x.id===y.id&&mid.paid===before.paid&&after.paid-before.paid===125000&&rec.id===again.id,{oneReport:x.id===y.id,before:before.paid,pending:mid.paid,after:after.paid,oneReceipt:rec.id===again.id});
});
await run('A09 UC27/29/33 · nhập nhầm số khi lập hóa đơn mới',async({req,act,tryAct,finalize,verdict})=>{
 const r=await finalize(reading);const input={...nov,electricNew:1542};
 const p=await tryAct('invoice-preview',input);
 if(p.status>=400)return verdict(true,{blocked:p.body.error});
 const b=await tryAct('invoice-issue',{...input,previewToken:p.body.previewToken});
 const last=await req('readings/'+r.id);
 return verdict(b.status>=400||last.electricNew===b.body.electricNew,{confirmed:last.electricNew,invoice:b.body.electricNew,delta:(b.body.electricNew-last.electricNew)*3500,status:b.status});
});
await run('A10 UC32/33 · đổi mức khoán giữa xem trước và phát hành',async({cfg,act,tryAct,patch,verdict})=>{
 await cfg();const p=await act('invoice-preview',nov);
 await patch('settings/settings_property_01',{...fixed,waterFixedFee:49001});
 const r=await tryAct('invoice-issue',{...nov,previewToken:p.previewToken});
 return verdict(r.status===409,{before:p.total,status:r.status,message:r.body.error});
});
await run('A11 UC22/41/52 · tháng trả phòng chưa lập hóa đơn vẫn đóng được?',async({checkout,act,tryAct,issue,endBill,pay,req,verdict})=>{
 await checkout();
 const first=await issue({...endBill,...nov});
 const retry=await tryAct('invoice-preview',endBill);
 await pay(oldBill);await pay(first.id);
 const plan=await tryAct('deposit-settlement-create',{contractId,deductions:[]});
 if(plan.status>=400)return verdict(true,{blocked:plan.body.error});
 await act('deposit-settlement-respond',{id:plan.body.id,decision:'accept'},'thue');
 await act('deposit-settlement-refund',{id:plan.body.id});
 const c=await tryAct('tenancy-close',{id});
 const invoices=(await req('bootstrap',undefined,'thue')).data.invoices.filter(x=>x.roomId===roomId&&x.period===dec.period);
 return verdict(c.status>=400||invoices.length>0,{finalPeriod:first.period,agreed:'2026-12-31',rightMonth:retry.status,message:retry.body.error,closed:c.body.status,closeHttp:c.status,decBills:invoices.length});
});
await run('A12 UC27/32/33 · lập hai kỳ sau khi sửa tháng trước',async({act,tryAct,req,patch,finalize,verdict})=>{
 const r=await finalize(reading);
 await finalize({...reading,...dec,electricOld:1442,electricNew:1492,waterOld:126,waterNew:130});
 await act('reading-unlock',{id:r.id,reason});
 await patch('readings/'+r.id,{electricNew:1452});
 await act('reading-finalize',{id:r.id,confirmAnomaly:true});
 const bills=[];
 for(const b of [nov,dec]){
  const preview=await tryAct('invoice-preview',b);
  if(preview.status>=400)return verdict(true,{bills,blocked:preview.body.error});
  const v=await tryAct('invoice-issue',{...b,previewToken:preview.body.previewToken});
  if(v.status>=400)return verdict(true,{bills,blocked:v.body.error});
  bills.push([v.body.period,v.body.electricOld,v.body.electricNew,v.body.total]);
 }
 const count=bills.reduce((a,x)=>a+x[2]-x[1],0);
 return verdict(count===130,{bills,count,actual:130,delta:(count-130)*3500});
});
await run('A13 UC37/39 · đối chiếu lại chính phiếu báo chuyển khoản',async({act,req,verdict})=>{
 const b={invoiceId:oldBill,amount:125000,requestId:'qa-26-report'};
 const before=await req('invoices/'+oldBill);
 const x=await act('payment-report-transfer',b,'thue');
 const y=await act('payment-report-transfer',b,'thue');
 const mid=await req('invoices/'+oldBill);
 const v={id:x.id,amount:125000};
 const rec=await act('payment-confirm-transfer',v);const again=await act('payment-confirm-transfer',v);
 const after=await req('invoices/'+oldBill);
 return verdict(x.id===y.id&&mid.paid===before.paid&&after.paid-before.paid===125000&&rec.id===again.id&&rec.id===x.id&&rec.status==='confirmed',{oneReport:x.id===y.id,before:before.paid,pending:mid.paid,after:after.paid,oneReceipt:rec.id===again.id,same:x.id===rec.id,status:rec.status});
});
await run('A14 UC27/29/33 · chỉnh nước trên hóa đơn',async({req,tryAct,finalize,verdict})=>{
 const r=await finalize(reading);const input={...nov,waterNew:129};
 const p=await tryAct('invoice-preview',input);
 if(p.status>=400)return verdict(true,{blocked:p.body.error});
 const b=await tryAct('invoice-issue',{...input,previewToken:p.body.previewToken});
 const last=await req('readings/'+r.id);
 return verdict(b.status>=400||last.waterNew===b.body.waterNew,{confirmed:last.waterNew,invoice:b.body.waterNew,delta:(b.body.waterNew-last.waterNew)*15000,status:b.status});
});
await run('A15 UC32/52 · thứ tự ngược: hóa đơn thường đầy đủ rồi mới quyết toán',async({checkout,tryAct,issue,endBill,verdict})=>{
 await checkout();const first=await issue(dec);
 const p=await tryAct('invoice-preview',{...endBill,rent:0});
 return verdict(p.status>=400||p.body.total===0,{first:first.total,last:p.body.total,status:p.status,message:p.body.error});
});
console.log(JSON.stringify(results,null,2));
if(results.some(x=>x.status==="Error"))process.exitCode=2;
else if(results.some(x=>x.status==="Fail"))process.exitCode=1;
