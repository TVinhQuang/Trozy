// Kiểm thử bằng tài khoản seed, hai phiên độc lập, trang thật trên 127.0.0.1.
import {run,finish,prepare,close,upload,reading,reason,contractId,roomId} from './local.mjs';
import assert from 'node:assert/strict';
import {resolve,sep} from 'node:path';
const {chromium,webkit}=await import(process.env.TROZY_QA_PLAYWRIGHT||'playwright');
const wk=process.env.TROZY_ENGINE==='webkit',engine=wk?'webkit':'chrome';
const browser=await (wk?webkit.launch():chromium.launch({executablePath:process.env.TROZY_QA_CHROME,
 args:['--disable-background-networking','--no-first-run','--disable-component-update','--disable-breakpad']}));
const errs=[],layouts=[];
const btn=(p,name)=>p.getByRole('button',{name,exact:true}).first();
const dialog=p=>p.getByRole('dialog').last();
async function shot(p,name){
 if(wk||!process.env.TROZY_SYSTEM_DIR)return;
 const path=resolve(process.env.TROZY_SYSTEM_DIR,name+'.png');
 assert.ok(path.startsWith(resolve('tmp')+sep));
 await p.screenshot({path,animations:'disabled'});
}
async function dimensions(p,where){
 const size=await p.evaluate(()=>({width:innerWidth,overflow:document.documentElement.scrollWidth-innerWidth,
  modalOverflow:Math.max(0,...[...document.querySelectorAll('[role=dialog]')].map(e=>e.scrollWidth-e.clientWidth))}));
 layouts.push({where,...size});
}
async function view(origin,role,tab,width){
 const ctx=await browser.newContext({serviceWorkers:'block',viewport:{width,height:width<=400?775:890},
  hasTouch:width<=400,isMobile:width<=400,locale:'vi-VN',timezoneId:'Asia/Ho_Chi_Minh'});
 await ctx.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
 const p=await ctx.newPage();
 p.setDefaultTimeout(9000);
 p.on('pageerror',e=>errs.push([tab,e.message.slice(0,150)]));
 await p.addInitScript(()=>{for(const name of ['owner_demo','user_tenant'])localStorage.setItem('trozy.install-guide.'+name,'dismissed')});
 await p.goto(origin);
 await p.locator('[autocomplete=username]').fill(role+'@trozy.vn');
 const pass=p.locator('[autocomplete=current-password]');
 await pass.fill('Trozy@2026');await pass.press('Enter');
 await p.locator('#main-content h1').first().waitFor();
 await p.goto(origin+'/#'+tab);
 return p;
}
async function user(name,task,opts){
 if(process.argv[2]&&!name.startsWith(process.argv[2]))return;
 await run(name,async t=>{
  try{return await task(t)}
  catch(e){
   for(const ctx of browser.contexts())for(const p of ctx.pages())if(!p.isClosed()){
    console.error(name,(await p.locator('body').innerText()).slice(-380));await shot(p,'debug-'+name.split(' ')[0]);
   }
   throw e;
  }finally{for(const ctx of browser.contexts())await ctx.close()}
 },opts);
}
async function press(p,button,path){
 const [r]=await Promise.all([p.waitForResponse(r=>r.url().endsWith(path)&&r.request().method()==='POST'),button.click()]);
 return {status:r.status(),body:await r.json()};
}
await user('U1 · UC41 · bấm Đồng ý trong phiên đang hiển thị phương án cũ',async t=>{
 await prepare(t);
 const evidence=await upload(t.req,'attachment','chu');
 const item={label:'Sửa khóa',reason,amount:80000,evidenceFileId:evidence.id};
 const plan=await t.act('deposit-settlement-create',{contractId,deductions:[item]});
 const p=await view(t.origin,'thue','deposits',390);
 const accept=btn(p,'Đồng ý');await accept.waitFor();
 const other=await view(t.origin,'thue','deposits',1280);
 await btn(other,'Gửi ý kiến').click();
 await dialog(other).locator('textarea').fill('Đề nghị đối chiếu lại chứng từ sửa khóa');
 const dispute=await press(other,btn(dialog(other),'Gửi ý kiến'),'/deposit-settlement-respond');
 assert.equal(dispute.body.status,'disputed');
 const owner=await view(t.origin,'chu','deposits',1366);
 await btn(owner,'Điều chỉnh').click();
 await dialog(owner).getByRole('spinbutton').fill('880000');
 const revised=await press(owner,btn(dialog(owner),'Gửi đề nghị quyết toán'),'/deposit-settlement-revise');
 assert.equal(revised.body.refundAmount,plan.refundAmount-800000);
 await accept.scrollIntoViewIfNeeded();
 await dimensions(p,'deposits-before');await shot(p,'u1-before');
 const display=await p.locator('#main-content').innerText();
 const saw=n=>display.replace(/[^0-9]/g,'').includes(String(n));
 assert.ok(saw(plan.refundAmount)&&!saw(revised.body.refundAmount),'Điều kiện phiên cũ không còn đúng');
 const result=await press(p,accept,'/deposit-settlement-respond');
 const after=(await t.req('bootstrap')).data.depositSettlements.find(x=>x.id===plan.id);
 await p.waitForTimeout(500);await shot(p,'u1-after');
 const refund=after.status==='accepted'?await t.tryAct('deposit-settlement-refund',{id:after.id,amount:after.refundAmount}):null;
 return t.verdict(result.status===409&&after.status==='pending_tenant',
  {displayedRefund:plan.refundAmount,displayedDeduction:plan.deductionTotal,newAmountVisible:saw(revised.body.refundAmount),status:result.status,
  saved:after.status,savedDeduction:after.deductionTotal,savedRefund:after.refundAmount,refundRecorded:refund?.body.status});
});
await user('U2 · UC27 · chủ trọ ở phiên cũ chốt số chưa xem',async t=>{
 const row=await t.req('readings',reading);
 const p=await view(t.origin,'chu','readings',1366);
 await p.getByLabel('Tìm kỳ hoặc phòng').fill(reading.period);
 const submit=btn(p,'Chốt kỳ');await submit.waitFor();
 const newer=await t.patch('readings/'+row.id,{electricNew:1462});
 assert.equal(newer.electricNew,1462);
 await submit.scrollIntoViewIfNeeded();
 const displayed=(await p.locator('#main-content').innerText()).replace(/[^0-9]/g,'');
 assert.ok(displayed.includes('1442')&&!displayed.includes('1462'));
 await dimensions(p,'reading-before');await shot(p,'u2-before');
 const r=await press(p,submit,'/reading-finalize');
 const saved=await t.req('readings/'+row.id);
 if(saved.confirmed)await p.getByText('Đã chốt',{exact:true}).first().waitFor();
 await shot(p,'u2-after');
 return t.verdict(r.status===409&&!saved.confirmed,{seen:1442,changed:1462,status:r.status,stored:saved.electricNew,confirmed:saved.confirmed});
});
await user('U3 · UC42/52 · sửa khoản thu trong sổ sau đóng',async t=>{
 const {bill,receipt}=await prepare(t);await close(t);
 const p=await view(t.origin,'chu','transactions',1366);
 await p.getByLabel('Tháng thu chi').fill(receipt.date.slice(0,7));
 const open=p.getByRole('button',{name:'Mở khoản thu gốc'});
 await open.first().waitFor();
 for(let i=0;i<await open.count();i++){
  await open.nth(i).click();const d=dialog(p);
  if(!(await d.innerText()).includes(bill.id)){await btn(d,'Hủy').click();continue}
  await d.getByLabel(/Số tiền đã đối chiếu/).fill(String(receipt.amount-50000));
  await d.getByLabel(/Lý do điều chỉnh/).fill('Nhập sai khoản thu khi trả phòng');
  await dimensions(p,'correction');await shot(p,'u3-edit');
  const r=await press(p,btn(d,'Xác nhận điều chỉnh'),'/payment-correct');
  const tenant=await view(t.origin,'thue','invoices',390);
  await tenant.getByRole('textbox',{name:'Tìm hóa đơn'}).fill(bill.id);
  await btn(tenant,'Chi tiết').click();
  await dialog(tenant).waitFor();
  await dimensions(tenant,'tenant-invoice');await shot(tenant,'u3-tenant');
  const actual=await t.req('invoices/'+bill.id,undefined,'thue');
  const seen=/(?:^|[^\d.,])50[., ]?000\s*₫/u.test(await dialog(tenant).innerText());
  return t.verdict(r.status===409&&!seen&&actual.paid===actual.total,{status:r.status,tenantDue:actual.total-actual.paid,visibleAmount:seen});
 }
 throw Error('Không tìm thấy biên nhận của hóa đơn cuối');
});
let calls=0;
await user('U4 · UC27/28 · dịch vụ ngừng, mới duyệt điện, nước còn chờ',async t=>{
 const tenant=await view(t.origin,'thue','readings',320);
 for(const utility of ['điện','nước']){
  await btn(tenant,'Chụp '+utility).click();
  const d=dialog(tenant);
  assert.equal(await d.locator('input[type=number]').count(),0);
  await d.locator('input[type=month]').fill('2026-11');
  await d.locator('input[type=file]').first().setInputFiles('tests/fixtures/meter-synthetic.png');
  const send=btn(d,'Gửi 1 ảnh cho chủ nhà');await send.waitFor();
  await dimensions(tenant,'upload-'+utility);
  const res=await press(tenant,send,'/meter/submissions');
  assert.equal(res.status,202);await d.waitFor({state:'hidden'});
 }
 const p=await view(t.origin,'chu','readings',1366);
 const electric=p.locator('.meter-submission-row').filter({hasText:/điện · 2026-11/});
 await btn(electric,'Xem ảnh & xác minh').click();
 const d=dialog(p);await d.locator('textarea').last().fill(reason);
 const approve=btn(d,'Xác minh chỉ số này');
 await d.locator('input[type=number]').last().fill('1442');
 assert.ok(await approve.isDisabled());
 await d.getByRole('checkbox',{name:/đối chiếu từng ô/}).check();
 const review=await press(p,approve,'/review');assert.equal(review.status,200);
 await d.waitFor({state:'hidden'});assert.ok(calls>0);
 await p.getByLabel('Tìm kỳ hoặc phòng').fill('2026-11');
 const finalize=btn(p,'Chốt kỳ');
 await finalize.scrollIntoViewIfNeeded();await shot(p,'u4-before');
 const r=await press(p,finalize,'/reading-finalize');
 const {data}=await t.req('bootstrap');
 const row=data.readings.find(x=>x.roomId===roomId&&x.period==='2026-11');
 await p.waitForTimeout(300);await shot(p,'u4-after');
 return t.verdict(!row.confirmed,{failedCalls:calls,manualReview:review.status,status:r.status,
  confirmed:row.confirmed,waterUsage:row.waterNew-row.waterOld,waterEvidence:data.meterSubmissions.find(x=>x.utility==='water').status});
},{meterAutomatic:{retryMs:5,maxAttempts:1},meterReader:{visionEnabled:()=>true,
 visionRun:async()=>{calls++;throw Object.assign(Error('QA dịch vụ tạm ngừng'),{status:503})}}});
async function openInvoice(t,role,invoiceId){
 const p=await view(t.origin,role,'invoices',role==='thue'?390:1366);
 await p.getByRole('textbox',{name:'Tìm hóa đơn'}).fill(invoiceId);
 await btn(p,'Chi tiết').click();
 await dialog(p).waitFor();
 return p;
}
for(const lost of ['before','after']){
 await user('U5-'+lost+' · UC39 · đứt kết nối khi báo chuyển, sau đó gửi lại',async t=>{
  const invoiceId='HD-10-101',p=await openInvoice(t,'thue',invoiceId);
  await btn(dialog(p),'Tôi đã chuyển khoản').click();
  const d=dialog(p);
  await d.locator('[name=amount]').fill('125000');
  await d.locator('[name=note]').fill('QA-RETRY-125');
  const path='/api/actions/payment-report-transfer';
  let code;
  await p.route('**'+path,async route=>{
   if(lost==='after')code=(await route.fetch()).status();
   await route.abort('failed');
  },{times:1});
  const send=d.locator('form button').last();
  await send.click();
  const notice=d.getByText(/Không kết nối được máy chủ/);
  await notice.first().waitFor();
  const visible=(await notice.first().innerText()).slice(0,130);
  await dimensions(p,'transfer-'+lost);
  const snapshot=async()=>{
   const {data}=await t.req('bootstrap');
   const reports=data.payments.filter(r=>r.invoiceId===invoiceId&&r.status==='pending');
   return {pending:reports.length,paid:data.invoices.find(r=>r.id===invoiceId).paid,amount:reports[0]?.amount};
  };
  const interrupted=await snapshot();
  const retry=await press(p,send,path);
  const final=await snapshot();
  return t.verdict(interrupted.pending===(lost==='after'?1:0)&&interrupted.paid===2000000&&
    final.pending===1&&final.paid===2000000&&final.amount===125000&&retry.status===200,
   {visible,firstCommitted:code,interrupted,retry:retry.status,final});
 });
}
await user('U6 · UC39/52 · hủy hóa đơn khi đang chờ đối soát',async t=>{
 await t.cfg();
 const bill=await t.issue({roomId,period:'2026-11'});
 const tenant=await openInvoice(t,'thue',bill.id);
 await btn(dialog(tenant),'Tôi đã chuyển khoản').click();
 const form=dialog(tenant);
 await form.locator('[name=amount]').fill(String(bill.total));
 await form.locator('[name=note]').fill('QA-CANCEL-TEST');
 const report=await press(tenant,form.locator('form button').last(),'/payment-report-transfer');
 assert.equal(report.body.status,'pending');
 const p=await openInvoice(t,'chu',bill.id);
 await btn(dialog(p),'Huỷ hóa đơn').click();
 const confirm=dialog(p);
 await confirm.locator('[name=reason]').fill('Thiếu phí điện nước trong kỳ');
 const r=await press(p,btn(confirm,'Huỷ hóa đơn'),'/invoice-cancel');
 const {data}=await t.req('bootstrap');
 const saved=data.invoices.find(x=>x.id===bill.id);
 const pending=data.payments.find(x=>x.id===report.body.id);
 await p.goto(t.origin+'/#payments');
 await p.locator('#main-content h1').first().waitFor();
 if(pending.status==='pending')await btn(p,'Xác nhận nhận tiền').waitFor();
 const canConfirm=await btn(p,'Xác nhận nhận tiền').isVisible();
 if(canConfirm){await btn(p,'Xác nhận nhận tiền').scrollIntoViewIfNeeded();await shot(p,'u6-pending')}
 return t.verdict(saved.status!=='cancelled'||pending.status!=='pending',
  {cancelResponse:r.status,invoice:saved.status,report:pending.status,amount:pending.amount,confirmButton:canConfirm});
});
await browser.close();
finish({engine,version:browser.version(),layouts,errors:errs});
