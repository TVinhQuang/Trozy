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
import {today} from '../../../src/backend/model.mjs';
const day=new Date(Date.parse(today())+86400000).toISOString().slice(0,10);
try{
 const tenant=await login('thue',320,700),owner=await login('chu',1280,850);
 const width=()=>tenant.evaluate(()=>document.documentElement.scrollWidth);
 await test('ticket-text',async()=>{
   await goto(tenant,'dashboard','Tổng quan');
   await tenant.evaluate(()=>document.fonts.ready);
   const before=await width();
   await goto(tenant,'tickets','Yêu cầu hỗ trợ');
   const ticket='Kiểm tra chứng từ '+('ABC2026121310010'.repeat(4));
   await button(tenant,'Tạo yêu cầu').click();
   await field(tenant,'title').fill(ticket);
   await field(tenant,'body').fill('Đối chiếu mã tham chiếu này giúp tôi.');
   const reply=await save(tenant,'tickets',button(tenant,'Gửi yêu cầu'));
   assert.equal(reply.code,201);
   await dialog(tenant).getByRole('heading',{name:ticket,exact:true}).waitFor();
   await tenant.keyboard.press('Escape');
   await dialog(tenant).waitFor({state:'detached'});
   await goto(tenant,'dashboard','Tổng quan');
   const link=tenant.getByRole('button',{name:'Hỗ trợ · '+ticket,exact:true});
   await link.waitFor();
   await link.evaluate(b=>b.scrollIntoView({block:'center',behavior:'instant'}));
   const after=await width();
   await shot(tenant,'long-ticket');
   const wrapped=await link.evaluate(b=>{b.style.overflowWrap='anywhere';return document.documentElement.scrollWidth;});
   log({id:'one-variable',chars:ticket.length,before,after,wrapped,code:reply.code});
   verdict('valid-ticket-does-not-widen-dashboard',after,before);
   await link.evaluate(b=>b.style.removeProperty('overflow-wrap'));
 });
 await test('duration',async()=>{
   await goto(tenant,'amenities','Tiện ích dùng chung');
   await tenant.getByText(/Mỗi lượt tối đa 60 phút/).waitFor();
   const book=async(start,end)=>{
    await button(tenant,'Đặt lịch').click();
    await field(tenant,'date').fill(day);
    await field(tenant,'startTime').fill(start);await field(tenant,'endTime').fill(end);
    const result=await save(tenant,'bookings',button(tenant,'Xác nhận đặt lịch'));
    if(result.code===201)await dialog(tenant).waitFor({state:'detached'});
    else await tenant.keyboard.press('Escape');
    return result.code;
   };
   const exact=await book('07:00','08:00'),over=await book('08:00','09:01'),extended=await book('11:00','17:00');
   log({id:'duration-minutes',minutes:[60,61,360],statuses:[exact,over,extended],description:store.get('amenities','amenity_01').description});
   verdict('sixty-minute-limit',[exact===201,over===201,extended===201],[true,false,false]);
   await tenant.getByLabel('Ngày sử dụng tiện ích').fill(day);
   await shot(tenant,'hours');
 });
 await test('deadline',async()=>{
   const data={type:'refund',amount:3500000,contractId:'contract_01',date:today(),note:'Hoàn đủ một lần'};
   const path='actions/deposit-record';
   const n=store.list('deposits').length;
   const a=await send(owner,path,data),b=await send(owner,path,data);
   verdict('no-deposit-below-zero',[a.status,b.status,store.list('deposits').length-n],[200,400,1]);
   const input={contractId:'contract_01',type:'receipt',amount:200000,date:today(),note:'Cùng lượt nhập',requestId:'one-intent'};
   const parallel=await Promise.all([send(owner,path,input),send(owner,path,input)]);
   log({id:'deposit-two-simultaneous',sameRequestId:true,statuses:parallel.map(r=>r.status),distinctDepositIds:new Set(parallel.map(r=>r.data.id)).size});
   verdict('one-receipt-same-id',store.list('deposits').length-n-1,1);
 });
 verdict('page-errors',errors,[]);
}finally{await close();}
