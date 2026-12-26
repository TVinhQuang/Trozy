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
const held=rows=>rows.filter(r=>r.contractId==='contract_01').reduce((sum,d)=>sum+(d.type==='receipt'?d.amount:-d.amount),0);
const ownDeposits=()=>store.list('deposits','owner_demo');
try{
  const owner=await login('chu',1366,850),tenant=await login('thue');
  await goto(owner,'deposits','Tiền cọc & hoàn cọc');
  for(const type of ['refund','deduction','receipt'])await test('deposit-'+type,async()=>{
    const before=held(ownDeposits()),count=ownDeposits().length;
    await button(owner,'Ghi nhận cọc').click();
    await field(owner,'contractId').selectOption('contract_01');
    await field(owner,'type').selectOption(type);
    await field(owner,'amount').fill('100000');
    await field(owner,'note').fill('Đối chiếu một giao dịch cọc '+type);
    const submit=dialog(owner).locator('button[type=submit],form button:not([type])').last();
    const path='actions/deposit-record';
    const {first,code}=await loseFirst(owner,path,submit);
    if(type==='refund')await shot(owner,'deposit-lost');
    const recorded=held(ownDeposits());
    const repeat=await save(owner,path,submit);
    assert.deepEqual(first,repeat.payload);
    await dialog(owner).waitFor({state:'detached'});
    const after=held(ownDeposits()),view=await bootstrap(tenant);
    const expected=before+(type==='receipt'?100000:-100000);
    log({type,before,recorded,after,tenant:held(view.deposits),samePayload:true,keys:Object.keys(first),codes:[code,repeat.code]});
    verdict('one-deposit-'+type,[ownDeposits().length-count,recorded,after,held(view.deposits)],[1,expected,expected,expected]);
  });
  await test('tenant-view',async()=>{
    await goto(tenant,'deposits','Tiền cọc & hoàn cọc');
    await shot(tenant,'deposits');
    verdict('no-deposit-action-for-tenant',await button(tenant,'Ghi nhận cọc').count(),0);
    const n=ownDeposits().length;
    const over=await send(owner,'actions/deposit-record',{contractId:'contract_01',type:'refund',amount:held(ownDeposits())+1,note:'Thử giới hạn cọc'});
    verdict('over-balance',[over.status,ownDeposits().length-n],[400,0]);
  });
  await test('reloaded-form',async()=>{
    const start=store.get('invoices','HD-10-101').paid;
    const path='actions/payment-refund';
    const form=async()=>{
      await goto(owner,'invoices','Hóa đơn & thu tiền');
      await button(owner.locator('tr').filter({hasText:'HD-10-101'}).first(),'Chi tiết').click();
      await button(owner,'Hoàn tiền hóa đơn').click();
      await field(owner,'method').selectOption('cash');
      await field(owner,'amount').fill('23000');
      await field(owner,'note').fill('Một khoản hoàn sau khi đăng nhập lại');
      return button(dialog(owner),'Xác nhận');
    };
    const submit=await form(),{first}=await loseFirst(owner,path,submit);
    const retry=await save(owner,path,submit);
    assert.deepEqual(first,retry.payload);
    await dialog(owner).waitFor({state:'detached'});
    verdict('same-form-ack-lost',start-store.get('invoices','HD-10-101').paid,23000);
    const other=await login('chu',1366,850);
    await goto(other,'invoices','Hóa đơn & thu tiền');
    const lost=await loseFirst(owner,path,await form());
    const beforeReload=store.get('invoices','HD-10-101').paid;
    await owner.reload();await owner.locator('main h1').first().waitFor();
    const replay=await save(owner,path,await form());
    const {requestId:a,...p}=lost.first,{requestId:b,...q}=replay.payload;
    assert.deepEqual(p,q);
    const view=await bootstrap(tenant);
    log({id:'reload-new-intent',differentId:a!==b,identicalFields:true,code:replay.code,additional:beforeReload-store.get('invoices','HD-10-101').paid,
      tenantChange:start-view.invoices.find(i=>i.id==='HD-10-101').paid});
    await other.context().close();
  });
  verdict('page-errors',errors,[]);
}finally{await close();}
