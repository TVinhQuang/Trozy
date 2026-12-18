import {scenario as test,run} from './harness.mjs';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {O,T,roomId,propertyId,invoiceId,id,btn,dlg,field,click,fill,save,check,snap,configure,png,send,transfer,act} from './browser-helpers.mjs';
test(8,'Thêm cơ sở từ thanh công cụ',async({page,call})=>{
  const p=await page();
  await p.getByRole('combobox',{name:'Chọn cơ sở nhà trọ'}).click();await click(p,'Thêm cơ sở mới');
  await fill(dlg(p),{name:'Nhà QA',address:'21 Phố Mới',contact:'An Bình',floors:'3',phone:'0900000000',rules:'Khóa cửa khi về'});
  const property=await save(p,()=>click(dlg(p),'Tạo cơ sở'),'properties',201);
  assert.equal((await check(call,'properties',property.id)).floors,3);
});
for(const [op,label] of [['edit','Chỉnh sửa'],['archive','Lưu trữ'],['delete','Xóa']]){
  test(8,'Quản lý cơ sở '+op,async({page,call})=>{
    const property=await call('properties',{name:'Nhà Mới',address:'21 Phố Mới'},O,201);
    const p=await page();
    await p.getByRole('combobox',{name:'Chọn cơ sở nhà trọ'}).click();await click(p,'Quản lý danh sách cơ sở');
    await click(dlg(p),label+' cơ sở Nhà Mới');
    if(op==='edit')await fill(dlg(p),{name:'Căn nhà đã đổi'});
    await save(p,()=>click(dlg(p),op==='edit'?'Lưu thay đổi':op==='archive'?label:'Xóa cơ sở'),'properties/'+property.id);
    const result=(await snap(call)).properties.find(x=>x.id===property.id);
    if(op==='delete')assert.equal(result,undefined);
    if(op==='edit')assert.equal(result.name,'Căn nhà đã đổi');
    if(op==='archive')assert.ok(!result||result.archived);
  });
}
test(12,'Tạo phòng kèm ảnh',async({page,call})=>{
  const p=await page(O,'rooms');
  await click(p,'Thêm phòng');
  await fill(dlg(p),{propertyId,code:'QA-407',area:'23',capacity:'2',price:'3400000',floor:'1',description:'Phòng mẫu tầng một'});
  await dlg(p).locator('input[type=file]').first().setInputFiles(png);
  const r=await save(p,()=>click(dlg(p),'Lưu thông tin'),'rooms',201);
  assert.equal((await check(call,'rooms',r.id)).code,'QA-407');
});
test(14,'Xuất Excel phòng theo bộ lọc',async({page})=>{
  const p=await page(O,'rooms');
  await p.getByLabel('Giá thuê từ (₫)').fill('3000000');
  await p.getByLabel('Giá thuê đến (₫)').fill('4100000');
  const [d]=await Promise.all([p.waitForEvent('download'),click(p,'Xuất Excel')]);
  assert.equal(readFileSync(await d.path()).subarray(0,2).toString(),'PK');
  await click(p,'Xóa bộ lọc');assert.equal(await p.getByLabel('Giá thuê từ (₫)').inputValue(),'');
});
test(26,'Đăng ký công tơ mới',async({page,call})=>{
  const p=await page(O,'readings');
  await click(p,'Đăng ký công tơ');
  await fill(dlg(p),{roomId:'room_103',utility:'electric',code:'QA-900',initialReading:'555',installedAt:'2026-10-01'});
  const m=await save(p,()=>click(dlg(p),'Lưu công tơ'),'meters',201);
  assert.equal((await check(call,'meters',m.id)).initialReading,555);
  await click(p,'Thay công tơ');
  await fill(dlg(p),{finalReading:'580',newCode:'QA-901',initialReading:'10',effectiveDate:'2026-11-04'});
  await save(p,()=>click(dlg(p),'Xác nhận thay'),'actions/meter-replace');
  assert.ok((await snap(call)).meters.some(x=>x.code==='QA-901'));
});
test(32,'Tạo nháp hàng loạt không phát hành',async({page,call})=>{
  await configure(call);
  const p=await page(O,'invoices');await click(p,'Tạo hóa đơn theo kỳ');
  await dlg(p).locator('input[type=month]').fill('2026-11');
  const r=await save(p,()=>click(dlg(p),'Tạo bản nháp'),'actions/invoice-generate-period');
  assert.ok(r.results.some(x=>x.status==='created'));
  assert.ok(!(await snap(call,T)).invoices.some(x=>x.period==='2026-11'));
  await click(dlg(p),'Xem hóa đơn');await dlg(p).getByText(/2026-11/).first().waitFor();
});
test(33,'Sau khi xung đột phải xem lại rồi mới phát hành',async({page,call})=>{
  await configure(call);
  const fee=await call('charges',{roomId,propertyId,tenantId:'tenant_01',amount:60000,reason:'Sửa ống',period:'2026-11',type:'charge'},O,201);
  const draft=await call(...act('invoice-draft',{roomId,period:'2026-11'}));
  const p=await page(O,'invoices');
  await p.getByRole('textbox',{name:'Tìm hóa đơn'}).fill(draft.id);
  await click(p,'Sửa / phát hành');
  const preview=()=>save(p,()=>click(dlg(p),'Kiểm tra & xem trước'),'actions/invoice-preview');
  const issue=code=>save(p,()=>click(dlg(p),'Xác nhận phát hành'),'actions/invoice-issue',code);
  assert.equal((await preview()).total,3879000);
  await call('charges/'+fee.id,{amount:170000},O,200,'PATCH');
  await issue(409);
  await dlg(p).getByText(/Hóa đơn đã thay đổi/).waitFor();
  assert.equal(await btn(dlg(p),'Xác nhận phát hành').count(),0);
  assert.equal((await preview()).total,3989000);
  await issue(200);assert.equal((await check(call,'invoices',draft.id,T)).total,3989000);
});
for(const [role,button,endpoint] of [[T,'Tôi đã chuyển khoản','actions/payment-report-transfer'],[T,'Yêu cầu rà soát','tickets'],[O,'Nhắc thanh toán','actions/debt-reminder-send'],[O,'Hoàn tiền hóa đơn','actions/payment-refund']]){
  test(role===O?37:35,button,async({page,call})=>{
    const p=await page(role,'invoices');
    await p.getByRole('textbox',{name:'Tìm hóa đơn'}).fill(invoiceId);
    await click(p,'Chi tiết');
    if(button==='Nhắc thanh toán'){
      p.on('dialog',d=>d.accept());
      await save(p,()=>click(dlg(p),button),endpoint);
    }else{
      await click(dlg(p),button);
      if(endpoint==='tickets'){
        await fill(dlg(p),{item:'Tiền nước',description:'Xin kiểm tra chỉ số điện nước'});
        await dlg(p).locator('input[type=file]').first().setInputFiles(png);
      }else{
        await fill(dlg(p),{amount:'25000'});
        if(await field(dlg(p),'note').count())await fill(dlg(p),{note:'Đối chiếu thanh toán'});
      }
      await send(p,endpoint,endpoint==='tickets'?201:200);
    }
    assert.equal((await check(call,'invoices',invoiceId,T)).paid,button==='Hoàn tiền hóa đơn'?1975000:2000000);
  });
}
for(const accept of [true,false]){
  test(39,accept?'Đối chiếu đủ':'Từ chối báo nhận',async({page,call})=>{
    await call(...act('payment-report-transfer',transfer,T));
    const p=await page(O,'payments');
    if(accept){
      await click(p,'Xác nhận nhận tiền');await fill(dlg(p),{reference:'SIM-RECEIPT-01'});
      await save(p,()=>click(dlg(p),'Xác nhận số tiền thực nhận'),'actions/payment-confirm-transfer');
    }else{
      p.once('dialog',d=>d.accept('Chưa khớp thông tin'));
      await save(p,()=>click(p,'Từ chối'),'actions/payment-reject-transfer');
    }
    assert.equal((await check(call,'invoices',invoiceId,T)).paid,accept?2100000:2000000);
  });
}
test(45,'Báo sự cố có ảnh qua hai bước',async({page,call})=>{
  const p=await page(T,'issues');
  await click(p,'Gửi yêu cầu sửa chữa');
  await fill(dlg(p),{title:'Vòi bị rò',description:'Vòi rửa vẫn chảy sau khi khóa.'});
  await dlg(p).locator('input[type=file]').first().setInputFiles(png);
  await click(dlg(p),'Kiểm tra phiếu');
  assert.equal((await snap(call,T)).issues.length,1);
  const r=await save(p,()=>click(dlg(p),'Xác nhận gửi phiếu'),'issues',201);
  assert.equal((await check(call,'issues',r.id)).title,'Vòi bị rò');
});
test(56,'Hai vai trao đổi trên cùng phiếu',async({page,call})=>{
  const p=await page(T,'tickets');
  await click(p,'Tạo yêu cầu');
  await fill(dlg(p),{title:'Hỏi phí nước',body:'Xin kiểm tra phí nước tháng này'});
  const t=await send(p,'tickets');
  const a=await page(O,'tickets');
  await a.getByRole('row').filter({hasText:'Hỏi phí nước'}).getByRole('button').first().click();
  await fill(dlg(a),{reply:'Đã kiểm tra bảng phí.'});
  await send(a,'actions/ticket-reply',200);
  assert.equal((await check(call,'tickets',t.id,T)).messages.length,2);
});
test(58,'Tạo tài liệu và sửa nội dung',async({page,call})=>{
  const p=await page(O,'documents');
  await click(p,'Thêm tài liệu');await fill(dlg(p),{name:'Nội quy sân',category:'rules',visibility:'all',content:'Không đi xe trong sân'});
  const doc=await send(p,'documents');
  assert.equal((await check(call,'documents',doc.id,T)).name,'Nội quy sân');
  await p.getByRole('row').filter({hasText:'Nội quy sân'}).getByRole('button',{name:'Sửa'}).click();
  await fill(dlg(p),{content:'Đề nghị dắt xe trong sân'});await send(p,'documents/'+doc.id,200);
  assert.equal((await check(call,'documents',doc.id,T)).version,2);
});
test(73,'Soạn nháp nhắc nợ và kiểm tra lại người nhận',async({page,call})=>{
  const p=await page(O,'assistant');
  await p.locator('#trozy-assistant-question').fill('Soạn nhắc nợ phòng 101 tháng 10/2026');
  await click(p,'Gửi câu hỏi');await click(p,'Xem trước thông báo');
  assert.ok(await dlg(p).getByRole('checkbox').first().isDisabled());
  await call(...act('payment-record',{invoiceId,amount:2037500,method:'cash'}));
  const before=(await snap(call,T)).notifications.length;
  await save(p,()=>click(dlg(p),'Xác nhận gửi thông báo'),'actions/notification-send',409);
  assert.equal((await snap(call,T)).notifications.length,before);
  await click(dlg(p),'Hủy');await click(p,'Xóa lịch sử của tôi');await click(dlg(p),'Xóa lịch sử');
  await btn(p,'Xem trước thông báo').waitFor({state:'hidden'});
});
test(19,'Người thuê đề nghị và chủ kiểm tra xóa dữ liệu',async({page,call})=>{
  const t=await page(T,'profile');
  const section=t.locator('section').filter({hasText:'Yêu cầu xóa dữ liệu'}).last();
  await click(section,'Gửi yêu cầu');
  await sendEmpty();
  async function sendEmpty(){await click(dlg(t),'Gửi yêu cầu');await dlg(t).getByRole('alert').waitFor();}
  await field(dlg(t),'fields').check();await dlg(t).locator('[name=fields][value=invoices]').check();
  await send(t,'actions/privacy-submit',200);
  const a=await page(O,'settings');
  await click(a,'Dữ liệu');await click(a,'Kiểm tra yêu cầu');await fill(dlg(a),{settled:'no'});
  const preview=await send(a,'actions/privacy-preview',200);
  assert.ok(preview.decisions.some(x=>x.field==='invoices'&&!x.eligible));
  await send(a,'actions/privacy-confirm',200);
  assert.ok((await snap(call,T)).invoices.length>0);
});
test(66,'Bảng nhập có dòng lỗi và sửa lại',async({page,call})=>{
  const p=await page(O,'settings');await click(p,'Dữ liệu');
  const csv=text=>p.locator('input[type=file][accept*=csv]').setInputFiles({name:'rooms.csv',mimeType:'text/csv',buffer:Buffer.from('code,area,capacity,price\n'+text)});
  const first=await save(p,()=>csv('101,28,2,3600000'),'import/preview');assert.equal(first.valid.length,0);
  await p.getByText('Dòng cần sửa trong tệp').waitFor();
  assert.equal(await btn(p,'Xác nhận nhập dữ liệu').count(),0);
  const next=await save(p,()=>csv('X99,22,2,2500000'),'import/preview');assert.equal(next.valid.length,1);
  await save(p,()=>click(p,'Xác nhận nhập dữ liệu'),'import');
  assert.ok((await snap(call)).rooms.some(r=>r.code==='X99'));
});
test(68,'Lịch sử sửa và đọc lại bộ lọc',async({page,call})=>{
  await call('settings/settings_property_01',{billingDay:7},O,200,'PATCH');
  const p=await page(O,'settings');await click(p,'Lịch sử hoạt động');
  await click(p,'Xem thay đổi');await dlg(p).waitFor();await p.keyboard.press('Escape');
  await dlg(p).waitFor({state:'hidden'});
  const [file]=await Promise.all([p.waitForEvent('download'),click(p,'Xuất lịch sử')]);
  assert.ok(readFileSync(await file.path()).length>100);
  await click(p,'Nhật ký truy cập');await click(p,'Lọc nhật ký');
});
await run('journeys');
