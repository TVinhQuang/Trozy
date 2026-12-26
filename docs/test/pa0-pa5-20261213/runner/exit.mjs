import fs from 'node:fs';
import {owner,tenant,store,raw,get,post,patch,act,group,finish} from './runlib.mjs';
const out=[];
const test=(keys,pass,detail)=>{console.log(keys,!!pass,detail);out.push({keys,pass:!!pass,detail,level:'HTTP'})};
const cid='contract_01',tid='tenant_01',day='2026-12-13',roomId='room_101';
await group('fully settled exit',async()=>{
 await patch('settings/settings_property_01',{electricMethod:'fixed',waterMethod:'fixed',electricFixedFee:0,waterFixedFee:0,effectiveFrom:'2026-12-01'});
 for(const b of store.list('invoices').filter(i=>i.tenantId===tid&&i.status==='issued'&&i.paid<i.total)){
  await act('payment-record',{invoiceId:b.id,amount:b.total-b.paid,method:'cash'});
 }
 const end=await act('contract-end',{id:cid,endDate:day,reason:'Chuyển đi theo thỏa thuận'});
 const id=end.moveOutId;await patch('handovers/'+id,{date:day,condition:'Đã kiểm tra hiện trạng, không có hư hỏng.'});
 await act('handover-confirm',{id});await act('handover-confirm',{id},tenant);
 const denied=await raw(owner,'actions/deposit-settlement-create','POST',{contractId:cid,deductions:[]});
 console.log('missing final invoice',denied.s,denied.v.error);
 const args={roomId,contractId:cid,period:'2026-12',finalInvoice:true,rent:0,serviceItems:[],note:'Chốt không phát sinh'};
 const sum=await act('invoice-preview',args);
 const zero=await act('invoice-issue',{...args,adjustment:-sum.total});
 const proposal=await act('deposit-settlement-create',{contractId:cid,deductions:[]});
 await act('deposit-settlement-respond',{id:proposal.id,decision:'accept'},tenant);
 await act('deposit-settlement-refund',{id:proposal.id});
 // Simulate a legacy paid account with the final invoice designation missing.
 store.put('invoices',{...zero,finalInvoice:false});
 const early=await raw(owner,'actions/tenancy-close','POST',{id:cid});
 const state=store.get('contracts',cid).status;
 console.log('early',early.s,early.v.error,state);
 store.put('invoices',zero);
 const close=await raw(owner,'actions/tenancy-close','POST',{id:cid});
 test('52.10',denied.s===409&&early.s===409&&state==='terminating'&&zero.total===0&&close.s===200&&store.get('contracts',cid).status==='ended',[early.s,state,zero.total,close.s,store.get('contracts',cid).status]);
 const snapshot=()=>JSON.stringify(['payments','invoices','deposits'].map(k=>store.list(k)));
 const original=snapshot(),user=await get('auth/me',tenant),person=()=>store.get('tenants',tid);
 const req=await act('privacy-submit',{fields:['phone','email','payments']},tenant);
 const inspect=()=>act('privacy-preview',{id:req.id,settled:true,neededFields:[]});
 const review=await inspect(),old=person();
 const removal=preview=>({id:req.id,confirmed:true,previewId:preview.previewId,fields:preview.decisions.filter(x=>x.eligible).map(x=>x.field)});
 console.log('eligible',review.decisions);
 const ticket=store.put('tickets',{id:'qa-after-exit',ownerId:'owner_demo',propertyId:'property_01',tenantId:tid,roomId,status:'open',title:'Kiểm tra lại hóa đơn'});
 const stale=await raw(owner,'actions/privacy-confirm','POST',removal(review));
 test('67.12',stale.s===409&&person().phone===old.phone&&person().email===old.email&&!!old.phone,[stale.s,person().phone===old.phone,person().email===old.email]);
 store.put('tickets',{...ticket,status:'closed'});
 const fresh=await inspect();
 const done=await act('privacy-confirm',removal(fresh));
 const read=await get('privacyRequests/'+req.id,tenant);
 const link=(await get('auth/me',tenant)).user.email;
 test('67.11',!person().phone&&!person().email&&old.email&&old.phone&&link===user.user.email&&snapshot()===original&&read.status===done.status&&read.decisions.some(d=>d.field==='payments'&&!d.eligible),[read.status,!person().email,!person().phone,link===user.user.email,snapshot()===original]);
});
fs.writeFileSync(new URL('./exit.json',import.meta.url),JSON.stringify(out));
await finish('exit-end');
