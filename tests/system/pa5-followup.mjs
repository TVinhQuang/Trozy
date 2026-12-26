import assert from 'node:assert/strict';
import { scenario, run, photo } from './harness.mjs';

scenario(39, 'Kiểm tra thông tin chuyển khoản và số dư trên sổ thử', async ({page,call}) => {
  const bill = 'HD-10-101';
  const invoice = () => call('invoices/'+bill, undefined, 'thue');
  const first = await invoice();
  const amount = first.total-first.paid;
  assert.ok(amount>0);
  const p = await page('thue','invoices',390);
  // Only test URL, UI load and state changes. Never send the image request to a provider.
  await p.route('https://img.vietqr.io/**', route => route.fulfill({
    status:200, contentType:'image/png',body:Buffer.from(photo,'base64'),
  }));
  await p.getByRole('textbox',{name:'Tìm hóa đơn'}).fill(bill);
  await p.getByRole('button',{name:'Chi tiết'}).first().click();
  const dialog = p.getByRole('dialog');
  const img = dialog.getByAltText('VietQR chuyển khoản hóa đơn');
  await img.waitFor();
  await img.evaluate(image => image.decode());
  const url = new URL(await img.getAttribute('src'));
  assert.equal(url.searchParams.get('amount'),String(amount));
  assert.match(url.pathname,/970436-0123/);
  const reference = url.searchParams.get('addInfo');
  assert.ok(reference && reference.includes('101') && (await dialog.innerText()).includes(reference));
  const pending = await call('actions/payment-report-transfer',{invoiceId:bill,amount,reference,requestId:'qa-uc39-report'},'thue');
  assert.equal(pending.status,'pending');
  assert.equal((await invoice()).paid,first.paid);
  const confirmed = await call('actions/payment-confirm-transfer',{id:pending.id,expectedBalance:amount},'chu');
  assert.equal(confirmed.id,pending.id);
  const payments = (await call('bootstrap',undefined,'thue')).data.payments;
  assert.equal(payments.filter(x=>x.id===pending.id && x.amount===amount && x.status!=='pending').length,1);
  assert.equal((await invoice()).paid,first.total);
  const pdf = await call('payments/'+confirmed.id+'/pdf',undefined,'thue');
  assert.equal(pdf.subarray(0,4).toString(),'%PDF');
});

scenario(29,'Người thuê gửi ảnh, không được duyệt số',async ({page,call}) => {
  const p = await page('thue','readings',320);
  const panel = p.locator('.meter-submissions');
  await panel.waitFor();
  assert.match(await panel.innerText(),/Chụp và gửi ảnh/);
  assert.equal(await panel.locator('input[type="number"]').count(),0);
  assert.equal(await panel.getByRole('button',{name:/Xác minh|Duyệt/}).count(),0);
  const data = (await call('bootstrap',undefined,'thue')).data;
  assert.ok(data.readings.length>0 && data.readings.every(r=>r.roomId==='room_101' && r.confirmed));
});

for (const role of ['thue','chu']) {
  scenario(44,'Màn hình nhỏ và ổn định khi tải '+role,async ({page}) => {
    const p = await page(role,'dashboard',390,{hasTouch:true,viewport:{width:390,height:844}});
    await p.addInitScript(() => {
      if (!PerformanceObserver.supportedEntryTypes.includes('layout-shift')) return;
      window.layoutShift = 0;
      new PerformanceObserver(list=>{
        for (const event of list.getEntries()) if(!event.hadRecentInput) window.layoutShift+=event.value;
      }).observe({type:'layout-shift',buffered:true});
    });
    for(const width of [320,390,768]){
      await p.setViewportSize({width,height:844});
      await p.reload();
      await p.locator('#main-content h1').first().waitFor();
      await p.evaluate(()=>document.fonts.ready);
      await p.waitForTimeout(700);
      const result = await p.evaluate(()=>({overflow:document.documentElement.scrollWidth-innerWidth,cls:window.layoutShift}));
      console.log(role,width,result);
      assert.ok(result.overflow<=1);
      if(result.cls!==undefined)assert.ok(result.cls<=0.1);
    }
  });
}
await run('pa5-followup');
