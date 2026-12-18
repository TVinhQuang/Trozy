import { it, expect } from 'vitest';
import { fixture, owner, scope, billing } from './fixture.mjs';
import { createRecord, updateRecord, deleteRecord, performAction } from '../../src/backend/domain.mjs';
import { answerQuestion } from '../../src/ai/copilot-engine.mjs';

const fee = {...billing, ...scope, type:'charge', amount:60000, reason:'Thay vòi nước', requestId:'fee-1'};
const expense = {propertyId:'p1',type:'expense',amount:450000,date:'2026-11-02',category:'Vật tư',description:'Ống nước'};
const deposit = {contractId:'c1',type:'receipt',amount:1000000,note:'Nhận cọc',requestId:'receipt-1'};

it.each([{amount:170000}, {reason:'Nguồn phí thay đổi'}])('UC33 · chặn phát hành khi phụ phí đổi %j', change => {
  const store=fixture();
  const charge=createRecord(store,owner,'charges',fee);
  const act=(name,body)=>performAction(store,owner,'invoice-'+name,body);
  const {id}=act('draft',billing);
  const reviewed=act('preview',{...billing,id});
  updateRecord(store,owner,'charges',charge.id,change);
  const send=previewToken=>act('issue',{...billing,id,previewToken});
  expect(()=>send(reviewed.previewToken)).toThrow(/xem lại/);
  expect(store.get('invoices',id).status).toBe('draft');
  expect(store.list('notifications')).toHaveLength(0);
  const next=act('preview',{...billing,id});
  expect(next.previewToken).not.toEqual(reviewed.previewToken);
  expect(send(next.previewToken).total).toBe(3870000+(change.amount??60000));
});

it('UC30 · thử lại phụ phí trả bản gốc, mã mới cho phép khoản khác',()=>{
  const s=fixture(),create=body=>createRecord(s,owner,'charges',body);
  expect(create(fee).id).toBe(create(fee).id);
  expect(()=>create({...fee,amount:70000})).toThrow(/nội dung khác/);
  create({...fee,reason:'Thay đèn điện',requestId:'fee-2'});
  expect(s.list('charges')).toHaveLength(2);
});

it.each(['receipt','refund','deduction'])('UC40 · gửi lại %s chỉ ghi một bút toán', type=>{
  const s=fixture(),record=input=>performAction(s,owner,'deposit-record',input);
  record(deposit);
  const input={...deposit,type,amount:50000,requestId:'retry-me'};
  expect(record(input).id).toBe(record(input).id);
  expect(s.list('deposits')).toHaveLength(2);
  expect(()=>record({...input,amount:60000})).toThrow(/nội dung khác/);
});

it.each(['edit','delete'])('UC42 · phiên cũ không được %s sau khi sửa số tiền',op=>{
  const s=fixture(),row=createRecord(s,owner,'transactions',expense);
  const expectedVersion=row.version??1;
  const edit=body=>updateRecord(s,owner,'transactions',row.id,body);
  const updated=edit({expectedVersion,amount:525000});
  expect(()=>op==='edit'?edit({...expense,expectedVersion}):deleteRecord(s,owner,'transactions',row.id,{expectedVersion})).toThrow(/đã thay đổi/);
  expect(s.get('transactions',row.id).amount).toBe(525000);
  expect(updated.version).toBe(2);
  deleteRecord(s,owner,'transactions',row.id,{expectedVersion:2});
  expect(s.list('transactions')).toHaveLength(0);
});

it('UC73 · không soạn nhắc nợ nếu kỳ được hỏi không còn khoản phải trả',async()=>{
  const r=await answerQuestion({user:owner,input:{question:'Soạn nhắc nợ tháng 11/2026'},data:{invoices:[]}});
  expect(r.draft).toBeUndefined();
  expect(r.answer).toMatch(/không còn|không có/i);
});

it('UC53 · nháp công nợ không gửi nếu hóa đơn vừa được thanh toán',()=>{
  const s=fixture();
  const invoice=performAction(s,owner,'invoice-issue',billing);
  const notice={propertyId:'p1',scope:'rooms',roomIds:['r1'],kind:'invoice',title:'Nhắc nợ',body:'Mời bạn kiểm tra',debtItems:[{id:invoice.id,balance:invoice.total}]};
  const send=changes=>performAction(s,owner,'notification-send',{...notice,...changes});
  expect(()=>send({scope:'all'})).toThrow(/phòng/);
  performAction(s,owner,'payment-record',{invoiceId:invoice.id,amount:invoice.total,method:'cash'});
  expect(()=>send({})).toThrow(/công nợ/i);
});

function collision(fn) {
  try { fn(); } catch (error) {
    expect(error.status).toBe(409);
    expect(error.duplicateToken).toMatch(/^[a-f0-9]{64}$/);
    return error.duplicateToken;
  }
  throw Error('Không cảnh báo giao dịch lặp');
}
it.each(['charges','transactions','deposit-record','payment-record','payment-refund'])('Chặn mở lại biểu mẫu %s, yêu cầu xác nhận mới trên mỗi bản trùng',kind=>{
  const s=fixture(), invoice=performAction(s,owner,'invoice-issue',billing);
  const details={invoiceId:invoice.id,amount:50000,method:'cash',note:'Điều chỉnh thu'};
  if(kind==='payment-refund')performAction(s,owner,'payment-record',{...details,amount:300000});
  const values=kind==='charges'?{...fee,period:'2026-12'}:kind==='transactions'?expense:kind==='deposit-record'?deposit:details;
  const write=(id,extra={})=>s.transaction(()=>{
    const data={...values,requestId:id,...extra};
    return kind.includes('-')?performAction(s,owner,kind,data):createRecord(s,owner,kind,data);
  });
  const first=write('first-key');
  expect(write('first-key')).toEqual(first);
  const before=JSON.stringify(['payments','invoices','charges','transactions','deposits','audits'].map(k=>s.list(k)));
  const duplicateToken=collision(()=>write('second-key'));
  collision(()=>write('third-key',{duplicateToken}));
  expect(before).toEqual(JSON.stringify(['payments','invoices','charges','transactions','deposits','audits'].map(k=>s.list(k))));
  const second=write('second-key',{duplicateToken});
  expect(second).not.toEqual(first);
  expect(write('second-key')).toEqual(second);
  expect(collision(()=>write('fourth-key',{duplicateToken}))).not.toBe(duplicateToken);
});
it('Xác nhận chuyển khoản sau ghi thu tay không thể ghi hai lần cùng khoản',()=>{
  const s=fixture(), invoice=performAction(s,owner,'invoice-issue',billing);
  const receipt={invoiceId:invoice.id,amount:50000,method:'transfer'};
  performAction(s,owner,'payment-record',receipt);
  s.put('payments',{...scope,id:'pending',...receipt,kind:'transfer_report',status:'pending',appliedAmount:0,date:s.list('payments')[0].date});
  collision(()=>performAction(s,owner,'payment-confirm-transfer',{id:'pending',reference:'FT0912'}));
  expect(s.get('payments','pending').status).toBe('pending');
  expect(s.get('invoices',invoice.id).paid).toBe(50000);
});
it('Số tham chiếu đã ghi nhận không được ghi lần nữa dù đổi ngày và số tiền',()=>{
  const s=fixture(), invoice=performAction(s,owner,'invoice-issue',billing);
  const pay=(extra={})=>performAction(s,owner,'payment-record',{invoiceId:invoice.id,amount:50000,method:'transfer',reference:'FT 1234',...extra});
  pay();
  expect(()=>pay({date:'2026-12-11',reference:'ft1234',amount:52000})).toThrow(/tham chiếu/);
  expect(s.list('transactions')).toHaveLength(1);
});
it('Chặn lặp khi dùng và hoàn tiền dư qua tên API khác, kể cả nhiều nguồn',()=>{
  const s=fixture(), invoice=performAction(s,owner,'invoice-issue',billing);
  for(const id of ['a','b'])s.put('payments',{...scope,id,kind:'receipt',creditAmount:200000,amount:200000,invoiceId:'prior'});
  const apply={invoiceId:invoice.id,amount:50000,requestId:'apply-one'};
  performAction(s,owner,'credit-apply',apply);
  collision(()=>performAction(s,owner,'payment-apply-credit',{...apply,requestId:'apply-two'}));
  const back={tenantId:'t1',amount:170000,note:'Trả tiền dư'};
  expect(performAction(s,owner,'credit-refund',back).entries.length).toBe(2);
  collision(()=>performAction(s,owner,'payment-refund',back));
  expect(s.list('transactions')).toHaveLength(2);
});
