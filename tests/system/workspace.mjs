import {scenario as test,run} from './harness.mjs';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {O,T,roomId,propertyId,invoiceId,id,btn,dlg,field,click,fill,save,check,snap,configure,png,send,transfer,act} from './browser-helpers.mjs';

const mail=(store,email,kind)=>store.db.prepare('SELECT token FROM mail_outbox WHERE email=? AND kind=? ORDER BY rowid DESC LIMIT 1').get(email,kind).token;
async function login(p,email,password){
  await p.locator('[autocomplete=username]').fill(email);
  await p.locator('[autocomplete=current-password]').fill(password);
  await save(p,()=>click(p,'Đăng nhập'),'auth/login');
  await p.locator('#main-content h1').first().waitFor();
}
test(5,'Đổi mật khẩu bằng hộp thư thử rồi vào lại từ điện thoại',async({page,store})=>{
  const p=await page(null,'',390),email='thue@trozy.vn',password='Test-Synthetic-123';
  await click(p,'Quên mật khẩu?');await fill(p,{email});
  await save(p,()=>click(p,'Gửi mã OTP'),'auth/forgot-password');
  const otp=mail(store,email,'reset');await fill(p,{otp});
  await save(p,()=>click(p,'Kiểm tra mã OTP'),'auth/verify-reset-otp');
  await fill(p,{password,confirmation:password});
  await save(p,()=>click(p,'Lưu mật khẩu'),'auth/reset-password');
  await login(p,email,password);
  assert.ok((await p.locator('#main-content').innerText()).includes('101'));
});
test(2,'Đăng ký mới, gửi lại, xác minh và kiểm tra tài khoản chưa liên kết',async({page,store,origin})=>{
  const p=await page(null,''),email='example-user@example.test',password='User-Synthetic-123';
  await click(p,'Đăng ký tài khoản người thuê');
  await fill(p,{email,name:'Bình An',phone:'0900000123',password});
  await field(p,'consent').check();
  await save(p,()=>click(p,'Tạo tài khoản'),'auth/register',201);
  const old=mail(store,email,'verify');
  await click(p,'Gửi lại thư xác thực');await fill(p,{email});
  await save(p,()=>click(p,'Gửi lại thư'),'auth/resend-registration');
  const token=mail(store,email,'verify');assert.notEqual(token,old);
  await p.goto(origin+'/?action=verify&token='+encodeURIComponent(token));
  await save(p,()=>click(p,'Xác thực email'),'auth/verify-email');
  await login(p,email,password);
  await field(p,'inviteCode').waitFor();
  await fill(p,{inviteCode:'Mau-Phong'});
  await field(p,'inviteCode').press('Enter');
  await p.getByRole('alert').first().waitFor();
  assert.doesNotMatch(await p.locator('#main-content').innerText(),/HD-10-101/);
});
for(const role of [O,T]){
  test(4,'Điện thoại đóng menu và đăng xuất mọi thiết bị '+role,async({page,call})=>{
    const p=await page(role,'dashboard',390);
    await click(p,'Mở menu');
    await p.keyboard.press('Tab');await p.keyboard.press('Shift+Tab');await p.keyboard.press('Escape');
    await btn(p,'Mở menu').waitFor();await click(p,'Mở menu');
    await click(dlg(p),'Đăng xuất');await click(dlg(p),'Ở lại');
    if(await btn(p,'Mở menu').isVisible())await click(p,'Mở menu');
    await click(dlg(p),'Đăng xuất');await dlg(p).getByRole('checkbox').check();
    await save(p,()=>click(dlg(p),'Đăng xuất'),'auth/logout');
    await p.locator('[autocomplete=username]').waitFor();
    await call('bootstrap',undefined,role,401);
  });
  test(7,'Cập nhật tùy chọn thư và hồ sơ '+role,async({page,call})=>{
    const p=await page(role,'profile'),form=field(p,'notify-email').locator('xpath=ancestor::form');
    await field(form,'notify-email').uncheck();
    await field(form,'notify-general').uncheck();
    await fill(form,{phone:'0900000123'});
    await save(p,()=>form.locator('button:not([type=button])').last().click(),'auth/profile');
    const {user}=await call('bootstrap',undefined,role);
    assert.equal(user.phone,'0900000123');assert.equal(user.notificationPreferences.general,false);
    assert.equal(user.notificationPreferences.emailNotifications,false);
  });
}
test(5,'Đổi mật khẩu rồi đăng nhập lại bằng mật khẩu mới',async({page})=>{
  const p=await page(T,'profile');
  await fill(p,{currentPassword:'Trozy@2026',password:'Fake-Password-1',confirmation:'Fake-Password-1'});
  await save(p,()=>click(p,'Đổi mật khẩu'),'auth/change-password');
  const q=await page(null,'');
  await login(q,'thue@trozy.vn','Fake-Password-1');
});
test(34,'Tìm từ khóa bằng bàn phím, mở bản ghi rồi quay lại',async({page})=>{
  const p=await page();
  const search=p.getByLabel('Tìm trang trong Trozy');
  await p.keyboard.press('/');await search.fill('chuoi khong co ket qua');
  await p.getByText(/Chưa tìm thấy kết quả/).waitFor();await search.press('Escape');
  await search.fill(invoiceId);await search.press('Enter');
  await dlg(p).waitFor();assert.ok((await dlg(p).innerText()).includes(invoiceId));
  await p.keyboard.press('Escape');await dlg(p).waitFor({state:'hidden'});
  await search.click();await search.fill('Nguyễn Hoàng Nam');
  await p.locator('.search-results button').first().click();
  await dlg(p).waitFor();assert.match(await dlg(p).innerText(),/Nguyễn Hoàng Nam/);
});
test(8,'Thu gọn thanh bên và chuyển cơ sở bằng bàn phím',async({page})=>{
  const p=await page(O,'dashboard',1440);
  await click(p,'Thu gọn thanh bên');
  await click(p,'Mở rộng thanh bên');
  const select=p.getByRole('combobox',{name:'Chọn cơ sở nhà trọ'});
  await select.focus();await select.press('ArrowDown');await select.press('End');await select.press('Home');
  await select.press('Escape');assert.equal(await select.getAttribute('aria-expanded'),'false');
  await p.setViewportSize({width:390,height:810});
  const more=p.getByRole('button',{name:/Thêm chức năng/});
  await more.click();await p.keyboard.press('ArrowDown');await p.keyboard.press('End');await p.keyboard.press('Home');
  await p.keyboard.press('Escape');
  assert.equal(await more.getAttribute('aria-expanded'),'false');
});
test(17,'Xem trước đổi phòng, đổi nội dung, lên lịch và hủy',async({page,call})=>{
  const p=await page(O,'tenants');
  await click(p,'Lưu trú / chuyển phòng');
  const d=dlg(p);
  await d.getByLabel(/Phòng chuyển đến/).selectOption('room_103');
  await d.getByLabel(/Ngày hiệu lực/).fill('2026-12-29');
  await d.locator('textarea').fill('Đổi phòng theo phụ lục');
  const preview=()=>save(p,()=>click(d,'Xem trước chuyển phòng'),'occupancy/preview');
  await preview();await btn(d,'Xác nhận chuyển phòng').waitFor();
  await d.locator('textarea').fill('Phụ lục chuyển phòng đã ký');
  assert.equal(await btn(d,'Xác nhận chuyển phòng').count(),0);
  await preview();
  const r=await save(p,()=>click(d,'Xác nhận chuyển phòng'),'occupancy/confirm');
  assert.equal(r.status,'scheduled');await d.waitFor({state:'hidden'});
  await click(p,'Lưu trú / chuyển phòng');
  await save(p,()=>click(d,'Hủy lịch'),'occupancy/cancel');
  await d.getByText(/Đã hủy/).waitFor();
  assert.equal((await check(call,'tenants','tenant_01')).roomId,roomId);
});
test(30,'Áp dụng một dịch vụ cho một phòng và hợp đồng',async({page,call})=>{
  const p=await page(O,'services');await click(p,'Phạm vi áp dụng');
  const d=dlg(p),room=d.getByRole('checkbox',{name:'Phòng 101',exact:true});
  await room.check();await room.uncheck();await room.check();
  await d.getByRole('checkbox',{name:/101.*Nguyễn Hoàng Nam/}).check();
  await click(d,'Lưu phạm vi');await d.waitFor({state:'hidden'});
  const s=(await snap(call)).services.find(s=>s.roomIds?.includes(roomId));
  assert.deepEqual(s.contractIds,[id]);assert.deepEqual(s.roomIds,[roomId]);
});
test(53,'Chọn lại phạm vi, gửi kèm file, người thuê đánh dấu đã đọc',async({page,call})=>{
  const p=await page(O,'notifications');await click(p,'Gửi thông báo');
  const d=dlg(p),title='Vệ sinh khu chung';
  await fill(d,{target:'rooms',title,body:'Từ 9h tới 10h sáng'});
  await click(d,'Chọn tất cả');await click(d,'Bỏ chọn tất cả');await click(d,'Gửi thông báo');
  await d.getByText(/Chọn ít nhất một phòng/).waitFor();
  await d.getByRole('checkbox',{name:'Phòng 101'}).check();
  await d.locator('input[type=file]').setInputFiles(png);
  await save(p,()=>click(d,'Gửi thông báo'),'actions/notification-send');
  const t=await page(T,'notifications');
  await t.getByText(title).first().waitFor();await t.getByLabel('Lọc loại thông báo').selectOption('general');
  await save(t,()=>click(t.locator('article').filter({hasText:title}),'Đánh dấu đã đọc'),'actions/notification-read');
  assert.ok((await snap(call,T)).notifications.find(n=>n.title===title).readBy.length);
});
test(47,'Báo đã xử lý kèm chi phí và nhận đánh giá',async({page,call})=>{
  const p=await page(O,'issues');
  await p.getByRole('row').filter({hasText:'Máy lạnh chảy nước'}).getByRole('button').first().click();
  await click(dlg(p),'Báo đã sửa xong');
  await fill(dlg(p),{resolution:'Đã thay ống thoát',cost:'45000'});
  await field(dlg(p),'recordExpense').check();
  await dlg(p).locator('input[type=file]').last().setInputFiles(png);
  await save(p,()=>click(dlg(p),'Xác nhận cập nhật'),'actions/issue-transition');
  const t=await page(T);
  await click(t,'Xác nhận & đánh giá');await t.locator('#tenant-rating-select').selectOption('4');
  await save(t,()=>click(dlg(t),'Xác nhận hoàn tất'),'actions/issue-transition');
  const issue=await check(call,'issues','issue_01');
  assert.equal(issue.status,'closed');assert.equal(issue.rating,4);assert.equal(issue.cost,45000);
});
test(65,'Đổi biểu giá và cấu hình nhắc lịch',async({page,call})=>{
  const p=await page(O,'settings');
  const commit=()=>save(p,()=>click(p,'Lưu cấu hình'),'settings/settings_property_01');
  await fill(p,{electricMethod:'fixed',electricFixedFee:'98000',effectiveFrom:'2026-12-01'});await commit();
  // Another session updates the bank while this screen is still open.
  await call('settings/settings_property_01',{bankAccount:'00001234'},O,200,'PATCH');
  await click(p,'Nhắc lịch');await fill(p,{notificationDays:'6',anomalyThreshold:'68'});await commit();
  const settings=await check(call,'settings','settings_property_01');
  assert.equal(settings.electricFixedFee,98000);assert.equal(settings.anomalyThreshold,68);assert.equal(settings.bankAccount,'00001234');
});
for(const key of ['rooms','tenants']){
  test(66,'Tải mẫu nhập '+key,async({page})=>{
    const p=await page(O,'settings');await click(p,'Dữ liệu');
    await p.getByLabel('Loại dữ liệu nhập').selectOption(key);
    const [file]=await Promise.all([p.waitForEvent('download'),click(p,'Tải tệp mẫu')]);
    assert.equal(readFileSync(await file.path()).subarray(0,2).toString(),'PK');
  });
}
test(36,'Thử QR riêng trước khi lưu, hóa đơn người thuê dùng đúng STK và số dư',async({page,call})=>{
  const p=await page(O,'settings',320,{hasTouch:true,isMobile:true});
  const tabs=p.locator('.settings-tabs');
  assert.ok(await tabs.evaluate(el=>el.scrollWidth<=el.clientWidth+1),'Tất cả các mục cài đặt vừa màn hình');
  const requests=[];
  async function mockQR(route){
    requests.push(new URL(route.request().url()));
    await route.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg"/>'});
  }
  await p.route('https://img.vietqr.io/**',mockQR);
  await click(p,'Thông tin nhận tiền');
  const before=await snap(call,O);
  assert.equal(await p.locator('[name=bankBin]').count(),0);
  const bank={bankName:'MBBank',bankOwner:'QA THU',bankAccount:'00 0023 4567'};
  await fill(p,bank);
  const preview=btn(p,'Xem thử VietQR');
  assert.equal(await preview.count(),1);
  assert.equal(requests.length,0);
  await preview.click();
  const image=p.getByRole('img',{name:'VietQR thử tài khoản nhận tiền'});
  await image.waitFor();
  await image.evaluate(el=>el.decode());
  assert.equal(requests[0].pathname,'/image/970422-0000234567-qr_only.png');
  assert.equal(requests[0].searchParams.has('amount'),false);
  assert.equal((await check(call,'settings','settings_property_01')).bankAccount,'0123456789');
  await field(p,'bankAccount').fill('00 0088 1234');
  assert.equal(await image.count(),0,'Không giữ QR cũ khi sửa bản nháp');
  await save(p,()=>click(p,'Lưu cấu hình'),'settings/settings_property_01');
  const after=await snap(call,O);
  assert.deepEqual(after.settings.filter(x=>x.propertyId!==propertyId),before.settings.filter(x=>x.propertyId!==propertyId));
  const bill=before.invoices.find(x=>x.id===invoiceId);
  assert.deepEqual(after.invoices.find(x=>x.id===invoiceId),bill);
  const tenant=await page(T,'invoices',390);
  await tenant.route('https://img.vietqr.io/**',mockQR);
  await tenant.getByRole('textbox',{name:'Tìm hóa đơn'}).fill(invoiceId);
  await click(tenant,'Chi tiết');
  const qr=dlg(tenant).getByRole('img',{name:'VietQR chuyển khoản hóa đơn'});
  await qr.evaluate(el=>el.decode());
  const url=new URL(await qr.getAttribute('src'));
  assert.equal(url.pathname,'/image/970422-0000881234-qr_only.png');
  assert.equal(url.searchParams.get('amount'),String(bill.total-bill.paid));
  assert.equal(url.searchParams.get('addInfo'),'Dong tien thang 10 2026 Tro An Nhien P101 HD10101');
  assert.equal(url.searchParams.get('accountName'),bank.bankOwner);
  assert.match(await dlg(tenant).innerText(),/0000881234/);
  await tenant.evaluate(()=>Object.defineProperty(navigator,'clipboard',{value:{async writeText(v){window.copied=v;}}}));
  for(const [label,value] of [['số tài khoản','0000881234'],['số tiền còn phải trả',String(bill.total-bill.paid)],['nội dung chuyển khoản',url.searchParams.get('addInfo')]]){
    await click(dlg(tenant),'Sao chép '+label);
    assert.equal(await tenant.evaluate(()=>window.copied),value);
  }
  assert.ok(await dlg(tenant).locator('.invoice-transfer').evaluate(el=>el.scrollWidth<=el.clientWidth+1));

});
await run('workspace');
