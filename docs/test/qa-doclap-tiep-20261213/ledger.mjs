import {start,engine,button,dialog,field,goto,verdict} from '../qa-doclap-20261213/runtime.mjs';
import {projectDirectory} from '../../../src/shared/project-paths.mjs';
import {join} from 'node:path';
import assert from 'node:assert/strict';
const {login,store,version,close,errors}=await start();
const log=data=>console.log(JSON.stringify(data));
log({engine,version});
const shots=process.env.TROZY_QA_SCREENSHOTS&&projectDirectory(process.env.TROZY_QA_SCREENSHOTS);
const shot=async(p,name)=>{if(shots)await p.screenshot({path:join(shots,engine+'-'+name+'.png'),animations:'disabled'});};
async function test(name,fn){
  try{await fn();}catch(e){log({inconclusive:name,reason:e.message.slice(0,430)});process.exitCode=2;}
}
const bootstrap=p=>p.evaluate(async()=> (await (await fetch('/api/bootstrap')).json()).data);
const send=(p,path,body,method='POST')=>p.evaluate(async({path,body,method})=>{
  const res=await fetch('/api/'+path,{method,headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
  return {status:res.status,data:await res.json()};
},{path,body,method});
async function loseFirst(page,path,submit){
  let first,code;
  await page.route('**/api/'+path,async r=>{
    first=r.request().postDataJSON();
    const res=await r.fetch();code=res.status();await r.abort('failed');
  },{times:1});
  await submit.click();
  await page.getByText(/Không kết nối được máy chủ Trozy/).first().waitFor();
  assert.ok(code>=200&&code<300);
  return {first,code};
}
async function save(page,path,submit,method='POST'){
  const [res]=await Promise.all([page.waitForResponse(r=>r.url().endsWith('/api/'+path)&&r.request().method()===method),submit.click()]);
  return {code:res.status(),payload:res.request().postDataJSON()};
}
async function csv(p,name){
 const [download]=await Promise.all([p.waitForEvent('download'),button(p,name).click()]);
 const chunks=[];for await(const chunk of await download.createReadStream())chunks.push(chunk);
 const data=Buffer.concat(chunks).toString('utf8').replace(/^\uFEFF/,'').trim();
 await download.delete();
 return {filename:download.suggestedFilename(),lines:data.split(/\r?\n/)};
}
try{
 const a=await login('chu',1366,850),b=await login('chu',1240,800);
 await test('parallel-edits',async()=>{
   const id='expense_02',expense=()=>store.get('transactions',id);
   const old=expense();
   const open=async p=>{
    await goto(p,'transactions','Sổ thu chi');
    await p.getByLabel('Từ ngày').fill('2026-10-01');
    await p.getByLabel('Đến ngày').fill('2026-10-31');
    await button(p.locator('tr').filter({hasText:old.description}),'Sửa').click();
    assert.equal(Number(await field(p,'amount').inputValue()),old.amount);
   };
   await open(a);await open(b);
   await field(a,'amount').fill('525000');
   await field(b,'description').fill('Đã thay khóa và bàn giao đủ chìa');
   const submit=p=>save(p,'transactions/'+id,dialog(p).locator('button[type=submit]'),'PATCH');
   const first=await submit(a);
   assert.equal(first.code,200);
   const updated=expense().amount;
   assert.equal(updated,525000);
   await shot(b,'edit-old');
   const second=await submit(b);
   log({id:'stale-transaction',start:old.amount,updated,staleSubmitted:second.payload.amount,keys:Object.keys(second.payload),status:second.code,final:expense().amount,description:expense().description});
   verdict('preserve-new-amount',expense().amount,525000);
   if(second.code===200)await dialog(b).waitFor({state:'detached'});
   else await b.keyboard.press('Escape');
  });
  await test('ledger-invalid',async()=>{
   await goto(a,'transactions','Sổ thu chi');
   await a.getByLabel('Từ ngày').fill('2026-10-31');
   await a.getByLabel('Đến ngày').fill('2026-10-01');
   await a.getByRole('alert').filter({hasText:'Ngày kết thúc phải'}).waitFor();
   const buttons=['Xuất sổ thu chi','Xuất Excel','In / lưu PDF'];
   const enabled=await Promise.all(buttons.map(label=>button(a,label).isEnabled()));
   await shot(a,'ledger-date');
   if(enabled[0])log({id:'inverted-export',...await csv(a,buttons[0])});
   verdict('invalid-period-blocked',enabled,[false,false,false]);
   await a.getByLabel('Đến ngày').fill('2026-10-31');
   await a.getByLabel('Từ ngày').fill('2026-10-01');
   const valid=await csv(a,buttons[0]);
   log({id:'valid-month-filter',filename:valid.filename,rows:valid.lines.length-1});
   verdict('valid-period-has-data',valid.lines.length>1,true);
  });
  await test('cash-basis',async()=>{
    const invoiceId='HD-10-101',bill=store.get('invoices',invoiceId),balance=bill.total-bill.paid;
    const amount=balance+400000;
    const payment=await send(a,'actions/payment-record',{invoiceId,amount,date:'2026-10-26',requestId:'october-overpay',method:'cash'});
    assert.equal(payment.data.creditAmount,400000);
    const refund=await send(a,'actions/credit-refund',{creditId:payment.data.id,amount:150000,method:'cash',note:'Hoàn bớt số dư',date:'2026-10-26',requestId:'october-back'});
    assert.equal(refund.status,200);
    const report=await login('chu',1280,850);
    await goto(report,'reports','Báo cáo tổng hợp');
    await report.getByLabel('Từ ngày').fill('2026-10-26');
    await report.getByLabel('Đến ngày').fill('2026-10-26');
    const data=await csv(report,'CSV');
    const cashRows=store.list('transactions').filter(r=>r.date==='2026-10-26');
    const net=cashRows.reduce((s,r)=>s+(r.type==='income'?1:-1)*r.amount,0);
    const parts=data.lines[1].split(',').map(v=>v.replaceAll('"',''));
    await shot(report,'cash-report');
    log({id:'credit-vs-cash',received:amount,allocated:balance,returned:150000,cashRows:cashRows.map(r=>[r.type,r.amount]),net,...data});
    verdict('cashflow',Number(parts[7]),net);
    verdict('cash-label-matches-net-collection',Number(parts[4]),net);
    await report.context().close();
  });
  verdict('page-errors',errors,[]);
}finally{await close();}
