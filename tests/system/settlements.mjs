import {scenario as test,run} from './harness.mjs';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {O,T,roomId,propertyId,invoiceId,id,btn,dlg,field,click,fill,save,check,snap,configure,png,send,transfer,act} from './browser-helpers.mjs';

const bill=async(call)=>{
  await configure(call);
  const draft=await call(...act('invoice-draft',{roomId,period:'2026-11'}));
  await call(...act('invoice-issue',{id:draft.id}));
  return draft.id;
};
const focusInvoice=async(p,key)=>p.getByRole('textbox',{name:'Tìm hóa đơn'}).fill(key);
const byText=(p,name)=>p.getByRole('row').filter({hasText:name}).first();
test(12,'Đổi trạng thái bảo trì khi đang cho thuê vẫn giữ người ở',async({page,call})=>{
  const p=await page(O,'rooms');
  await p.getByRole('tab',{name:'Xem từng phòng'}).click();await p.getByLabel('Tìm phòng').fill('101');
  await click(p,'Thông tin phòng');await click(dlg(p),'Chỉnh sửa phòng');
  await field(dlg(p),'maintenanceDuringStay').check();
  await save(p,()=>click(dlg(p),'Lưu thông tin'),'rooms/'+roomId);
  const r=await check(call,'rooms',roomId);
  assert.ok(r.maintenanceDuringStay);assert.equal(r.status,'occupied');
  assert.equal((await check(call,'tenants','tenant_01')).roomId,roomId);
});
test(23,'Nhắc hết hạn không mở hộp đồng ý thay người thuê',async({page,call})=>{
  const p=await page(O,'contracts');
  await p.clock.setFixedTime(new Date('2027-06-29T09:00:00+07:00'));await p.reload();
  await p.getByRole('button',{name:/Phòng 101 ·/}).first().click();
  await click(dlg(p),'Nhắc người thuê');await btn(p,'Gửi nhắc hạn').waitFor();
  assert.equal(await p.locator('[role=dialog]').count(),1);
  const prev=await check(call,'contracts',id);
  await save(p,()=>click(dlg(p),'Gửi nhắc hạn'),'actions/notification-send');
  assert.equal((await check(call,'contracts',id)).acceptedAt,prev.acceptedAt);
  assert.ok((await snap(call,T)).notifications.some(n=>n.title==='Hợp đồng sắp hết hạn'));
});
for(const [title,date] of [['Đề nghị gia hạn','2027-12-30'],['Đề nghị trả phòng','2026-12-29']]){
  test(25,title+' và rút đề nghị',async({page,call})=>{
    const p=await page(T,'contracts');
    await click(p,'Chi tiết');await click(dlg(p),title);
    await fill(dlg(p),{date,body:title+' theo thỏa thuận'});
    const t=await send(p,'tickets');await dlg(p).waitFor({state:'hidden'});
    assert.equal(t.contractId,id);await click(p,'Chi tiết');
    await save(p,()=>click(dlg(p),'Rút đề nghị'),'actions/contract-request-cancel');
    assert.notEqual((await check(call,'tickets',t.id)).status,'open');
    assert.equal((await check(call,'contracts',id)).status,'active');
  });
}
test(21,'Gia hạn rồi đọc đúng phiên bản mới ở tài khoản thuê',async({page,call})=>{
  const p=await page(O,'contracts');
  await click(byText(p,'Nguyễn Hoàng Nam'),'Gia hạn / lập phụ lục');
  await fill(dlg(p),{endDate:'2027-12-31',effectiveDate:'2026-12-13',terms:'Giá thuê giữ nguyên trong thời gian gia hạn'});
  await send(p,'actions/contract-renew',200);
  const t=await page(T,'contracts');
  await click(t,'Đã đọc / đồng ý');
  await save(t,()=>click(dlg(t),'Đã đọc và đồng ý'),'actions/contract-accept');
  const c=await check(call,'contracts',id,T);
  assert.equal(c.version,2);assert.equal(c.endDate,'2027-12-31');
});
test(33,'Huỷ hóa đơn không có thanh toán, lưu lý do',async({page,call})=>{
  const key=await bill(call),p=await page(O,'invoices');
  await focusInvoice(p,key);await click(p,'Chi tiết');await click(dlg(p),'Huỷ hóa đơn');
  await fill(dlg(p),{reason:'Cần kiểm tra lại chi phí điện nước'});
  await send(p,'actions/invoice-cancel',200);
  assert.equal((await check(call,'invoices',key)).status,'cancelled');
});
for(const mode of ['fromBill','fromCredit','return']){
  test(37,'Số dư sau khi ghi thu vượt hóa đơn '+mode,async({page,call})=>{
    const key=await bill(call),p=await page(O,'invoices');
    await focusInvoice(p,invoiceId);await click(p,'Ghi thu');
    await fill(dlg(p),{amount:'2287500',method:'cash',note:'Tiền mẫu cho hai kỳ'});
    await send(p,'actions/payment-record',200);await dlg(p).waitFor({state:'hidden'});
    assert.equal((await snap(call,T)).credits[0].balance,250000);
    if(mode==='fromBill'){
      await focusInvoice(p,key);await click(p,'Chi tiết');await click(dlg(p),'Dùng tiền trả dư');
      await fill(dlg(p),{amount:'50000',note:'Bù trừ tháng 11'});await send(p,'actions/payment-apply-credit',200);
    }else{
      const q=await page(O,'payments');
      if(mode==='return'){
        await click(q,'Hoàn số dư');await fill(dlg(q),{amount:'50000',note:'Hoàn theo thỏa thuận'});
        await send(q,'actions/payment-refund',200);
      }else{
        await click(q,'Áp dụng vào hóa đơn');
        await dlg(q).getByRole('combobox').selectOption(key);await fill(dlg(q),{amount:'50000'});
        await send(q,'actions/payment-apply-credit',200);
      }
    }
    assert.equal((await snap(call,T)).credits[0].balance,200000);
    assert.equal((await check(call,'invoices',key,T)).paid,mode==='return'?0:50000);
  });
}
test(42,'Đối chiếu lại thu gốc ngay trong sổ thu chi',async({page,call})=>{
  await call(...act('payment-record',{invoiceId,amount:56000,method:'cash',date:'2026-12-08'}));
  const p=await page(O,'transactions');
  await p.getByLabel('Tháng thu chi').fill('2026-12');
  await click(p,'Mở khoản thu gốc');
  await dlg(p).getByLabel(/Số tiền đã đối chiếu/).fill('36000');
  await dlg(p).getByLabel(/Ngày thực nhận/).fill('2026-12-09');
  await dlg(p).getByLabel(/Lý do điều chỉnh/).fill('Ghi nhầm số tiền lúc nhận');
  await send(p,'actions/payment-correct',200);
  assert.equal((await check(call,'invoices',invoiceId,T)).paid,2036000);
});
test(43,'Tệp Excel và CSV chỉ ghi đúng tháng, không trộn danh mục',async({page,call})=>{
  await call('transactions',{propertyId,type:'expense',amount:30000,category:'Điện',description:'Sửa đèn',date:'2026-12-05'},O,201);
  const p=await page(O,'transactions');
  await p.getByLabel('Tháng thu chi').fill('2026-12');
  await p.getByLabel('Lọc danh mục thu chi').selectOption({label:'Điện'});
  for(const title of ['Xuất sổ thu chi','Xuất Excel']){
    const [d]=await Promise.all([p.waitForEvent('download'),click(p,title)]);
    const buf=readFileSync(await d.path());assert.match(d.suggestedFilename(),/2026-12/);
    if(title==='Xuất Excel')assert.equal(buf.subarray(0,2).toString(),'PK');
    else{assert.match(buf.toString(),/Sửa đèn/);assert.doesNotMatch(buf.toString(),/Thu hóa đơn/);}
  }
  await p.getByLabel('Từ ngày').fill('2026-12-12');await p.getByLabel('Đến ngày').fill('2026-12-10');
  for(const name of ['Xuất sổ thu chi','Xuất Excel','In / lưu PDF'])assert.ok(await btn(p,name).isDisabled());
});
test(42,'Không cho xóa khi cửa sổ khác vừa sửa bút toán',async({page,call})=>{
  const tx=await call('transactions',{propertyId,type:'expense',amount:54000,category:'Điện',description:'Thay đèn',date:'2026-12-06'},O,201);
  const p=await page(O,'transactions'),other=await page(O,'transactions');
  for(const view of [p,other])await view.getByLabel('Tháng thu chi').fill('2026-12');
  await click(byText(other,'Thay đèn'),'Xóa');await click(byText(p,'Thay đèn'),'Sửa');
  await fill(dlg(p),{amount:'86000'});await send(p,'transactions/'+tx.id,200);
  await save(other,()=>click(dlg(other),'Xác nhận xóa'),'transactions/'+tx.id,409);
  assert.equal((await check(call,'transactions',tx.id)).amount,86000);
});

test(41,'Quyết toán có phản đối, sửa số tiền, đồng ý và hoàn phần còn lại',async({page,call})=>{
  await configure(call);
  await call(...act('payment-record',{invoiceId,amount:2037500,method:'cash'}));
  const p=await page(O,'contracts');
  await click(byText(p,'Nguyễn Hoàng Nam'),'Chi tiết');
  await click(dlg(p),'Kết thúc hợp đồng');
  const date='2026-12-13';
  await fill(dlg(p),{endDate:date,reason:'Kết thúc theo thỏa thuận'});
  const {moveOutId}=await send(p,'actions/contract-end',200);
  await call('handovers/'+moveOutId,{date,condition:'Đã kiểm kê, đủ tài sản'},O,200,'PATCH');
  for(const role of [O,T])await call(...act('handover-confirm',{id:moveOutId},role));
  const input={roomId,contractId:id,period:'2026-12',finalInvoice:true,rent:0,serviceItems:[]};
  const preview=await call(...act('invoice-preview',input));
  await call(...act('invoice-issue',{...input,adjustment:-preview.total}));
  const owner=await page(O,'deposits');
  await click(owner,'Lập quyết toán');const d=dlg(owner);
  await click(d,'Thêm khoản khấu trừ');await click(d,'Xóa khoản');
  await d.locator('section input:not([type])').first().fill('Sửa cửa');
  await d.getByRole('spinbutton').fill('80000');
  await click(d,'Gửi đề nghị quyết toán');await d.getByRole('alert').waitFor();
  await d.locator('textarea').fill('Hỏng chốt cửa');
  await d.locator('input[type=file]').setInputFiles(png);
  const proposal=await send(owner,'actions/deposit-settlement-create',200);
  assert.equal(proposal.refundAmount,3420000);
  const t=await page(T,'deposits');await click(t,'Gửi ý kiến');
  await fill(dlg(t),{note:'Đã thống nhất chia đôi tiền thay chốt'});
  await send(t,'actions/deposit-settlement-respond',200);
  await owner.reload();await click(owner,'Điều chỉnh');
  await d.getByRole('spinbutton').fill('40000');
  const revised=await send(owner,'actions/deposit-settlement-revise',200);
  assert.equal(revised.refundAmount,3460000);
  await t.reload();await save(t,()=>click(t,'Đồng ý'),'actions/deposit-settlement-respond');
  await owner.reload();await click(owner,'Ghi nhận hoàn tiền');
  await fill(d,{method:'cash',date});
  const receipt=await send(owner,'actions/deposit-settlement-refund',200);
  assert.equal(receipt.status,'refunded');
  const state=await snap(call,T);
  assert.equal(state.deposits.filter(x=>x.type==='refund'&&x.contractId===id).reduce((s,x)=>s+x.amount,0),3460000);
});
test(37,'Hai lần ghi thu giống nhau phải đối chiếu trước khi ghi thêm',async({page,call})=>{
  const p=await page(O,'invoices',390);
  await focusInvoice(p,invoiceId);
  const paid=async()=> (await check(call,'invoices',invoiceId,T)).paid;
  const before=await paid(),value=107000;
  await click(p,'Ghi thu');
  await fill(dlg(p),{amount:String(value),method:'cash',date:'2026-11-02'});
  await save(p,()=>click(dlg(p),'Xác nhận đã nhận tiền'),'actions/payment-record');
  await p.getByRole('dialog').waitFor({state:'hidden'});
  await click(p,'Ghi thu');
  await fill(dlg(p),{amount:String(value),method:'cash',date:'2026-11-02'});
  await click(dlg(p),'Xác nhận đã nhận tiền');
  const warning=p.getByRole('dialog',{name:'Kiểm tra giao dịch trùng'});
  await warning.waitFor();
  assert.equal(await paid(),before+value);
  await click(warning,'Không ghi thêm');
  assert.equal(await paid(),before+value);
  await click(dlg(p),'Xác nhận đã nhận tiền');
  await warning.waitFor();
  assert.equal(await btn(warning,'Ghi giao dịch riêng').isDisabled(),true);
  await warning.getByRole('checkbox').check();
  await save(p,()=>click(warning,'Ghi giao dịch riêng'),'actions/payment-record');
  await p.getByRole('dialog').waitFor({state:'hidden'});
  assert.equal(await paid(),before+value*2);
});
test(37,'Cùng mã ngân hàng ở hai biểu mẫu không thể ghi thêm dù đổi số tiền hoặc ngày',async({page,call})=>{
  const p=await page(O,'invoices',390);
  await focusInvoice(p,invoiceId);
  const paid=async()=> (await check(call,'invoices',invoiceId,T)).paid;
  const before=await paid();
  await click(p,'Ghi thu');
  const form=dlg(p);
  await fill(form,{method:'cash'});
  assert.equal(await form.locator('[name=reference]').count(),0);
  await fill(form,{method:'transfer',amount:'105000',reference:'FT 7809',date:'2026-11-02'});
  await save(p,()=>click(form,'Xác nhận đã nhận tiền'),'actions/payment-record');
  await form.waitFor({state:'hidden'});
  await click(p,'Ghi thu');
  await fill(form,{amount:'206000',reference:'ft7809',date:'2026-11-03'});
  await save(p,()=>click(form,'Xác nhận đã nhận tiền'),'actions/payment-record',409);
  await form.getByText(/Mã tham chiếu chuyển khoản đã được ghi nhận/).waitFor();
  assert.equal(await paid(),before+105000);
  assert.equal(await p.getByRole('checkbox',{name:/đã đối chiếu/}).count(),0);
});
await run('settlements');
