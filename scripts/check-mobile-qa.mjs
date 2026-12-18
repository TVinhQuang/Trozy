// Run with scripts/run-project.mjs after a production build. Local HTTP and in-memory fixtures only.
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {existsSync} from 'node:fs';
import {join} from 'node:path';
import {projectDirectory} from '../src/shared/project-paths.mjs';

const engine=process.argv[2]||'chrome';
assert.ok(['chrome','webkit'].includes(engine));
const distPath=projectDirectory(process.env.TROZY_QA_DIST||'dist');
assert.ok(distPath&&existsSync(join(distPath,'index.html')),'Build the client before this test.');
const output=process.env.TROZY_QA_SCREENSHOTS && projectDirectory(process.env.TROZY_QA_SCREENSHOTS);
Object.assign(process.env,{
  SMTP_HOST:'',SMTP_USER:'',SMTP_PASS:'',SMTP_FROM:'',GEMINI_API_KEY:'',GEMINI_API_KEYS:'',
  TROZY_PUBLIC_URL:'http://127.0.0.1',TROZY_AI_ENABLED:'false',TROZY_AI_AUTO_START:'false',
  TROZY_METER_READER_ENABLED:'false',TROZY_METER_AUTOMATIC_ENABLED:'false',TROZY_METER_VISION_FALLBACK:'false',
  PLAYWRIGHT_BROWSERS_PATH:projectDirectory('.cache/playwright'),
});
const {chromium,webkit}=await import(process.env.TROZY_QA_PLAYWRIGHT||'playwright');
const {createApp}=await import('../src/backend/server.mjs');
const titles={
  dashboard:'Tổng quan',rooms:'Quản lý phòng trọ',readings:'Chỉ số điện nước',invoices:'Hóa đơn & thu tiền',
  payments:'Thanh toán & số dư',contracts:'Hợp đồng thuê',issues:'Bảo trì & sự cố',services:'Dịch vụ & phụ phí',
  assets:'Tài sản & thiết bị',vehicles:'Phương tiện & chỗ đỗ',amenities:'Tiện ích dùng chung',
  handovers:'Bàn giao & trả phòng',deposits:'Tiền cọc & hoàn cọc',insights:'Tiêu thụ điện nước',
  notifications:'Thông báo',tickets:'Yêu cầu hỗ trợ',documents:'Tài liệu & nội quy',assistant:'Trợ lý Trozy',profile:'Tài khoản của tôi',
};
const screens={
  chu:{...titles,properties:'Cơ sở nhà trọ',tenants:'Người thuê',transactions:'Sổ thu chi',reports:'Báo cáo tổng hợp',settings:'Cài đặt'},
  thue:{...titles,rooms:'Phòng của tôi',readings:'Điện nước phòng của tôi',invoices:'Hóa đơn của tôi'},
};
const sizes=[[390,844],[320,680],[640,420],[768,1024],[1440,900]];

async function openPage(page,route,title){
  await page.evaluate(hash=>location.hash=hash,route);
  await page.waitForFunction(expected=>document.querySelector('main:not([aria-busy=true]) h1')?.textContent.trim()===expected,title);
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
}

function measure(){
  const visible=e=>e.clientWidth>0&&e.getClientRects().length>0;
  const overflow=e=>visible(e)&&e.scrollWidth>e.clientWidth+2;
  const cells=[...document.querySelectorAll('main td, main td :is(button,span,b,a,.row-actions), main th[scope=row]')];
  return {
    body:document.documentElement.scrollWidth-innerWidth,
    tables:[...document.querySelectorAll('main table')].filter(visible).length,
    scroll:[...document.querySelectorAll('.table-scroll,.room-summary-scroll,.table-wrap')].filter(overflow).length,
    clip:cells.filter(overflow).map(e=>[e.tagName,e.className,e.scrollWidth-e.clientWidth]),
  };
}

async function network(page,context,app){
  await openPage(page,'tickets',titles.tickets);
  const button=name=>page.getByRole('button',{name,exact:true});
  const form=page.locator('[role=dialog] form');
  const title='QA thử lại sau khi mất kết nối',body='Xin kiểm tra nội dung hợp đồng và phản hồi.';
  const count=()=>app.store.list('tickets','owner_demo').filter(t=>t.title===title).length;
  await button('Tạo yêu cầu').click();
  await form.locator('[name=title]').fill(title);
  await form.locator('[name=body]').fill(body);
  await context.setOffline(true);
  await button('Gửi yêu cầu').click();
  await form.locator('[role=alert]').waitFor();
  assert.equal(count(),0);
  assert.equal(await form.locator('[name=body]').inputValue(),body);
  await context.setOffline(false);

  const statuses=[];
  await page.route('**/api/tickets',async route=>{
    if(route.request().method()!=='POST')return route.continue();
    const response=await route.fetch();
    statuses.push(response.status());
    if(statuses.length===1)return route.abort('failed'); // Server already committed.
    await new Promise(resolve=>setTimeout(resolve,1200));
    await route.fulfill({response});
  });
  await button('Gửi yêu cầu').click();
  await page.waitForFunction(()=>document.querySelector('[role=dialog] form [role=alert]')&&
    !document.querySelector('[role=dialog] form button:disabled'));
  assert.equal(count(),1);
  assert.equal(await form.locator('[name=title]').inputValue(),title);
  await button('Gửi yêu cầu').click();
  assert.ok(await form.locator('button:disabled').count());
  await form.locator('[name=title]').waitFor({state:'detached'});
  await page.getByText(title,{exact:true}).first().waitFor();
  assert.deepEqual(statuses,[201,201]);
  assert.equal(count(),1);
  return {offlineDraft:true,lostResponse:true,delayMs:1200,statuses,records:count()};
}

async function largeList(page,store){
  const baseRoom=store.get('rooms','room_101');
  const existing=store.list('rooms','owner_demo').filter(row=>row.propertyId===baseRoom.propertyId).length;
  store.transaction(()=>{
    for(let i=existing+1;i<=2000;i++){
      store.put('rooms',{...baseRoom,id:'load-'+i,code:'QA-'+i,status:'vacant',amenities:'Thiết bị thử '+('X'.repeat(90))});
    }
  });
  await page.setViewportSize({width:320,height:680});
  await page.reload();
  await openPage(page,'rooms',titles.rooms);
  const next=page.getByRole('button',{name:'Trang phòng sau'}).first();
  await next.waitFor();
  const rows=page.locator('tr[data-room-id]');
  assert.equal(await rows.count(),20);
  assert.ok((await page.locator('.room-pagination').first().innerText()).includes('2000'));
  await next.click();
  await page.locator('.room-pagination').first().getByText(/21–40/).waitFor();
  const search=page.getByLabel('Tìm phòng',{exact:true});
  await search.fill('QA-2000');
  await page.locator('tr[data-room-id="load-2000"]').waitFor();
  assert.equal(await rows.count(),1);
  const stats=await page.evaluate(measure);
  assert.equal(stats.scroll,0);
  assert.deepEqual(stats.clip,[]);
  assert.equal(stats.body,0);
  return {rooms:2000,rowsPerPage:20,filtered:1,unbrokenText:90};
}

const app=createApp({dbPath:':memory:',distPath,seed:true,secureCookies:false});
let browser;
try {
  app.server.listen(0,'127.0.0.1');
  await once(app.server,'listening');
  const base='http://127.0.0.1:'+app.server.address().port;
  browser=engine==='chrome'?await chromium.launch({executablePath:process.env.TROZY_QA_CHROME||undefined,headless:true,
    args:['--disable-background-networking','--disable-component-update','--disable-breakpad','--no-first-run','--disable-crash-reporter']})
    :await webkit.launch({headless:true});
  const report={engine,version:browser.version(),errors:[],results:[]};
  for(const [role,routes] of Object.entries(screens)){
    const ctx=await browser.newContext({locale:'vi-VN',timezoneId:'Asia/Ho_Chi_Minh',viewport:{width:390,height:844},
      hasTouch:true,serviceWorkers:'block',reducedMotion:'reduce'});
    await ctx.route('**/*',r=>r.request().url().startsWith(base+'/')?r.continue():r.abort());
    const page=await ctx.newPage();
    page.setDefaultTimeout(12000);
    page.on('pageerror',err=>report.errors.push([role,page.url().split('#')[1],err.message]));
    await page.goto(base);
    await page.locator('[autocomplete=username]').fill(role+'@trozy.vn');
    await page.locator('[autocomplete=current-password]').fill('Trozy@2026');
    await page.locator('.auth-submit').click();
    await page.locator('main h1').first().waitFor();
    for(const [width,height] of sizes){
      await page.setViewportSize({width,height});
      for(const [route,title] of Object.entries(routes)){
        await openPage(page,route,title);
        report.results.push({role,route,width,height,...await page.evaluate(measure)});
        if(output&&[390,1440].includes(width)&&['rooms','contracts','payments','services','tickets'].includes(route)){
          const first=page.locator('main table:visible tbody tr').first();
          if(await first.count())await first.evaluate(e=>e.scrollIntoView({block:'center'}));
          await page.screenshot({path:join(output,engine+'-'+width+'-'+role+'-'+route+'.png'),animations:'disabled'});
        }
      }
    }
    if(role==='thue')report.network=await network(page,ctx,app);
    else report.largeList=await largeList(page,app.store);
    await ctx.close();
  }
  console.log(JSON.stringify(report));
  assert.equal(report.results.length,43*sizes.length);
  assert.deepEqual(report.errors,[]);
  assert.deepEqual(report.results.filter(s=>s.body>1||s.width<=900&&(s.scroll||s.clip.length)),[]);
}finally{
  await browser?.close();
  await app.close();
}
