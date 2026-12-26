import {it,expect} from 'vitest';
import {performAction,updateRecord} from '../../src/backend/domain.mjs';
import {invoiceDocument} from '../../src/backend/business-documents.mjs';
import {fixture,owner,renter,revise,scope,billing} from './fixture.mjs';

function setup(date='2026-11-30'){
  const store=fixture();
  const act=(name,input,user=owner)=>performAction(store,user,name,input);
  const end=()=>{
    const {moveOutId}=act('contract-end',{id:'c1',endDate:date,reason:'Hết thời hạn thuê'});
    revise(store,'handovers',moveOutId,{status:'confirmed',tenantAcceptedAt:date});
  };
  return {store,act,end};
}
const final={...billing,finalInvoice:true,rent:3500000};
it('UC52 · nháp cuối mở lại vẫn trừ phòng, xe, điện và nước đã lập hóa đơn',()=>{
  const {store,act,end}=setup();
  store.put('vehicles',{...scope,id:'v',status:'active',fee:90000,plate:'QA-101'});
  const regular=act('invoice-issue',billing);
  expect(regular.serviceFee).toBe(90000);
  end();
  const draft=act('invoice-draft',final);
  expect(draft.total).toBe(0);
  const review=act('invoice-preview',{id:draft.id});
  expect(review.total).toBe(0);
  const last=act('invoice-issue',{id:draft.id,previewToken:review.previewToken});
  expect(last).toMatchObject({total:0,rent:0,earlierInvoiceId:regular.id});
  expect(()=>act('invoice-draft',billing)).toThrow(/hóa đơn cuối/);
});
it('UC52 · tổng tiền thuê đã thỏa thuận được trừ phần ghi nhận trước đó đúng một lần',()=>{
  const {act,end}=setup();
  act('invoice-issue',{...billing,rent:3000000});
  end();
  const draft=act('invoice-draft',final);
  expect(draft.rent).toBe(500000);
  expect(act('invoice-issue',{id:draft.id}).total).toBe(500000);
});
it('UC27 · khóa kỳ cũ khi kỳ sau đã chốt, cả khi cập nhật trực tiếp',()=>{
  const {store,act}=setup();
  store.put('readings',{...store.get('readings','m1'),id:'m2',period:'2026-12'});
  expect(()=>act('reading-unlock',{id:'m1',reason:'Kiểm tra lại'})).toThrow(/2026-12/);
  expect(()=>updateRecord(store,owner,'readings','m1',{confirmed:false})).toThrow(/2026-12/);
  expect(store.get('readings','m1').confirmed).toBe(true);
});
it('UC32 · dùng số và đơn giá đã cấu hình, không nhận thay đổi giá trong nháp',()=>{
  const {store,act}=setup();
  const d=act('invoice-draft',billing);
  expect(()=>act('invoice-preview',{id:d.id,electricRate:1})).toThrow(/Đơn giá/);
  revise(store,'readings','m1',{electricNew:1532});
  expect(()=>act('invoice-issue',{id:d.id})).toThrow(/đã chốt/);
  expect(act('invoice-issue',{id:d.id,electricNew:1532}).total).toBe(d.total+35000);
});
it('UC52 · ngoại lệ phải lưu lý do trên bản in và kiểm tra lại nếu thay đổi',()=>{
  const {store,act,end}=setup('2026-12-31');end();
  const finalPeriodReason='Miễn toàn bộ tháng cuối';
  expect(()=>act('invoice-draft',final)).toThrow(/lý do/i);
  expect(()=>act('invoice-issue',{...final,finalPeriodReason})).toThrow(/xác nhận/);
  const d=act('invoice-draft',{...final,finalPeriodReason,remainingChargesConfirmed:true});
  expect(()=>act('invoice-issue',{id:d.id,finalPeriodReason:'Đã thay đổi thỏa thuận'})).toThrow(/xác nhận/i);
  const bill=act('invoice-issue',{id:d.id});
  expect(JSON.stringify(invoiceDocument(store,renter,bill.id))).toContain(finalPeriodReason);
});
it('UC52 · khóa hợp đồng cũ, giữ phiếu truy thu và chống gửi lại',()=>{
  const {store,act,end}=setup();end();
  const bill=act('invoice-issue',{...final,rent:0,adjustment:-370000});
  revise(store,'contracts','c1',{status:'ended'});
  expect(()=>act('invoice-issue',billing)).toThrow(/đã đóng/);
  const input={id:bill.id,amount:70000,period:'2026-10',dueDate:'2099-11-30',reason:'Phí gửi xe tháng 10',confirmed:true,requestId:'request-123'};
  expect(()=>act('invoice-recover',input,renter)).toThrow(/chủ trọ/);
  const r=act('invoice-recover',input);
  expect(r).toMatchObject({recoveryOf:bill.id,total:70000,roomCode:'101'});
  expect(act('invoice-recover',input).id).toBe(r.id);
  expect(()=>act('invoice-recover',{...input,requestId:'new-key'})).toThrow(/Đã có/);
  expect(JSON.stringify(invoiceDocument(store,renter,r.id))).toContain('Phiếu truy thu');
  expect(store.list('audits').filter(x=>x.action==='invoice-recover')).toHaveLength(1);
  expect(store.list('notifications').some(x=>x.tenantId==='t1'&&x.body.includes(input.reason))).toBe(true);
  act('invoice-cancel',{id:r.id,reason:'Thu nhầm khoản phí'});
  expect(store.list('notifications').filter(x=>x.body.includes(r.id)&&x.body.includes('Thu nhầm khoản phí'))).toHaveLength(1);
});

it('UC27 · phiếu truy thu không dùng công tơ nên không khóa kỳ của lượt thuê khác',()=>{
  const {store,act}=setup();
  store.put('invoices',{...scope,id:'tt',tenantId:'old',contractId:'old-lease',period:billing.period,
    recoveryOf:'previous-final',status:'issued',total:10000,paid:0});
  expect(act('reading-unlock',{id:'m1',reason:'Đối chiếu lại số điện'}).confirmed).toBe(false);
  const changed=updateRecord(store,owner,'readings','m1',{electricNew:1532});
  expect(act('reading-finalize',{id:'m1',expectedVersion:changed.reviewVersion,confirmAnomaly:true}).confirmed).toBe(true);
});
