import test from 'node:test';
import assert from 'node:assert/strict';
import {performAction,createRecord,updateRecord,dataFor} from '../src/backend/domain.mjs';
import {billing,fixture,owner,renter,revise,scope} from './unit/fixture.mjs';

const reason='Đối chiếu lại ảnh công tơ';
const final={...billing,contractId:'c1',finalInvoice:true,rent:3500000};
const exception={finalPeriodReason:'Miễn tiền phòng và dịch vụ trong tháng 12 theo thỏa thuận',remainingChargesConfirmed:true};
function setup(agreedEndDate='2026-11-30'){
  const store=fixture();
  const act=(name,input,user=owner)=>store.transaction(()=>performAction(store,user,name,input));
  const end=()=>{
    const {moveOutId}=act('contract-end',{id:'c1',endDate:agreedEndDate,reason});
    revise(store,'handovers',moveOutId,{status:'confirmed',tenantAcceptedAt:agreedEndDate,inspectionPending:false});
  };
  return {store,act,end};
}

test('F01 · a final draft or invoice reserves the same room, tenancy and period, including against an older draft',()=>{
  const {store,act,end}=setup();
  const earlier=act('invoice-draft',billing);
  end();
  const last=act('invoice-draft',final);
  assert.throws(()=>act('invoice-issue',{id:earlier.id}),/hóa đơn cuối/i);
  act('invoice-cancel',{id:earlier.id,reason});
  act('invoice-issue',{id:last.id});
  for(const op of ['invoice-preview','invoice-draft','invoice-issue'])assert.throws(()=>act(op,billing),/hóa đơn cuối/i);
  assert.throws(()=>createRecord(store,owner,'invoices',billing),/hóa đơn cuối/i);
  assert.equal(dataFor(store,renter).invoices.filter(i=>i.status==='issued').length,1);
});
test('F01 · periodic first, final only adds remaining amounts',()=>{
  const {act,end}=setup();
  const monthly=act('invoice-issue',billing);
  end();
  const last=act('invoice-issue',{...final,rent:0});
  assert.equal(last.earlierInvoiceId,monthly.id);
  assert.equal(last.total,0);
});
test('F02 · locked readings reject overrides, including stale drafts and direct issue',()=>{
  const {store,act}=setup();
  for(const key of ['electricOld','waterOld','electricNew','waterNew']){
    for(const op of ['invoice-preview','invoice-draft','invoice-issue']){
      assert.throws(()=>act(op,{...billing,[key]:store.get('readings','m1')[key]+1}),/chỉ số.*chốt/i);
    }
  }
  const draft=act('invoice-draft',billing);
  act('reading-unlock',{id:'m1',reason});
  const changed=updateRecord(store,owner,'readings','m1',{electricNew:1532});
  act('reading-finalize',{id:'m1',expectedVersion:changed.reviewVersion,confirmAnomaly:true});
  assert.throws(()=>act('invoice-issue',{id:draft.id}),/chỉ số.*chốt/i);
  const update={id:draft.id,electricNew:1532};
  const p=act('invoice-preview',update);
  const issued=act('invoice-issue',{...update,previewToken:p.previewToken});
  assert.equal(issued.total,draft.total+35000);
  assert.throws(()=>act('invoice-adjust',{id:draft.id,reason,electricNew:1550}),/chỉ số.*chốt/i);
  assert.equal(store.get('readings','m1').electricNew,1532);
});
test('F03 · no prior-period edit, move, unlock, finalize or backfill after a later lock',()=>{
  const {store,act}=setup();
  const old=store.get('readings','m1');
  store.put('readings',{...old,id:'next',period:'2026-12',electricOld:1522,electricNew:1582,waterOld:132,waterNew:138});
  const blocked=/kỳ sau|kỳ 2026-12/i;
  assert.throws(()=>act('reading-unlock',{id:old.id,reason}),blocked);
  for(const patch of [{confirmed:false},{electricNew:1532,editReason:reason},{period:'2027-01'}]){
    assert.throws(()=>updateRecord(store,owner,'readings',old.id,patch),blocked);
  }
  assert.throws(()=>createRecord(store,owner,'readings',{...old,period:'2026-10'}),blocked);
  assert.deepEqual(store.get('readings','m1'),old);
  revise(store,'readings','m1',{confirmed:false});
  assert.throws(()=>act('reading-finalize',{id:'m1'}),blocked);
  assert.equal(store.get('readings','m1').confirmed,false);
});
test('F04 · only reviewed, explained earlier finals can be issued and the exception survives review',()=>{
  const {store,act,end}=setup('2026-12-31');end();
  for(const op of ['invoice-preview','invoice-draft','invoice-issue']){
    for(const fields of [{},{...exception,remainingChargesConfirmed:false},{...exception,finalPeriodReason:'   '}]){
      assert.throws(()=>act(op,{...final,...fields}),/lý do|xác nhận/i);
    }
  }
  const d=act('invoice-draft',{...final,...exception});
  const p=act('invoice-preview',{id:d.id});
  assert.throws(()=>act('invoice-issue',{id:d.id,previewToken:p.previewToken,finalPeriodReason:'Lý do vừa thay đổi'}),/xem lại/i);
  const bill=act('invoice-issue',{id:d.id,previewToken:p.previewToken});
  assert.equal(bill.finalPeriodReason,exception.finalPeriodReason);
  assert.equal(bill.remainingChargesConfirmed,true);
  assert.equal(bill.checkoutPeriod,'2026-12');
  assert.equal(dataFor(store,renter).invoices.find(i=>i.id===bill.id).finalPeriodReason,exception.finalPeriodReason);
  assert.throws(()=>act('invoice-issue',{...billing,period:'2026-12'}),/hóa đơn cuối/i);
});
test('F04 · a later invoice is still refused and the ordinary month needs no exception',()=>{
  const {act,end}=setup();end();
  assert.throws(()=>act('invoice-issue',{...final,period:'2026-12',...exception}),/sau tháng/);
  assert.equal(act('invoice-issue',final).period,'2026-11');
});
test('F05 · closed tenancy blocks ordinary debt and only accepts an explicit, unique, traceable recovery',()=>{
  const {store,act,end}=setup();end();
  const last=act('invoice-issue',{...final,rent:0,adjustment:-370000});
  const claim={id:last.id,period:'2026-10',amount:51000,dueDate:'2099-12-31',reason:'Chi phí vệ sinh còn thiếu',requestId:'retry-one',confirmed:true};
  assert.throws(()=>act('invoice-recover',claim),/đóng/i);
  const plan=act('deposit-settlement-create',{contractId:'c1',deductions:[]});
  act('deposit-settlement-respond',{id:plan.id,decision:'accept'},renter);
  act('deposit-settlement-refund',{id:plan.id});
  act('tenancy-close',{id:'c1'});
  const regular={...billing,period:'2026-10'};
  for(const op of ['invoice-preview','invoice-draft','invoice-issue'])assert.throws(()=>act(op,regular),/đóng|kết thúc/i);
  assert.throws(()=>act('invoice-adjust',{id:last.id,adjustment:10000,reason}),/đóng|truy thu/i);
  assert.throws(()=>act('invoice-recover',claim,renter),e=>e.status===403);
  for(const invalid of [{confirmed:false},{reason:' '},{amount:0},{amount:-1},{period:'2026-12'},{requestId:undefined}]){
    assert.throws(()=>act('invoice-recover',{...claim,...invalid}));
  }
  const rec=act('invoice-recover',claim);
  assert.equal(rec.recoveryOf,last.id);
  assert.equal(rec.total,51000);
  assert.equal(act('invoice-recover',claim).id,rec.id);
  assert.throws(()=>act('invoice-recover',{...claim,requestId:'retry-two'}),/trùng|đã có/i);
  assert.throws(()=>act('invoice-adjust',{id:rec.id,reason,adjustment:1}));
  assert.deepEqual(store.get('invoices',last.id),last);
  assert.equal(dataFor(store,renter).notifications.filter(n=>n.body.includes(claim.reason)).length,1);
  assert.ok(store.list('audits').some(a=>a.action==='invoice-recover'&&a.recordId===rec.id));
  act('payment-record',{invoiceId:rec.id,amount:rec.total,method:'cash'});
  assert.equal(store.get('invoices',rec.id).paid,rec.total);
  assert.equal(store.get('contracts','c1').status,'ended');
});

// The consent belongs to the exact proposal shown in this window.
test('UC41 · a stale acceptance or refund cannot apply to the revised proposal',()=>{
 const {act,end}=setup();end();
 act('invoice-issue',{...final,rent:0,adjustment:-370000});
 const first=act('deposit-settlement-create',{contractId:'c1',deductions:[]});
 const accept=version=>act('deposit-settlement-respond',{id:first.id,decision:'accept',expectedVersion:version},renter);
 act('deposit-settlement-respond',{id:first.id,decision:'dispute',note:reason},renter);
 const next=act('deposit-settlement-revise',{id:first.id,deductions:[]});
 assert.throws(()=>accept(first.reviewVersion??0),e=>e.status===409);
 assert.throws(()=>accept(undefined),e=>e.status===409);
 accept(next.reviewVersion);
 assert.throws(()=>act('deposit-settlement-refund',{id:first.id,expectedVersion:0}),e=>e.status===409);
 assert.equal(act('deposit-settlement-refund',{id:first.id,expectedVersion:next.reviewVersion}).status,'refunded');
});
test('UC27 · an anomaly acknowledgement never finalizes a different draft',()=>{
 const {act,store}=setup();
 const draft=act('reading-unlock',{id:'m1',reason});
 const changed=updateRecord(store,owner,'readings','m1',{electricNew:1532});
 const confirm=expectedVersion=>act('reading-finalize',{id:'m1',expectedVersion,confirmAnomaly:true});
 assert.throws(()=>confirm(draft.reviewVersion??0),e=>e.status===409);
 assert.equal(store.get('readings','m1').confirmed,false);
 assert.equal(confirm(changed.reviewVersion).electricNew,1532);
});
test('UC39/52 · unresolved report blocks cancellation and closure even with legacy cancelled bills',()=>{
 const {act,store,end}=setup();
 const monthly=act('invoice-issue',billing);
 const report=act('payment-report-transfer',{invoiceId:monthly.id},renter);
 assert.throws(()=>act('invoice-cancel',{id:monthly.id,reason}),e=>e.status===409);
 revise(store,'invoices',monthly.id,{status:'cancelled'});
 end();act('invoice-issue',{...final,rent:0,adjustment:-370000});
 const settle=()=>act('deposit-settlement-create',{contractId:'c1',deductions:[]});
 assert.throws(settle,/đối soát/);
 act('payment-reject-transfer',{id:report.id,reason});
 assert.equal(settle().status,'pending_tenant');
});
test('UC41/51 · each confirmed damage needs an allocation or a documented waiver',()=>{
 const {act,store,end}=setup();end();
 const h=store.list('handovers',owner.id).find(h=>h.type==='move_out');
 const damage={label:'Cửa sổ',damageId:'d-window',amount:270000,reason};
 revise(store,'handovers',h.id,{damages:[damage]});
 act('invoice-issue',{...final,rent:0,adjustment:-370000});
 const create=deductions=>act('deposit-settlement-create',{contractId:'c1',deductions});
 assert.throws(()=>create([]),e=>e.status===409);
 assert.throws(()=>create([{...damage,amount:0}]),/miễn/i);
 const plan=create([{...damage,amount:0,waiverReason:'Chủ trọ đồng ý miễn do hao mòn'}]);
 assert.equal(plan.deductions[0].waiverReason,'Chủ trọ đồng ý miễn do hao mòn');
 assert.equal(plan.deductionTotal,0);
});
