// Repeat a user action after the server saves it but its response gets lost.
import {start,button,dialog,field,goto,engine,verdict} from './runtime.mjs';
import assert from 'node:assert/strict';
const {login,store,errors,version,close}=await start();
const all=k=>store.list(k,'owner_demo');
const bill=()=>store.get('invoices','HD-10-101');
const ticket=()=>store.get('tickets','ticket_01');
const sheet=p=>p.locator('tr').filter({hasText:'HD-10-101'}).first();
const marker='QA chỉ ghi một lần';
async function retry(page,path,label){
  const codes=[],payloads=[];
  const url='**/api/'+path;
  await page.route(url,async r=>{
    const request=r.request();
    if(request.method()!=='POST')return r.continue();
    const res=await r.fetch();
    payloads.push(request.postDataJSON());codes.push(res.status());
    if(codes.length===1)return r.abort('failed');
    await r.fulfill({response:res});
  });
  const submit=button(dialog(page),label);
  await submit.click();
  await page.getByText(/Không kết nối được máy chủ Trozy/).first().waitFor();
  assert.ok(codes[0]>=200&&codes[0]<300);
  // Allow the normal post-write refresh to finish before navigating again.
  const refreshed=page.waitForResponse(r=>r.url().endsWith('/api/bootstrap')&&r.status()===200);
  await Promise.all([
    page.waitForResponse(r=>r.url().endsWith('/api/'+path)&&r.request().method()==='POST'),
    submit.click()
  ]);
  await (await refreshed).finished();
  if(path==='actions/ticket-reply'){
    await page.waitForFunction(()=>document.querySelector('textarea[name=reply]')?.value==='');
  }else await submit.waitFor({state:'hidden'});
  await page.unroute(url);
  assert.equal(codes.length,2);
  assert.deepEqual(payloads[0],payloads[1]);
  console.log(JSON.stringify({path,codes,identical:true,keys:Object.keys(payloads[0])}));
}
async function test(name,fn){
  try{await fn();}catch(e){console.log('INCONCLUSIVE',name,e.message.slice(0,300));process.exitCode=2;}
}
try{
  console.log(engine,version);
  const owner=await login('chu',1366,850),tenant=await login('thue');
  await test('cash',async()=>{
    await goto(owner,'invoices','Hóa đơn & thu tiền');
    await button(sheet(owner),'Ghi thu').click();
    await field(owner,'method').selectOption('cash');
    await field(owner,'amount').fill('50000');
    const before=bill().paid;
    await retry(owner,'actions/payment-record','Xác nhận đã nhận tiền');
    verdict('cash-receipt',bill().paid-before,50000);
  });
  await test('refund',async()=>{
    await owner.reload();
    await goto(owner,'invoices','Hóa đơn & thu tiền');
    await button(sheet(owner),'Chi tiết').click();
    await button(owner,'Hoàn tiền hóa đơn').click();
    await field(owner,'method').selectOption('cash');
    await field(owner,'amount').fill('25000');
    await field(owner,'note').fill(marker);
    const before=bill().paid,n=all('transactions').length;
    await retry(owner,'actions/payment-refund','Xác nhận');
    const tenantView=await tenant.evaluate(async()=> (await (await fetch('/api/bootstrap')).json()).data.invoices.find(i=>i.id==='HD-10-101').paid);
    verdict('cash-refund',[before-bill().paid,all('transactions').length-n,before-tenantView],[25000,1,25000]);
  });
  await test('ledger',async()=>{
    await owner.reload();
    await goto(owner,'transactions','Sổ thu chi');
    await button(owner,'Thêm giao dịch').click();
    const missing=await dialog(owner).locator('form input,form select,form textarea').evaluateAll(nodes=>nodes.filter(n=>!n.labels?.length&&!n.getAttribute('aria-label')&&!n.getAttribute('aria-labelledby')).map(n=>n.name||n.type));
    verdict('ledger-labels',missing,[]);
    await field(owner,'category').fill('Bảo trì');
    await field(owner,'amount').fill('80000');
    const expense='Chi sửa ống nước duy nhất';
    await field(owner,'description').fill(expense);
    await retry(owner,'transactions','Lưu giao dịch');
    const rows=all('transactions').filter(t=>t.description===expense);
    verdict('manual-expense',[rows.length,rows.reduce((s,r)=>s+r.amount,0)],[1,80000]);
  });
  await test('reply',async()=>{
    await goto(tenant,'tickets','Yêu cầu hỗ trợ');
    await button(tenant,'Mở trao đổi').click();
    await field(tenant,'reply').fill(marker);
    const before=ticket().messages.length,n=all('notifications').length;
    await retry(tenant,'actions/ticket-reply','Gửi phản hồi');
    verdict('reply',[ticket().messages.length-before,all('notifications').length-n],[1,1]);
  });
  await test('ticket',async()=>{
    await tenant.reload();
    await goto(tenant,'tickets','Yêu cầu hỗ trợ');
    await button(tenant,'Tạo yêu cầu').click();
    await field(tenant,'title').fill(marker);
    await field(tenant,'body').fill('Đề nghị xác minh phí tháng này.');
    await retry(tenant,'tickets','Gửi yêu cầu');
    verdict('ticket',all('tickets').filter(t=>t.title===marker).length,1);
  });
  await test('repair edit after timeout',async()=>{
    await tenant.reload();
    await goto(tenant,'issues','Bảo trì & sự cố');
    await button(tenant,'Gửi yêu cầu sửa chữa').click();
    const title='QA vòi nước tại phòng 101',newText='Đính chính, rò nước nghiêm trọng, cần xử lý sớm.';
    await field(tenant,'title').fill(title);
    await field(tenant,'description').fill('Vòi nước ở lavabo bị nhỏ giọt.');
    let status;
    await tenant.route('**/api/issues',async r=>{
      const res=await r.fetch();status=res.status();
      await r.abort('failed');
    },{times:1});
    await button(tenant,'Kiểm tra phiếu').click();
    await button(tenant,'Xác nhận gửi phiếu').click();
    await tenant.getByText(/Không kết nối được máy chủ Trozy/).first().waitFor();
    assert.equal(status,201);
    await field(tenant,'description').fill(newText);
    await field(tenant,'priority').selectOption('urgent');
    await button(tenant,'Kiểm tra phiếu').click();
    const [res]=await Promise.all([
      tenant.waitForResponse(r=>r.url().endsWith('/api/issues')&&r.request().method()==='POST'),
      button(tenant,'Xác nhận gửi phiếu').click()
    ]);
    if(res.ok())await tenant.getByText(/Đã gửi phiếu/).first().waitFor();
    const rows=all('issues').filter(r=>r.title===title);
    console.log(JSON.stringify({status:res.status(),count:rows.length,stored:rows[0]?.description,priority:rows[0]?.priority}));
    verdict('repair-edit',res.status()===409||(rows.length===1&&rows[0].description===newText&&rows[0].priority==='urgent'),true);
  });
  await test('nested modal',async()=>{
    await tenant.reload();
    await goto(tenant,'invoices','Hóa đơn của tôi');
    await button(tenant,'Chi tiết').click();
    await button(tenant,'Yêu cầu rà soát').click();
    await field(tenant,'description').fill('Kiểm tra lại chi phí điện tháng này');
    assert.equal(await tenant.getByRole('dialog').count(),2);
    await tenant.keyboard.press('Escape');
    await tenant.waitForFunction(()=>document.querySelectorAll('[role=dialog]').length<2);
    const state=await tenant.evaluate(()=>({dialogs:document.querySelectorAll('[role=dialog]').length,overflow:document.body.style.overflow}));
    verdict('one-escape',state,{dialogs:1,overflow:'hidden'});
    if(state.dialogs===1)await tenant.keyboard.press('Escape');
    await tenant.locator('[role=dialog]').first().waitFor({state:'detached'});
    verdict('restore-scroll',await tenant.evaluate(()=>document.body.style.overflow),'');
    await tenant.getByRole('button',{name:'Chi tiết',exact:true}).nth(1).click();
    await tenant.getByRole('heading',{name:'Chi tiết hóa đơn'}).waitFor();
    const names=await tenant.getByRole('dialog').evaluateAll(d=>d.map(el=>el.querySelector('h2').textContent));
    verdict('review-not-reopened',names,['Chi tiết hóa đơn']);
  });
  verdict('page-errors',errors,[]);
}finally{await close();}
