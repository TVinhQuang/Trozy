import assert from 'node:assert/strict';
import {scenario as test,run} from './harness.mjs';
import {O,T,roomId,propertyId,invoiceId,id,btn,dlg,click,fill,save,snap,check,configure,act} from './browser-helpers.mjs';

const nov={roomId,period:'2026-11'},dec={roomId,period:'2026-12'};
const final={...dec,contractId:id,finalInvoice:true,rent:3500000};
const reason='Hai bên đối chiếu lại chỉ số';
const first={...nov,propertyId,electricOld:1362,electricNew:1442,waterOld:120,waterNew:126};
async function checkout(call){
  await configure(call);
  const date='2026-12-31';
  const {moveOutId}=await call(...act('contract-end',{id,endDate:date,reason}));
  await call('handovers/'+moveOutId,{date,condition:'Đối chiếu đầy đủ tài sản'},O,200,'PATCH');
  for(const role of [O,T])await call(...act('handover-confirm',{id:moveOutId},role));
}
async function finalize(call,data){
  const row=await call('readings',data,O,201);
  return call(...act('reading-finalize',{id:row.id,confirmAnomaly:true}));
}
async function focus(p,key){
  await p.getByRole('textbox',{name:'Tìm hóa đơn'}).fill(key);
}
async function create(p,period){
  await click(p,'Lập hóa đơn');
  const dialog=dlg(p);
  await dialog.locator('select').first().selectOption(roomId);
  await dialog.locator('input[type=month]').fill(period);
  return dialog;
}
const preview=p=>save(p,()=>click(dlg(p),'Kiểm tra & xem trước'),'actions/invoice-preview');
const issue=p=>save(p,()=>click(dlg(p),'Xác nhận phát hành'),'actions/invoice-issue');
const shot=async(p,name)=>{
  if(process.env.TROZY_FINANCE_SHOTS)await p.screenshot({path:process.env.TROZY_FINANCE_SHOTS+'/'+name+'.png',animations:'disabled'});
};
test(32,'F01 · chặn hóa đơn thường sau hóa đơn cuối',async({page,call})=>{
  await checkout(call);
  await call(...act('invoice-issue',final));
  const p=await page(O,'invoices'),d=await create(p,dec.period);
  await d.getByText(/Đã có hóa đơn cuối/).waitFor();
  for(const label of ['Kiểm tra & xem trước','Lưu nháp'])assert.ok(await btn(d,label).isDisabled());
  assert.equal((await snap(call,T)).invoices.filter(x=>x.roomId===roomId&&x.period===dec.period).length,1);
});
test(33,'F02 · đồng bộ nháp và khóa chỉ số đầu vào ở hóa đơn',async({page,call})=>{
  const reading=await finalize(call,first);
  const draft=await call(...act('invoice-draft',nov));
  await call(...act('reading-unlock',{id:reading.id,reason}));
  const changed=await call('readings/'+reading.id,{electricNew:1452},O,200,'PATCH');
  await call(...act('reading-finalize',{id:reading.id,expectedVersion:changed.reviewVersion,confirmAnomaly:true}));
  const p=await page(O,'invoices');
  await focus(p,draft.id);await click(p,'Sửa / phát hành');
  const d=dlg(p);
  assert.ok(await btn(d,'Kiểm tra & xem trước').isDisabled());
  await click(d,'Dùng chỉ số đã chốt');
  for(const label of [/Điện mới/,/Điện cũ/,/Nước mới/,/Nước cũ/])assert.ok(await d.getByLabel(label).evaluate(e=>e.readOnly));
  const review=await preview(p);assert.equal(review.total,draft.total+35000);
  const issued=await issue(p);assert.equal(issued.electricNew,1452);
  assert.equal((await check(call,'invoices',issued.id,T)).total,4135000);
});
test(27,'F03 · từ chối mở khóa ngay trước khi sửa',async({page,call})=>{
  const reading=await finalize(call,first);
  await finalize(call,{...first,...dec,electricOld:1442,electricNew:1492,waterOld:126,waterNew:130});
  const p=await page(O,'readings');
  const row=p.getByRole('row').filter({hasText:'2026-11'}).filter({hasText:'101'}).first();
  await click(row,'Mở khóa');
  await p.getByText(/Kỳ 2026-12 đã chốt/).first().waitFor();
  assert.equal(await p.getByRole('dialog').count(),0);
  const actual=await check(call,'readings',reading.id);
  assert.equal(actual.confirmed,true);assert.equal(actual.electricNew,1442);
});
test(52,'F04 · mặc định tháng trả phòng, bắt buộc giải trình nếu chọn tháng sớm',async({page,call})=>{
  await checkout(call);
  const p=await page(O,'invoices'),d=await create(p,nov.period);
  await d.getByRole('checkbox',{name:/Hóa đơn cuối/}).check();
  const period=d.locator('input[type=month]');
  assert.equal(await period.inputValue(),dec.period);
  await period.fill(nov.period);
  await d.getByLabel(/Tiền thuê cuối/).fill('3500000');
  const reason='Hai bên miễn toàn bộ các khoản còn lại tháng 12';
  const next=btn(d,'Kiểm tra & xem trước');
  assert.ok(await next.isDisabled());
  await d.getByLabel(/Lý do lập hóa đơn cuối/).fill(reason);
  assert.ok(await next.isDisabled());
  await d.getByRole('checkbox',{name:/Tôi đã đối chiếu/}).check();
  await shot(p,'exception');
  await preview(p);const bill=await issue(p);
  assert.equal((await check(call,'invoices',bill.id,T)).finalPeriodReason,reason);
});
test(52,'F05 · lập, gửi và đối chiếu phiếu truy thu riêng sau đóng',async({page,call})=>{
  await checkout(call);
  const bill=await call(...act('invoice-issue',final));
  for(const key of [invoiceId,bill.id]){
    const inv=await check(call,'invoices',key);
    await call(...act('payment-record',{invoiceId:key,amount:inv.total-inv.paid,method:'cash'}));
  }
  const plan=await call(...act('deposit-settlement-create',{contractId:id,deductions:[]}));
  await call(...act('deposit-settlement-respond',{id:plan.id,decision:'accept'},T));
  await call(...act('deposit-settlement-refund',{id:plan.id}));
  await call(...act('tenancy-close',{id}));
  const p=await page(O,'invoices');await focus(p,bill.id);await click(p,'Chi tiết');
  await click(dlg(p),'Truy thu');
  const d=dlg(p);
  const reason='Bổ sung chi phí vệ sinh bỏ sót tháng 10';
  await fill(d,{period:'2026-10',amount:'56000',dueDate:'2099-01-01',reason});
  await click(d,'Xem lại khoản truy thu');
  await btn(d,'Xác nhận truy thu').waitFor();
  await shot(p,'recovery');
  const rec=await save(p,()=>click(d,'Xác nhận truy thu'),'actions/invoice-recover');
  assert.equal(rec.recoveryOf,bill.id);
  const tenant=await page(T,'invoices');
  await tenant.setViewportSize({width:390,height:844});
  await focus(tenant,rec.id);await click(tenant,'Chi tiết');
  await dlg(tenant).getByText(new RegExp(reason)).first().waitFor();
  assert.ok(await tenant.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await shot(tenant,'tenant');
  const data=await snap(call,T);
  assert.equal(data.notifications.filter(n=>n.body.includes(reason)).length,1);
  assert.equal(data.invoices.find(i=>i.id===bill.id).paid,bill.total);
  assert.equal(data.contracts.find(c=>c.id===id).status,'ended');
});
await run('billing-integrity');
