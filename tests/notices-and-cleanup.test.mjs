import assert from 'node:assert/strict';
import {once} from 'node:events';
import test from 'node:test';
import {createApp} from '../src/backend/server.mjs';
import {today,now} from '../src/backend/model.mjs';

const site={ownerId:'owner_demo',propertyId:'property_01'};
const png=Buffer.from('89504e470d0a1a0a0000000d49484452','hex').toString('base64');
async function fixture(t){
  const app=createApp({dbPath:':memory:',seed:true});t.after(()=>app.close());
  app.server.listen(0,'127.0.0.1');await once(app.server,'listening');
  const base='http://127.0.0.1:'+app.server.address().port,{store}=app;
  const call=async(cookie,path,body,method=body?'POST':'GET')=>{
    const response=await fetch(base+'/api'+path,{method,headers:{'Content-Type':'application/json',cookie},body:body&&JSON.stringify(body)});
    return {status:response.status,cookie:response.headers.get('set-cookie')?.split(';')[0],body:response.headers.get('content-type')?.includes('json')?await response.json():null};
  };
  const ok=async(...input)=>{const result=await call(...input);assert.ok(result.status<300,`${input[1]}: ${result.status} ${result.body?.error}`);return result.body;};
  const login=async(email,password='Trozy@2026')=>(await call('','/auth/login',{email,password})).cookie;
  const account=(id,email)=>store.db.prepare("INSERT INTO users(id,name,email,password_hash,role,verified,created_at) SELECT ?,'Hà',?,password_hash,'tenant',1,created_at FROM users WHERE id='user_tenant'").run(id,email);
  const act=(cookie,name,body)=>ok(cookie,'/actions/'+name,body);
  // What a step told whom, and who was queued an email about it.
  const told=async work=>{
    const before=new Set(store.list('notifications','owner_demo').map(row=>row.id));
    await work();await new Promise(resolve=>setImmediate(()=>setImmediate(resolve)));
    const rows=store.list('notifications','owner_demo').filter(row=>!before.has(row.id)&&!row.automatic);
    const mail=store.db.prepare('SELECT notification_id,user_id FROM notification_mail_outbox').all();
    return rows.map(row=>({title:row.title,to:row.recipientUserId||row.tenantId,mail:mail.filter(item=>item.notification_id===row.id).map(item=>item.user_id)}));
  };
  store.put('contracts',{...store.get('contracts','contract_01'),endDate:'2099-12-31'});
  return {store,call,ok,act,login,account,told,owner:await login('chu@trozy.vn'),tenant:await login('thue@trozy.vn')};
}

test('UC25 UC35 UC56 · the landlord is told and mailed about each new request',async t=>{
  const {tenant,ok,told}=await fixture(t);
  const send=body=>()=>ok(tenant,'/tickets',{body:'Nhờ chủ trọ xem giúp nội dung này.',...body});
  const expected=title=>[{title,to:'owner_demo',mail:['owner_demo']}];
  assert.deepEqual(await told(send({title:'Hỏi phí gửi xe',category:'Khác',submissionId:'s-1'})),expected('Yêu cầu hỗ trợ mới'));
  assert.deepEqual(await told(send({title:'Rà soát hóa đơn',category:'Invoice review',invoiceId:'HD-10-101',submissionId:'s-2'})),expected('Yêu cầu rà soát hóa đơn mới'));
  assert.deepEqual(await told(send({title:'Đề nghị gia hạn',category:'renew',contractId:'contract_01',submissionId:'s-3'})),expected('Đề nghị hợp đồng mới'));
});

test('UC57 · a landlord refuses a request with a reason and the tenant reopens it with one',async t=>{
  const {store,owner,tenant,ok,call,act,told}=await fixture(t);
  const {id}=await ok(tenant,'/tickets',{title:'Xin nuôi mèo',category:'Nội quy',body:'Em xin nuôi một bé mèo ạ.',submissionId:'pet'});
  const refuse={id,status:'resolved',rejected:true};
  assert.equal((await call(owner,'/actions/ticket-transition',refuse)).status,400);
  assert.equal((await call(tenant,'/actions/ticket-transition',{...refuse,reason:'Tự từ chối'})).status,403);
  assert.deepEqual((await told(()=>act(owner,'ticket-transition',{...refuse,reason:'Nội quy không cho nuôi thú'}))).map(row=>row.to),['user_tenant']);
  let row=store.get('tickets',id);
  assert.ok(row.rejectedAt);assert.match(row.messages.at(-1).body,/không được chấp nhận.*Nội quy không cho nuôi thú/);
  assert.deepEqual((await told(()=>act(tenant,'ticket-transition',{id,status:'open',reason:'Mèo ở trong lồng'}))).map(notice=>notice.to),['owner_demo']);
  row=store.get('tickets',id);
  assert.equal(row.status,'open');assert.equal(row.rejectedAt,null);assert.match(row.messages.at(-1).body,/Mèo ở trong lồng/);
  // The plain button still works without a note.
  await act(owner,'ticket-transition',{id,status:'resolved'});await act(owner,'ticket-transition',{id,status:'open'});
  assert.equal(store.get('tickets',id).messages.length,row.messages.length);
});

test('an invoice, a booking and a repair report to the other party when they change',async t=>{
  const {store,owner,tenant,act,told}=await fixture(t);
  store.put('settings',{...store.get('settings','settings_property_01'),electricMethod:'fixed',waterMethod:'fixed'});
  const bill=await act(owner,'invoice-issue',{roomId:'room_101',period:today().slice(0,7)});
  assert.deepEqual(await told(()=>act(owner,'invoice-cancel',{id:bill.id,reason:'Lập nhầm kỳ'})),[{title:'Đã hủy hóa đơn',to:'tenant_01',mail:['user_tenant']}]);
  store.put('bookings',{...site,id:'slot',amenityId:'amenity_01',tenantId:'tenant_01',date:'2099-01-05',startTime:'08:00',endTime:'09:00',status:'confirmed'});
  assert.deepEqual(await told(()=>act(owner,'booking-cancel',{id:'slot'})),[{title:'Chủ trọ đã hủy lịch tiện ích',to:'tenant_01',mail:['user_tenant']}]);
  store.put('issues',{...store.get('issues','issue_01'),tenantId:'tenant_01',status:'resolved'});
  assert.deepEqual(await told(()=>act(tenant,'issue-transition',{id:'issue_01',status:'progress',reason:'Vẫn còn chảy nước'})),[{title:'Người thuê mở lại phiếu sửa chữa',to:'owner_demo',mail:['owner_demo']}]);
});

test('UC18 · linking an account tells both sides, and a notice nobody wants by mail stays in the app',async t=>{
  const {store,owner,ok,act,login,account,told}=await fixture(t);
  account('second','ha.demo@example.com');const second=await login('ha.demo@example.com');
  store.db.prepare(`UPDATE users SET notification_preferences='{"emailNotifications":false}' WHERE id='second'`).run();
  const {inviteCode}=await act(owner,'invite-tenant',{id:'tenant_02'});
  const notices=await told(()=>ok(second,'/auth/link-tenant',{inviteCode}));
  assert.deepEqual(notices.sort((a,b)=>a.to.localeCompare(b.to)),[
    {title:'Người thuê đã liên kết tài khoản',to:'owner_demo',mail:['owner_demo']},{title:'Đã liên kết hồ sơ thuê',to:'second',mail:[]}]);
});

test('UC06 · an account without a landlord can set a photo but not store other files',async t=>{
  const {call,login,account}=await fixture(t);
  account('newcomer','moi@example.com');const cookie=await login('moi@example.com');
  assert.equal((await call(cookie,'/files',{name:'a.png',type:'image/png',data:png})).status,201);
  assert.notEqual((await call(cookie,'/files',{name:'a.txt',type:'text/plain',data:Buffer.from('ghi chú').toString('base64')})).status,201);
});

test('UC03 · only failed sign-ins count toward the lock',async t=>{
  const {call}=await fixture(t);
  const attempt=async password=>(await call('','/auth/login',{email:'thue@trozy.vn',password})).status;
  for(let i=0;i<9;i++)assert.equal(await attempt('Trozy@2026'),200);
  for(let i=0;i<7;i++)assert.equal(await attempt('sai-mat-khau'),401);
  assert.equal(await attempt('Trozy@2026'),200,'a success clears the earlier failures');
  for(let i=0;i<8;i++)assert.equal(await attempt('sai-mat-khau'),401);
  assert.equal(await attempt('Trozy@2026'),429);
});

test('UC17 UC60 · a vehicle follows its owner to the new room and is billed once',async t=>{
  const {store,owner,ok,act}=await fixture(t);
  store.put('settings',{...store.get('settings','settings_property_01'),electricMethod:'fixed',waterMethod:'fixed'});
  const move={tenantId:'tenant_01',roomId:'room_103',date:today(),people:['tenant_01'],terms:'Chuyển sang phòng 103 theo thỏa thuận'};
  const {revision}=await ok(owner,'/occupancy/preview',move);await ok(owner,'/occupancy/confirm',{...move,revision});
  assert.equal(store.get('vehicles','vehicle_01').roomId,'room_103');
  const next=new Date(today().slice(0,7)+'-15T00:00:00Z');next.setUTCMonth(next.getUTCMonth()+1);
  const bill=await act(owner,'invoice-preview',{roomId:'room_103',period:next.toISOString().slice(0,7)});
  assert.equal(bill.items.filter(item=>/^Gửi xe/.test(item.name)).length,1);
});

test('UC22 · closing a stay ends its vehicle, bookings and repairs, and a returning tenant gets one new stay',async t=>{
  const {store,owner,tenant,ok,act}=await fixture(t);
  for(const invoice of store.list('invoices','owner_demo').filter(row=>row.tenantId==='tenant_01'))store.put('invoices',{...invoice,paid:invoice.total});
  const last=store.get('invoices','HD-10-101'),link={...site,roomId:'room_101',tenantId:'tenant_01',contractId:'contract_01'};
  store.put('invoices',{...last,contractId:'contract_01',finalInvoice:true});
  store.put('contracts',{...store.get('contracts','contract_01'),status:'terminating',agreedEndDate:last.period+'-28'});
  store.put('rooms',{...store.get('rooms','room_101'),status:'handover'});
  for(const row of store.list('deposits','owner_demo').filter(row=>row.contractId==='contract_01'))store.remove('deposits',row.id);
  store.put('depositSettlements',{...link,id:'plan',status:'refunded',refundedAt:now(),deductions:[],refundAmount:0});
  store.put('bookings',{...site,id:'later',amenityId:'amenity_01',tenantId:'tenant_01',date:'2099-01-05',startTime:'08:00',endTime:'09:00',status:'confirmed'});
  store.put('issues',{...store.get('issues','issue_01'),roomId:'room_101',tenantId:'tenant_01',status:'resolved'});
  await act(owner,'tenancy-close',{id:'contract_01'});
  assert.deepEqual([store.get('vehicles','vehicle_01').status,store.get('bookings','later').status,store.get('issues','issue_01').status],['inactive','cancelled','closed']);
  const {plate}=store.get('vehicles','vehicle_01');
  await ok(owner,'/vehicles',{propertyId:'property_01',roomId:'room_102',tenantId:'tenant_02',plate,type:'motorbike'});

  const draft=await ok(owner,'/contracts',{propertyId:'property_01',roomId:'room_103',tenantId:'tenant_01',startDate:today(),endDate:'2099-12-31',rent:3200000,deposit:0});
  await act(owner,'contract-activate',{id:draft.id});
  const {inviteCode}=await act(owner,'invite-tenant',{id:'tenant_01'});
  assert.equal((await ok(tenant,'/auth/link-tenant',{inviteCode})).status,'linked');
  const {stays}=await ok(tenant,'/auth/tenant-link-requests');
  assert.deepEqual(stays.map(row=>row.roomCode),['101']);
});

test('UC13 · a room keeps the reason for its status and cannot be retired before a confirmed lease',async t=>{
  const {store,owner,ok,call,act}=await fixture(t);
  const save=body=>ok(owner,'/rooms/room_103',body,'PATCH');
  await save({status:'maintenance',statusReason:'Sơn lại tường'});
  assert.equal(store.get('rooms','room_103').statusReason,'Sơn lại tường');
  assert.equal(store.list('audits','owner_demo').filter(row=>row.recordId==='room_103').at(-1).detail,'Sơn lại tường');
  await save({price:3300000});assert.equal(store.get('rooms','room_103').statusReason,'Sơn lại tường');
  await save({status:'vacant'});assert.equal(store.get('rooms','room_103').statusReason,'');
  const guest=await ok(owner,'/tenants',{propertyId:'property_01',roomId:'room_103',name:'Khách mới'});
  const draft=await ok(owner,'/contracts',{propertyId:'property_01',roomId:'room_103',tenantId:guest.id,startDate:'2098-01-01',endDate:'2098-12-31',rent:3200000,deposit:0});
  assert.equal((await act(owner,'contract-activate',{id:draft.id})).status,'scheduled');
  const retired=await call(owner,'/rooms/room_103',{status:'archived'},'PATCH');
  assert.equal(retired.status,409);assert.match(retired.body.error,/chờ hiệu lực/);
});

test('UC61 · an amenity accepts bookings only inside its opening hours',async t=>{
  const {store,owner,tenant,call}=await fixture(t);
  const amenity=body=>call(owner,'/amenities',{propertyId:'property_01',name:'Phòng giặt',capacity:1,active:true,...body});
  assert.equal((await amenity({openFrom:'09:00'})).status,400);
  assert.equal((await amenity({openFrom:'21:00',openUntil:'09:00'})).status,400);
  const {body:{id:amenityId}}=await amenity({openFrom:'09:00',openUntil:'21:00'});
  const book=(startTime,endTime)=>call(tenant,'/bookings',{propertyId:'property_01',amenityId,tenantId:'tenant_01',date:'2099-01-05',startTime,endTime,requestId:startTime});
  const early=await book('08:30','09:30');
  assert.equal(early.status,400);assert.match(early.body.error,/09:00 đến 21:00/);
  assert.equal((await book('20:00','21:00')).status,201);
  assert.equal(store.get('amenities',amenityId).openUntil,'21:00');
});
