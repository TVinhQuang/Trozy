// Run as extra.mjs from the isolated directory prepared by prepare.py.
import fs from 'node:fs';
import {owner,other,tenant,store,raw,get,post,patch,act,login,group,finish,assert} from './runlib.mjs';
import {browser,pageFor,goto} from './browserlib.mjs';
import {analyzeUtilities} from '../../src/ai/anomalies.mjs';
const result=[];
const save=(keys,pass,detail,level='HTTP')=>{
  result.push({keys,pass:!!pass,detail,level});
  console.log(keys,!!pass,JSON.stringify(detail).slice(0,160));
};
const db=(collection,id)=>store.get(collection,id);
const list=(key,fn)=>store.list(key).filter(fn);
const tid='tenant_01',roomId='room_101',propertyId='property_01',period='2026-11';
const base={roomId,propertyId,tenantId:tid};
const a=(who,name,data)=>raw(who,'actions/'+name,'POST',data);
const screen=await pageFor(tenant);
try{
await group('unlinked tenant and invitation',async()=>{
 const email='newqa15@example.test',password='SyntheticOnly2026!';
 const person={name:'Tài khoản mẫu',phone:'0900000001',email,password,role:'tenant',consent:true};
 const register=()=>raw(null,'auth/register','POST',person);
 const first=await register(),dup=await register();
 const users=()=>store.db.prepare('SELECT verified,consented_at FROM users WHERE email=?').all(email);
 const before=await raw(null,'auth/login','POST',{email,password});
 const {token}=store.db.prepare("SELECT token FROM mail_outbox WHERE kind='verify' AND email=?").get(email);
 const verify=()=>raw(null,'auth/verify-email','POST',{token});
 const verified=await verify(),session=await login(email,password);
 const account=(await get('auth/me',session)).user;
 save('01.01 02.01 03.03',first.s===201&&users()[0].consented_at&&before.s===403&&verified.s===200&&account.role==='tenant'&&users()[0].verified===1,[first.s,before.s,verified.s,account.role,!!users()[0].consented_at]);
 save('01.05',dup.s===409&&users().length===1,[dup.s,users().length]);
 const off=await raw(session,'auth/logout','POST',{}),expired=await raw(session,'auth/me');
 save('04.01',off.s===200&&expired.s===401,[off.s,expired.s]);
 const again=await verify();
 save('02.05 02.07',again.s===200&&again.v.ok&&!again.c&&users().length===1&&users()[0].verified===1,[again.s,again.v.ok,!!again.c,users().length]);
 const second=await login(email,password),requests='auth/tenant-link-requests';
 const id='tenant_02',profile=()=>db('tenants',id),old=profile().email;
 const invite=async()=>(await act('invite-tenant',{id})).inviteCode;
 const submit=inviteCode=>raw(second,'auth/link-tenant','POST',{inviteCode});
 const decide=async decision=>post(requests,{id:(await get(requests)).requests.find(r=>r.requestedEmail===email).id,decision});
 const code=await invite(),pending=await submit(code);await decide('reject');
 const blocked=await submit(code),state=await get(requests,second),empty=(await get('bootstrap',second)).data.rooms.length;
 save('18.06',pending.v.status==='pending'&&blocked.s===400&&state.status==='rejected'&&empty===0&&profile().email===old,[pending.v.status,blocked.s,state.status,empty]);
 const fresh=await invite();await submit(fresh);await decide('approve');
 const rooms=(await get('bootstrap',second)).data.rooms.map(r=>r.id);
 save('18.03',fresh!==code&&profile().email===email&&rooms.length===1&&rooms[0]==='room_102'&&!profile().inviteCode,[fresh!==code,profile().email===email,rooms,!profile().inviteCode]);
});
await group('two original photographs',async()=>{
 const prior=list('readings',r=>r.roomId===roomId&&r.period==='2026-10')[0];
 const photo=fs.readFileSync(new URL('../../tests/fixtures/meter-synthetic.png',import.meta.url)).toString('base64');
 for (const utility of ['electric','water']){
  const f=await post('files',{...base,name:utility+'.png',type:'image/png',purpose:'meter',data:photo},tenant);
  const sub=await post('meter/submissions',{roomId,period,utility,photos:[{fileId:f.id}]},tenant);
  const key='meter/submissions/'+sub.id+'/review',input={decision:'approve',version:db('meterSubmissions',sub.id).version,value:prior[utility+'New']+(utility==='electric'?80:5),imageChecked:true,note:'Đã đối chiếu ảnh gốc và chỉ số hiển thị trên công tơ.'};
  const denied=await raw(tenant,key,'POST',input);
  const unchecked=await raw(owner,key,'POST',{...input,imageChecked:false});
  const verified=await post(key,input);
  const rows=list('readings',r=>r.roomId===roomId&&r.period===period);
  save('29.06',!!sub.id&&[403,404].includes(denied.s)&&unchecked.s>=400&&rows.length===1,[utility,denied.s,unchecked.s,rows.length]);
  save('27.08',rows[0].confirmed===(utility==='water')&&rows[0][utility+'New']===input.value,[utility,rows[0].confirmed,rows[0][utility+'New']]);
 }
});
await group('November bill, partial receipt and refund history',async()=>{
 const args={roomId,period,serviceItems:[]};
 const latest=list('readings',r=>r.roomId===roomId&&r.period===period);
 if(!latest.length){
  const prev=list('readings',r=>r.roomId===roomId&&r.period==='2026-10')[0];
  const rd=await post('readings',{...base,period,electricOld:prev.electricNew,electricNew:prev.electricNew+80,waterOld:prev.waterNew,waterNew:prev.waterNew+5});
  await act('reading-finalize',{id:rd.id,confirmAnomaly:true});
 }
 const charge=await post('charges',{...base,type:'charge',period,amount:10000,reason:'Khoản thử nháp',notes:'Chỉ dùng cho hóa đơn nháp.'});
 const temp=await act('invoice-draft',args);
 const cancelled=await act('invoice-cancel',{id:temp.id,reason:'Rút nháp trước khi phát hành'});
 const retryPreview=await act('invoice-preview',args);
 save('33.06',cancelled.status==='cancelled'&&!db('charges',charge.id).invoiceId&&retryPreview.items.some(i=>i.sourceId===charge.id||i.chargeId===charge.id||i.serviceId?.includes(charge.id)),[cancelled.status,db('charges',charge.id).status,retryPreview.items.map(i=>[i.name,i.amount,i.sourceId,i.serviceId])]);
 const draft=await act('invoice-draft',{...args,adjustment:-10000,note:'Giảm trừ khoản thử nháp'});
 const id=draft.id,bill=()=>get('invoices/'+id);
 const issued=await act('invoice-issue',{id});
 save('33.01',id===issued.id&&issued.status==='issued'&&issued.paid===0&&issued.total===3955000,[issued.status,issued.paid,issued.total,issued.items.map(i=>[i.name,i.amount])]);
 const replay=await a(owner,'invoice-issue',{id});
 save('33.05',replay.s>=400&&list('invoices',r=>r.id===id).length===1,[replay.s,list('invoices',r=>r.id===id).length]);
 const reason='PA4 agreed service adjustment';
 const next=await act('invoice-adjust',{id,adjustment:0,reason});
 save('33.02',next.total===3965000&&next.version===2&&next.versions[0].total===3955000&&next.adjustmentReason===reason,[next.total,next.version,next.versions[0].total]);
 const denied=await raw(other,'invoices/'+id+'/pdf'),notListed=!(await get('invoices',other)).records.some(r=>r.id===id);
 save('33.04',denied.s>=400&&notListed,[denied.s,notListed]);
 const pdf=await get('invoices/'+id+'/pdf',tenant);
 fs.writeFileSync(new URL('./proof.pdf',import.meta.url),pdf);
 fs.writeFileSync(new URL('./invoice-id.txt',import.meta.url),id);
 const negative=await a(owner,'invoice-adjust',{id,adjustment:-100000000,reason});
 save('33.07',negative.s>=400&&(await bill()).total===3965000,[negative.s,(await bill()).total]);
 await patch('settings/settings_property_01',{bankName:'Vietcombank',bankBin:'970436',bankOwner:'DEMO QA',bankAccount:'0000000000'});
 async function open(){
  const main=await goto(screen,'invoices');
  await main.getByRole('textbox',{name:'Tìm hóa đơn'}).fill(id);
  await main.getByRole('button',{name:'Chi tiết'}).first().click();
  return screen.getByRole('dialog');
 }
 const qr=screen.waitForRequest(q=>q.url().startsWith('https://img.vietqr.io/image/'),{timeout:6500}).catch(()=>null);
 const d=await open(),rq=await qr;
 await screen.waitForTimeout(240);
 const initialText=await d.innerText(),compact=initialText.replace(/[.\s]/g,'');
 const params=rq&&new URL(rq.url()).searchParams;
 console.log('QR local',initialText.slice(-620));
 save('39.06',params?.get('amount')==='3965000'&&compact.includes('3965000'),[params?.get('amount'),compact.includes('3965000')],'Chrome');
 save('39.02',/không.*(QR|ảnh)|chưa.*QR/i.test(initialText)&&compact.includes('0000000000')&&compact.includes('3965000')&&initialText.includes(params?.get('addInfo')),[initialText.slice(-400)],'Chrome');
 const request={invoiceId:id,amount:800000,reference:'PA5 demo',requestId:'qa15-report'};
 const [r1,r2]=await Promise.all([act('payment-report-transfer',request,tenant),act('payment-report-transfer',request,tenant)]);
 const before=await bill(),own=await get('payments/'+r1.id),pending=list('payments',r=>r.invoiceId===id&&r.status==='pending');
 save('37.06 39.07',before.paid===0&&own.status==='pending'&&pending.length===1,[before.paid,own.status,pending.length]);
 const deniedPay=await a(other,'payment-confirm-transfer',{id:r1.id});
 save('37.04',deniedPay.s>=400&&db('payments',r1.id).status==='pending',[deniedPay.s,db('payments',r1.id).status]);
 const stale=await a(owner,'payment-confirm-transfer',{id:r1.id,expectedBalance:3955000});
 save('37.08',stale.s===409&&db('payments',r1.id).status==='pending',[stale.s,db('payments',r1.id).status]);
 const confirm=()=>act('payment-confirm-transfer',{id:r1.id,expectedBalance:3965000});
 const [once,twice]=await Promise.all([confirm(),confirm()]);
 const income=list('transactions',r=>r.sourceId===once.id&&r.type==='income');
 const partial=await bill();
 save('37.05 39.05',r1.id===r2.id&&once.id===twice.id&&income.length===1&&income[0].amount===800000&&partial.paid===800000,[r1.id===r2.id,once.id===twice.id,income.length,income[0]?.amount,partial.paid]);
 save('37.02',partial.total-partial.paid===3165000&&partial.paid===800000,[partial.total-partial.paid,partial.paid]);
 const second='HD-10-101',otherBill=await get('invoices/'+second);
 const reject=await act('payment-report-transfer',{invoiceId:second,amount:10000,requestId:'qa15-refusal'},tenant);
 const no=await act('payment-reject-transfer',{id:reject.id,reason:'Không có chứng từ đối chiếu mẫu'});
 save('37.07',no.status==='rejected'&&(await get('invoices/'+second)).paid===otherBill.paid,[no.status,(await get('invoices/'+second)).paid===otherBill.paid]);
 const full=await act('payment-report-transfer',{invoiceId:id,amount:3165000,requestId:'qa15-full'},tenant);
 const end=await act('payment-confirm-transfer',{id:full.id,reference:'QA full payment'});
 const settled=await bill(),receipt=await get('payments/'+end.id+'/pdf',tenant);
 save('37.01',settled.paid===settled.total&&receipt.subarray(0,4).toString()==='%PDF',[settled.paid,settled.total,receipt.subarray(0,4).toString()]);
 const final=await open(),newReport=await a(tenant,'payment-report-transfer',{invoiceId:id,amount:1000,requestId:'qa15-extra'});
 save('39.08',settled.total===settled.paid&&newReport.s>=400&&!await final.locator('.transfer-box').count(),[newReport.s,await final.locator('.transfer-box').count()],'Chrome + HTTP');
 const cash=await act('payment-record',{invoiceId:second,amount:78000,method:'cash',requestId:'qa15-cash'});
 const ownHistory=(await get('bootstrap',tenant)).data;
 save('39.03',ownHistory.payments.some(r=>r.id===cash.id&&r.amount===78000&&r.method==='cash'),[cash.amount,cash.method]);
 const otherPdf=await raw(tenant,'invoices/HD-10-102/pdf');
 save('39.04',otherPdf.s>=400&&ownHistory.invoices.every(r=>r.roomId===roomId),[otherPdf.s,ownHistory.invoices.length]);
 const remaining=otherBill.total-otherBill.paid-cash.amount;
 const over=await act('payment-report-transfer',{invoiceId:second,amount:remaining+12000,requestId:'qa15-over'},tenant);
 const paid=await act('payment-confirm-transfer',{id:over.id});
 save('37.03',paid.appliedAmount===remaining&&paid.creditAmount===12000,[paid.appliedAmount,remaining,paid.creditAmount]);
});
await group('full months and parking',async()=>{
 const site='settings_property_01';
 await patch('settings/'+site,{electricMethod:'fixed',waterMethod:'fixed',electricFixedFee:0,waterFixedFee:0,effectiveFrom:'2026-12-01'});
 const preview=month=>act('invoice-preview',{roomId,period:month});
 const car=await post('vehicles',{...base,type:'Xe máy',plate:'QATEST 151',fee:38000},tenant);
 const dec='2026-12',jan='2027-01';
 const count=x=>x.items.filter(i=>i.serviceId==='vehicle:'+car.id).length;
 const pending=await preview(dec);
 await patch('vehicles/'+car.id,{status:'active',fee:38000});
 const current=await preview(dec),upcoming=await preview(jan);
 await patch('vehicles/'+car.id,{status:'inactive'});
 const after=await preview(dec),later=await preview(jan);
 save('60.03 60.06',count(pending)===0&&count(current)===1&&count(after)===1&&count(later)===0&&current.total-pending.total===38000&&current.total===after.total&&upcoming.total-later.total===38000,[count(pending),count(current),count(after),count(later),current.total-pending.total,upcoming.total-later.total]);
});
await group('spike',async()=>{
 let e=210,w=350;
 const readings=[60,62,62,120].map((n,i)=>{const days=[30,31,31,30][i];return {roomId,propertyId,period:'2026-0'+(i+6),confirmed:true,electricOld:e,electricNew:e+=n,waterOld:w,waterNew:w+=days}});
 const res=analyzeUtilities({data:{rooms:[{id:roomId,code:'101',propertyId}],readings,settings:[{propertyId,anomalyThreshold:50}]}});
 const spike=res.alerts.find(a=>a.utility==='electric');
 save('70.01',spike?.baseline===60&&spike.currentUsage===120&&spike.changePercent===100&&!res.alerts.some(a=>a.utility==='water'),[spike?.baseline,spike?.currentUsage,spike?.changePercent,res.alerts.length],'domain');
});
}finally{
 fs.writeFileSync(new URL('./extra.json',import.meta.url),JSON.stringify(result,null,2));
 await globalThis.flushChrome();await browser.close();await finish('extra-end');
}
