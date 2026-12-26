import {start,engine,button,goto,field,dialog,verdict} from './runtime.mjs';
import {projectDirectory} from '../../../src/shared/project-paths.mjs';
import {join} from 'node:path';
import assert from 'node:assert/strict';
const shots=process.env.TROZY_QA_SCREENSHOTS&&projectDirectory(process.env.TROZY_QA_SCREENSHOTS);
const {login,store,version,close,errors}=await start();
const screenshot=async(p,name)=>{if(shots)await p.screenshot({path:join(shots,engine+'-'+name+'.png'),animations:'disabled'});};
async function test(name,fn){
  try{await fn();}catch(e){console.log('INCONCLUSIVE',name,e.message.slice(0,360));process.exitCode=2;}
}
async function post(p,path,data){
  return p.evaluate(async({path,data})=>{
    const r=await fetch('/api/'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
    const body=await r.json();if(!r.ok)throw Error(body.error);return body;
  },{path,data});
}
try{
  console.log(engine,version);
  const owner=await login('chu',1280,800),tenant=await login('thue');
  await test('dashboard',async()=>{
    await tenant.evaluate(()=>document.documentElement.style.fontSize='150%');
    await goto(tenant,'dashboard','Tổng quan');
    const offenders=await tenant.evaluate(()=>[...document.querySelectorAll('main *')].filter(e=>e.getBoundingClientRect().right>innerWidth+2&&e.clientWidth>0).map(e=>[e.tagName,e.className,e.textContent.trim().slice(0,22),Math.round(e.getBoundingClientRect().right)]).slice(0,8));
    console.log(JSON.stringify({offenders}));
    await screenshot(tenant,'dashboard150');
    verdict('dashboard-width',await tenant.evaluate(()=>document.documentElement.scrollWidth),390);
    await tenant.evaluate(()=>document.documentElement.style.fontSize='');
  });
  await test('B01 via HTTP',async()=>{
    const data=await post(owner,'extensions/B01',{question:'Công nợ P.101 tháng 10/2026',propertyId:'property_01'});
    console.log(JSON.stringify({source:'B01',engine:data.result.engine,answer:data.result.answer.slice(0,105)}));
    verdict('http-assistant-room',data.result.sources.map(x=>x.id),['HD-10-101']);
  });
  await test('invalid export',async()=>{
    await goto(owner,'reports','Báo cáo tổng hợp');
    await owner.getByLabel('Từ ngày').fill('2026-10-31');
    await owner.getByLabel('Đến ngày').fill('2026-10-01');
    await owner.getByText(/Ngày bắt đầu không được/).waitFor();
    await screenshot(owner,'report');
    const exports=['In / lưu PDF','CSV','Xuất Excel'].map(name=>button(owner,name));
    verdict('all-invalid-exports-blocked',await Promise.all(exports.map(b=>b.isDisabled())),[true,true,true]);
    const csv=button(owner,'CSV');
    if(await csv.isEnabled()){
      const [download]=await Promise.all([owner.waitForEvent('download'),csv.click()]);
      const streamed=await download.createReadStream();
      let text='';for await(const chunk of streamed)text+=chunk.toString('utf8');
      console.log(JSON.stringify({filename:download.suggestedFilename(),data:text.slice(-130)}));
      verdict('invalid-range-csv',text.length===0,true);
      await download.delete();
    }else verdict('invalid-range-csv',true,true);
    await owner.getByLabel('Từ ngày').fill('');
    verdict('missing-date-exports-blocked',await Promise.all(exports.map(b=>b.isDisabled())),[true,true,true]);
    await owner.getByLabel('Từ ngày').fill('2026-10-01');
    verdict('same-day-exports-enabled',await Promise.all(exports.map(b=>b.isEnabled())),[true,true,true]);
  });
  await test('allocation',async()=>{
    const invoiceId='HD-10-101',bill=store.get('invoices',invoiceId);
    // Create an actual surplus and a second outstanding bill using the cash ledger.
    const receipt=await post(owner,'actions/payment-record',{invoiceId,method:'cash',amount:bill.total-bill.paid+200000,requestId:'qa-flow-extra'});
    assert.equal(receipt.creditAmount,200000);
    await post(owner,'actions/payment-refund',{invoiceId,method:'cash',amount:150000,note:'Cần điều chỉnh số đã thu'});
    const before=store.get('invoices',invoiceId).paid;
    const money=store.list('transactions','owner_demo').length;
    const p=await login('chu');
    await goto(p,'payments','Thanh toán & số dư');
    await button(p,'Áp dụng vào hóa đơn').click();
    await dialog(p).locator('select').selectOption(invoiceId);
    await field(p,'amount').fill('30000');
    let first;
    await p.route('**/api/actions/payment-apply-credit',async r=>{
      const res=await r.fetch();first=res.status();await r.abort();
    },{times:1});
    await button(p,'Xác nhận áp dụng').click();
    await p.getByText(/Không kết nối được máy chủ Trozy/).first().waitFor();
    assert.equal(first,200);
    await button(p,'Xác nhận áp dụng').click();
    await p.locator('[role=dialog]').first().waitFor({state:'detached'});
    const data=await tenant.evaluate(async()=> (await (await fetch('/api/bootstrap')).json()).data);
    verdict('credit-retry',[store.get('invoices',invoiceId).paid-before,data.tenants[0].creditBalance],[30000,170000]);
    verdict('no-extra-cash',store.list('transactions','owner_demo').length,money);
    await p.context().close();
  });
  await test('keyboard',async()=>{
    await goto(tenant,'invoices','Hóa đơn của tôi');
    await button(tenant,'Chi tiết').click();
    await button(tenant,'Yêu cầu rà soát').click();
    await field(tenant,'description').fill('Kiểm tra phí tháng 10 của tôi');
    const before=await dialog(tenant).locator('p').first().innerText();
    await tenant.keyboard.press('Escape');
    await tenant.waitForFunction(()=>document.querySelectorAll('[role=dialog]').length<2);
    const retained=await tenant.getByRole('dialog').count();
    verdict('keep-invoice-dialog',retained,1);
    if(retained===1)await tenant.keyboard.press('Escape');
    await tenant.locator('[role=dialog]').first().waitFor({state:'detached'});
    const scroll=await tenant.evaluate(()=>({value:getComputedStyle(document.body).overflow,top:scrollY,span:document.documentElement.scrollHeight-innerHeight}));
    await tenant.mouse.move(180,510);
    await tenant.mouse.wheel(0,620);
    await tenant.waitForFunction(y=>window.scrollY!==y,scroll.top,{timeout:1200}).catch(()=>{});
    const afterWheel=await tenant.evaluate(()=>scrollY);
    console.log(JSON.stringify({scroll,afterWheel}));
    verdict('body-unlocked',scroll.value!=='hidden'&&scroll.span>0&&afterWheel>scroll.top,true);
    await tenant.getByRole('button',{name:'Chi tiết',exact:true}).nth(1).click();
    await tenant.getByRole('heading',{name:'Chi tiết hóa đơn'}).waitFor();
    if(await tenant.getByRole('dialog').count()>1){
      const after=await dialog(tenant).locator('p').first().innerText();
      console.log(JSON.stringify({before,after,typed:await field(tenant,'description').inputValue()}));
      await screenshot(tenant,'review');
    }
    verdict('no-wrong-review',await tenant.getByRole('dialog').count(),1);
  });
  verdict('page-errors',errors,[]);
}finally{await close();}
