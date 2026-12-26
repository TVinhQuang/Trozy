import {start,engine,button,dialog,field,goto,verdict} from './runtime.mjs';
import {today} from '../../../src/backend/db.mjs';
import assert from 'node:assert/strict';
const {login,store,errors,version,close}=await start();
async function post(page,path,body){
  return page.evaluate(async({path,body})=>{
    const response=await fetch('/api/'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
    const data=await response.json();
    return {code:response.status,id:data.id,message:data.error,status:data.status};
  },{path,body});
}
const dateOffset=days=>new Date(Date.parse(today())+days*86400000).toISOString().slice(0,10);
try{
  console.log(engine,version);
  const tenant=await login('thue'),owner=await login('chu');
  await goto(tenant,'amenities','Tiện ích dùng chung');
  const used=()=>store.list('bookings','owner_demo').filter(b=>b.status==='confirmed');
  const confirm='Xác nhận đặt lịch';
  const first=async day=>{
    await button(tenant,'Đặt lịch').click();
    await field(tenant,'date').fill(day);
    await field(tenant,'startTime').fill('08:00');
    await field(tenant,'endTime').fill('09:00');
  };
  const send=async()=>{
    const [r]=await Promise.all([tenant.waitForResponse(r=>r.url().endsWith('/api/bookings')&&r.request().method()==='POST'),button(tenant,confirm).click()]);
    if(r.ok())await tenant.locator('[role=dialog]').first().waitFor({state:'detached'});
    else await button(tenant,'Đóng').click();
    return r.status();
  };
  await first(dateOffset(-1));
  const pastStatus=await send();
  console.log(JSON.stringify({pastStatus,pastConfirmed:used().filter(b=>b.date===dateOffset(-1)).length}));
  verdict('past-user-booking',used().filter(b=>b.date===dateOffset(-1)).length,0);
  const day=dateOffset(1);
  await first(day);
  let firstStatus;
  await tenant.route('**/api/bookings',async r=>{
    const res=await r.fetch();firstStatus=res.status();await r.abort();
  },{times:1});
  await button(tenant,confirm).click();
  await tenant.getByText(/Không kết nối được máy chủ Trozy/).first().waitFor();
  assert.equal(firstStatus,201);
  await send();
  const matches=used().filter(b=>b.date===day&&b.startTime==='08:00');
  verdict('booking-retry',matches.length,1);
  const book=(id,start='08:00',end='09:00',date=day)=>post(owner,'bookings',{propertyId:'property_01',amenityId:'amenity_01',tenantId:id,date,startTime:start,endTime:end});
  const other=await book('tenant_02');
  console.log(JSON.stringify({other}));
  verdict('available-second-slot',other.code,201);
  const adjacent=await book('tenant_02','09:00','10:00');
  verdict('adjacent-booking',adjacent.code,201);
  const cancel=await post(tenant,'actions/booking-cancel',{id:matches[0].id});
  verdict('cancel',cancel.status,'cancelled');
  // The second tenant now holds a slot. A third tenant can claim the one released.
  const duplicate=await book('tenant_02');
  verdict('same-tenant-same-time',duplicate.code,409);
  const retry=await book('tenant_03');
  verdict('released-slot',retry.code,201);
  const nextDay=dateOffset(2);
  const races=await Promise.all(['tenant_01','tenant_02','tenant_03'].map(id=>book(id,'11:00','12:00',nextDay)));
  verdict('three-for-two',races.map(r=>r.code).sort(),[201,201,409]);
  const bad=await book('tenant_02','24:00','25:00');
  verdict('bad-clock',bad.code,400);

  // The other party resolves the conversation while a reply form is open.
  await goto(tenant,'tickets','Yêu cầu hỗ trợ');
  await button(tenant,'Mở trao đổi').click();
  const body='Đang trao đổi thì chủ trọ vừa đóng yêu cầu.';
  await field(tenant,'reply').fill(body);
  const ticket=()=>store.get('tickets','ticket_01');
  const before=ticket().messages.length;
  const resolved=await post(owner,'actions/ticket-transition',{id:'ticket_01',status:'resolved'});
  assert.equal(resolved.status,'resolved');
  const sendButton=button(dialog(tenant),'Gửi phản hồi');
  if(await sendButton.isVisible()){
    const [reply]=await Promise.all([tenant.waitForResponse(r=>r.url().endsWith('/actions/ticket-reply')),sendButton.click()]);
    console.log(JSON.stringify({reply:reply.status(),previous:before,current:ticket().messages.length,state:ticket().status}));
  }
  verdict('closed-reply',ticket().messages.length===before||ticket().status!=='resolved',true);
  const opened=await post(tenant,'actions/ticket-transition',{id:'ticket_01',status:'open'});
  verdict('reopen',opened.status,'open');
  const message=await post(owner,'actions/ticket-reply',{id:'ticket_01',body:'Đã nhận, sẽ kiểm tra lại.'});
  verdict('owner-response',[message.code,ticket().messages.at(-1).authorId],[200,'owner_demo']);
  verdict('page-errors',errors,[]);
}finally{await close();}
