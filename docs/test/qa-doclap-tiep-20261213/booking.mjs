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
import {today} from '../../../src/backend/model.mjs';
const day=new Date(Date.parse(today())+86400000).toISOString().slice(0,10);
try{
 const owner=await login('chu',1280,850),tenant=await login('thue',390,844);
 const filter=p=>p.getByLabel('Ngày sử dụng tiện ích');
 const target=p=>p.locator('tr').filter({hasText:'08:00 – 09:00'});
 const revision=p=>p.evaluate(async()=> (await (await fetch('/api/tenant/updates')).json()).revision);
 const nextPoll=async p=>{
  const response=await p.waitForResponse(r=>r.url().endsWith('/api/tenant/updates')&&r.status()===200,{timeout:12500});
  return (await response.json()).revision;
 };
 await test('two-sessions',async()=>{
   await goto(tenant,'amenities','Tiện ích dùng chung');
   await button(tenant,'Đặt lịch').click();
   await field(tenant,'date').fill(day);
   await field(tenant,'startTime').fill('08:00');
   await field(tenant,'endTime').fill('09:00');
   await button(tenant,'Xác nhận đặt lịch').click();
   await dialog(tenant).waitFor({state:'detached'});
   const row=store.list('bookings','owner_demo').find(b=>b.date===day&&b.tenantId==='tenant_01');
   assert.equal(row.status,'confirmed');
   log({id:'after-save',day,filter:await filter(tenant).inputValue(),visible:await target(tenant).count()});
   verdict('show-new-booking',await target(tenant).count(),1);
   await filter(tenant).fill(day);
   await target(tenant).waitFor();
   await target(tenant).evaluate(r=>r.scrollIntoView({block:'center'}));
   const before=await revision(tenant);
   await tenant.bringToFront();
   const response=await send(owner,'actions/booking-cancel',{id:row.id});
   assert.equal(response.data.status,'cancelled');
   const start=Date.now(),poll1=await nextPoll(tenant),poll2=await nextPoll(tenant);
   const canonical=(await bootstrap(tenant)).bookings.find(r=>r.id===row.id);
   const visible=await target(tenant).count();
   log({id:'after-owner-cancel',elapsedMs:Date.now()-start,visibility:await tenant.evaluate(()=>document.visibilityState),bothChecksUnchanged:before===poll1&&before===poll2,api:canonical?.status,visible,ui:visible?(await target(tenant).innerText()).slice(-160):''});
   verdict('cancel-propagated-after-two-polls',visible,0);
   await shot(tenant,'booking-after-cancel');
   await tenant.reload();await goto(tenant,'amenities','Tiện ích dùng chung');
   await filter(tenant).fill(day);
   verdict('hidden-after-reload',await target(tenant).count(),0);
   await tenant.getByRole('checkbox',{name:'Hiện lịch đã huỷ'}).check();
   verdict('cancelled-after-reload',await target(tenant).getByText('Đã huỷ').count(),1);
 });
 await test('overlaps',async()=>{
   const book=(p,tenantId,startTime,endTime)=>send(p,'bookings',{amenityId:'amenity_01',tenantId,date:day,startTime,endTime,requestId:crypto.randomUUID()});
   const statuses=[];
   for(const [p,id,start,end] of [[tenant,'tenant_01','11:00','12:00'],[tenant,'tenant_01','11:00','12:00'],[tenant,'tenant_01','11:01','11:59'],[owner,'tenant_02','11:30','12:00'],[owner,'tenant_02','12:00','13:00']]){
     statuses.push((await book(p,id,start,end)).status);
   }
   log({id:'overlap-policy',statuses,confirmed:store.list('bookings','owner_demo').filter(b=>b.status==='confirmed').map(r=>[r.tenantId,r.startTime,r.endTime])});
   verdict('exact-and-adjacent',[statuses[0],statuses[1],statuses[4]],[201,409,201]);
 });
 verdict('page-errors',errors,[]);
}finally{await close();}
