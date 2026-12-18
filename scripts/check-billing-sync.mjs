// Run via scripts/run-project.mjs after a production build.
// TROZY_QA_DIST is an optional project-relative build path.
// TROZY_QA_PLAYWRIGHT accepts an installed module URL. TROZY_QA_CHROME selects an existing executable.
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {existsSync} from 'node:fs';
import {join} from 'node:path';
import {projectDirectory} from '../src/shared/project-paths.mjs';

const distPath=projectDirectory(process.env.TROZY_QA_DIST||'dist');
assert.ok(distPath&&existsSync(join(distPath,'index.html')),'Build the client before starting this check.');
Object.assign(process.env,{
  SMTP_HOST:'',SMTP_USER:'',SMTP_PASS:'',SMTP_FROM:'',GEMINI_API_KEY:'',GEMINI_API_KEYS:'',
  TROZY_PUBLIC_URL:'http://127.0.0.1',TROZY_AI_ENABLED:'false',TROZY_AI_AUTO_START:'false',
  TROZY_METER_READER_ENABLED:'false',TROZY_METER_AUTOMATIC_ENABLED:'false',TROZY_METER_VISION_FALLBACK:'false',
});
const {chromium}=await import(process.env.TROZY_QA_PLAYWRIGHT||'playwright');
const {createApp}=await import('../src/backend/server.mjs');
const app=createApp({dbPath:':memory:',distPath,seed:true,secureCookies:false});
const errors=[];
const button=(scope,name)=>scope.getByRole('button',{name,exact:true});
const click=(scope,name)=>button(scope,name).click();
const closed=locator=>locator.waitFor({state:'hidden'});
const invoice=()=>app.store.get('invoices','HD-10-101');
let browser;
try{
  app.server.listen(0,'127.0.0.1');
  await once(app.server,'listening');
  const base='http://127.0.0.1:'+app.server.address().port;
  browser=await chromium.launch({executablePath:process.env.TROZY_QA_CHROME||undefined,headless:true,
    args:['--disable-background-networking','--disable-component-update','--disable-breakpad','--no-first-run','--disable-crash-reporter']});
  async function login(role,width){
    const context=await browser.newContext({viewport:{width,height:844},timezoneId:'Asia/Ho_Chi_Minh',serviceWorkers:'block'});
    const page=await context.newPage();
    page.setDefaultTimeout(12000);
    page.on('pageerror',err=>errors.push(err.message));
    // No QR payload, screenshot, demo data or authentication request leaves loopback.
    await context.route('**/*',route=>{
      const url=new URL(route.request().url());
      if(url.origin===base)return route.continue();
      if(url.origin==='https://img.vietqr.io')return route.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg"/>'});
      return route.abort();
    });
    await page.goto(base);
    await page.locator('[autocomplete=username]').fill(role+'@trozy.vn');
    await page.locator('[autocomplete=current-password]').fill('Trozy@2026');
    await page.locator('.auth-submit').click();
    await page.locator('main h1').waitFor({state:'attached'});
    assert.equal(await page.getByRole('dialog').count(),0);
    return page;
  }
  const [owner,tenant]=await Promise.all([login('chu',1366),login('thue',390)]);
  const go=(page,route)=>page.evaluate(hash=>location.hash=hash,route);
  const qr=tenant.locator('img[alt^=VietQR]');
  const checkAmount=async amount=>{
    await qr.waitFor();
    assert.equal(new URL(await qr.getAttribute('src')).searchParams.get('amount'),String(amount));
  };
  await click(tenant,'Xem mã VietQR');
  await checkAmount(2037500);
  await tenant.context().setOffline(true);
  await closed(qr);
  await tenant.getByText(/Tạm ẩn mã QR/).waitFor();
  await go(owner,'invoices');
  const row=owner.locator('.bill-list tr').filter({hasText:'HD-10-101'});
  async function receive(amount){
    await click(row,'Ghi thu');
    const dialog=owner.getByRole('dialog');
    await dialog.locator('[name=amount]').fill(String(amount));
    await click(dialog,'Xác nhận đã nhận tiền');
    await closed(dialog);
  }
  await click(owner,'Một phần');
  await receive(1000000);
  await tenant.context().setOffline(false);
  await checkAmount(1037500);
  await receive(1037500);
  await closed(qr);
  assert.equal(invoice().paid,invoice().total);
  assert.match(await tenant.getByRole('dialog').innerText(),/Còn phải thanh toán\s*0/);
  console.log('PASS Offline protection, partial payment, reconnection and live settlement');

  await Promise.all([go(owner,'tickets'),go(tenant,'tickets')]);
  const count=app.store.list('tickets').length;
  // Drop the response only after the server commits. An ordinary blocked POST is a different case.
  await tenant.route('**/api/tickets',async route=>{
    assert.equal(route.request().method(),'POST');
    const response=await route.fetch();
    assert.ok(response.ok());
    await route.abort();
  },{times:1});
  await click(tenant,'Tạo yêu cầu');
  const dialog=tenant.getByRole('dialog');
  const title='QA mất phản hồi';
  await dialog.locator('[name=title]').fill(title);
  await dialog.locator('[name=body]').fill('Kiểm tra phiếu sau khi gửi lại.');
  await click(dialog,'Gửi yêu cầu');
  await dialog.getByRole('alert').waitFor();
  assert.equal(app.store.list('tickets').length,count+1);
  await click(dialog,'Gửi yêu cầu');
  await closed(button(tenant,'Gửi yêu cầu'));
  await owner.getByText(title,{exact:true}).first().waitFor();
  assert.equal(app.store.list('tickets').length,count+1);
  assert.deepEqual(errors,[]);
  console.log('PASS A lost POST response and retry create exactly one ticket in both sessions');
}finally{
  await browser?.close();
  await app.close();
}
