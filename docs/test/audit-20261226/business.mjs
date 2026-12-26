import assert from 'node:assert/strict';
import {run,finish,prepare,close,submit,upload,nov,dec,reading,reason,oldBill,contractId,roomId} from './local.mjs';

for(const which of ['final','older']){
 await run('B01-'+which+' · UC37/41/52 · sửa giảm biên nhận sau đóng',async t=>{
  const {old,receipt}=await prepare(t);
  const p=which==='final'?receipt:old;
  const refund=await close(t);
  const bill=await t.req('invoices/'+p.invoiceId);
  assert.equal(bill.total,bill.paid);
  const r=await t.tryAct('payment-correct',{id:p.id,date:p.date,amount:p.amount-50000,reason,
   requestId:'qa-after-close',expectedTotal:bill.total,expectedPaid:bill.paid,expectedRevision:0});
  const {data}=await t.req('bootstrap'),after=data.invoices.find(x=>x.id===p.invoiceId);
  const contract=data.contracts.find(x=>x.id===contractId),room=data.rooms.find(x=>x.id===roomId);
  const tenantView=await t.req('invoices/'+p.invoiceId,undefined,'thue','GET',true);
  const due=after.total-after.paid;
  return t.verdict(r.status===409&&due===0,{response:r.status,message:r.body.error,contract:contract.status,
   room:room.status,deposit:refund.status,originalDue:0,due,tenantStatus:tenantView.status,
   tenantDue:tenantView.status===200?tenantView.body.total-tenantView.body.paid:null,
   recoveries:data.invoices.filter(i=>i.recoveryOf).length});
 });
}
await run('B02 · UC39/52 · hủy hóa đơn còn báo chuyển tiền rồi đóng',async t=>{
 await t.cfg();const first=await t.issue(nov);
 const report=await t.act('payment-report-transfer',{invoiceId:first.id,requestId:'report-qa-001'},'thue');
 const cancel=await t.tryAct('invoice-cancel',{id:first.id,reason});
 if(cancel.status===409)return t.verdict(true,{cancel:409,reason:cancel.body.error});
 assert.equal(cancel.status,200);
 await t.pay(oldBill);await t.checkout();const bill=await t.issue(t.endBill);await t.pay(bill.id);
 const plan=await t.tryAct('deposit-settlement-create',{contractId,deductions:[]});
 if(plan.status===409)return t.verdict(true,{settlement:409,reason:plan.body.error});
 assert.equal(plan.status,200);
 await t.act('deposit-settlement-respond',{id:plan.body.id,decision:'accept'},'thue');
 const refund=await t.tryAct('deposit-settlement-refund',{id:plan.body.id});
 const closed=await t.tryAct('tenancy-close',{id:contractId});
 const {data}=await t.req('bootstrap'),p=data.payments.find(x=>x.id===report.id);
 const confirm=await t.tryAct('payment-confirm-transfer',{id:report.id,reference:'QA-782123'});
 return t.verdict([refund.status,closed.status].includes(409)||p?.status==='rejected',
  {cancel:cancel.body.status,report:p?.status,amount:p?.amount,refund:refund.body.status,closed:closed.body.status,confirm:confirm.status,error:confirm.body.error});
});
await run('B03 · UC41/51/52 · bỏ qua hư hỏng có ảnh khi hoàn cọc',async t=>{
 const evidence=await upload(t.req,'attachment','chu');
 await prepare(t,{evidenceFileId:evidence.id,label:'Vỡ cửa sổ',reason,amount:270000});
 const plan=await t.tryAct('deposit-settlement-create',{contractId,deductions:[]});
 if(plan.status===409||plan.status===400)return t.verdict(true,{rejected:plan.body.error});
 assert.equal(plan.status,200);
 await t.act('deposit-settlement-respond',{id:plan.body.id,decision:'accept'},'thue');
 const refund=await t.tryAct('deposit-settlement-refund',{id:plan.body.id});
 const closed=await t.tryAct('tenancy-close',{id:contractId});
 const {data}=await t.req('bootstrap');
 const out=data.handovers.find(h=>h.contractId===contractId&&h.type==='move_out');
 const amount=out.damages[0].amount;
 return t.verdict(closed.status===409||plan.body.deductions.some(d=>d.damageId===out.damages[0].damageId),
  {handover:out.status,amount,deductions:plan.body.deductions.length,held:plan.body.depositHeld,refunded:refund.body.refundAmount,closed:closed.body.status});
});
await run('B04 · UC37/39/52 · báo chuyển trên hóa đơn chưa hủy',async t=>{
 const pending=await t.act('payment-report-transfer',{invoiceId:oldBill},'thue');
 await prepare(t);
 const plan=await t.tryAct('deposit-settlement-create',{contractId,deductions:[]});
 return t.verdict(pending.status==='pending'&&plan.status===409,{response:plan.status,message:plan.body.error});
});
await run('B05 · UC37/39 · hai báo chuyển và hai lần xác nhận từ hai cửa sổ',async t=>{
 const original=(await t.req('bootstrap')).data.payments.filter(x=>x.invoiceId===oldBill).length;
 const bill=await t.req('invoices/'+oldBill);
 const reports=await Promise.all([1,2].map(i=>t.tryAct('payment-report-transfer',{invoiceId:oldBill,requestId:'two-tabs-'+i},'thue')));
 const before=await t.req('invoices/'+oldBill);
 const p=reports.find(r=>r.status===200).body;
 const confirm=await Promise.all([1,2].map(()=>t.tryAct('payment-confirm-transfer',{id:p.id,reference:'QA-65429'})));
 const {data}=await t.req('bootstrap'),after=data.invoices.find(i=>i.id===oldBill);
 const entries=data.transactions.filter(x=>x.sourceId===p.id);
 return t.verdict(bill.paid===before.paid&&after.paid===after.total&&entries.length===1&&
  data.payments.filter(x=>x.invoiceId===oldBill).length===original+1&&entries[0].amount===bill.total-bill.paid,
  {reports:reports.map(r=>r.status),confirmed:confirm.map(r=>r.status),entries:entries.length,paidBefore:before.paid,paid:after.paid,total:bill.total});
});
await run('B06 · UC27 · bổ sung kỳ trước sau khi chốt kỳ sau',async t=>{
 const row=await t.finalize({...reading,...dec});
 const r=await t.req('readings',reading,'chu','POST',true);
 return t.verdict(r.status===409&&row.confirmed,{response:r.status,message:r.body.error});
});
await run('B07 · UC27/28/33 · có ảnh điện đã duyệt, nước vẫn chờ',async t=>{
 const sub=await submit(t.req),water=await submit(t.req,'water');
 const inbox=(await t.req('meter/submissions')).records;
 const review=await t.req('meter/submissions/'+sub.id+'/review',{decision:'approve',version:inbox.find(x=>x.id===sub.id).version,value:1442,imageChecked:true,note:reason});
 const done=await t.tryAct('reading-finalize',{id:review.reading.id,confirmAnomaly:true});
 if(done.status===409||done.status===400)return t.verdict(true,{message:done.body.error});
 assert.equal(done.status,200);
 const bill=await t.issue(nov);
 const next=await t.req('meter/submissions/'+water.id+'/review',{decision:'approve',version:inbox.find(x=>x.id===water.id).version,value:126,imageChecked:true,note:reason},'chu','POST',true);
 const {data}=await t.req('bootstrap');
 return t.verdict(next.status===200&&done.body.reviewedUtilities.includes("water"),{reviewed:done.body.reviewedUtilities,waterOld:done.body.waterOld,waterNew:done.body.waterNew,
  pending:data.meterSubmissions.find(x=>x.id===water.id)?.status,invoice:bill.status,total:bill.total,waterReview:next.status,message:next.body.error});
});
await run('B08 · UC32/33 · cùng bản xem trước, hai mã gửi',async t=>{
 await t.cfg();const p=await t.act('invoice-preview',nov);
 const rs=await Promise.all([1,2].map(i=>t.tryAct('invoice-issue',{...nov,previewToken:p.previewToken,requestId:'issue-qa-'+i})));
 const {data}=await t.req('bootstrap');
 const n=data.invoices.filter(x=>x.roomId===roomId&&x.period===nov.period&&x.status==='issued').length;
 return t.verdict(n===1&&rs.filter(r=>r.status===200).length===1&&rs.some(r=>r.status===409),{statuses:rs.map(r=>r.status),n});
});
await run('B09 · UC52 · truy thu cùng lý do, kỳ và số tiền, khác mã gửi',async t=>{
 const {bill}=await prepare(t);await close(t);
 const payload={id:bill.id,period:nov.period,amount:50000,reason,confirmed:true,dueDate:'2099-01-01'};
 const rs=await Promise.all([1,2].map(i=>t.tryAct('invoice-recover',{...payload,requestId:'retry-qa-'+i})));
 const {data}=await t.req('bootstrap',undefined,'thue');
 const docs=data.invoices.filter(x=>x.recoveryOf===bill.id);
 return t.verdict(docs.length===1&&docs[0].total===50000&&rs.some(r=>r.status===409),
  {responses:rs.map(r=>r.status),visible:docs.length,amount:docs[0]?.total});
});
await run('B10 · UC27/32 · đối chứng khi cả điện và nước đều được ghi',async t=>{
 const row=await t.finalize(reading);
 const invoice=await t.issue(nov);
 const item=invoice.items.find(x=>/nước/i.test(x.name));
 return t.verdict(row.waterNew-row.waterOld===6&&Number(item?.amount)>0,
  {waterOld:row.waterOld,waterNew:row.waterNew,waterItem:item,total:invoice.total});
});
finish();
