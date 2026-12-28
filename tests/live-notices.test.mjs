import assert from 'node:assert/strict';
import {once} from 'node:events';
import test from 'node:test';
import {createApp} from '../src/backend/server.mjs';
import {confirmMeterPhoto} from '../src/backend/domain.mjs';
import {today} from '../src/backend/model.mjs';

async function fixture(t){
  const app=createApp({dbPath:':memory:',seed:true});t.after(()=>app.close());
  app.server.listen(0,'127.0.0.1');await once(app.server,'listening');
  const base='http://127.0.0.1:'+app.server.address().port+'/api',{store}=app;
  const send=(cookie,path,body,method=body?'POST':'GET')=>fetch(base+path,{method,headers:{'Content-Type':'application/json',cookie},body:body&&JSON.stringify(body)});
  const ok=async(...input)=>{const response=await send(...input),body=await response.json();assert.ok(response.ok,`${input[1]}: ${response.status} ${body.error}`);return body;};
  const login=async email=>(await send('','/auth/login',{email,password:'Trozy@2026'})).headers.get('set-cookie').split(';')[0];
  const owner=await login('chu@trozy.vn'),tenant=await login('thue@trozy.vn');
  const revision=async cookie=>(await ok(cookie,cookie===tenant?'/tenant/updates':'/meter/updates')).revision;
  // Runs one step by one side, then returns what the other side's open screen receives.
  const heard=async(listener,work)=>{
    const read=async()=>(await ok(listener,'/bootstrap')).data.notifications;
    const known=new Set((await read()).map(row=>row.id)),before=await revision(listener);
    const result=await work();
    assert.notEqual(await revision(listener),before,'the open screen must learn that something changed');
    const [notice,...more]=(await read()).filter(row=>!known.has(row.id)&&!row.automatic);
    assert.equal(more.length,0);return {...notice,result};
  };
  store.put('contracts',{...store.get('contracts','contract_01'),endDate:'2099-12-31'});
  return {store,owner,tenant,ok,heard,revision,act:(cookie,name,body)=>ok(cookie,'/actions/'+name,body)};
}

test('parking: each side hears what the other one decided',async t=>{
  const {owner,tenant,ok,heard}=await fixture(t);
  const asked=await heard(owner,()=>ok(tenant,'/vehicles',{plate:'59-Z9 123.45',type:'motorbike',propertyId:'property_01',roomId:'room_101',tenantId:'tenant_01'}));
  assert.equal(asked.title,'Đăng ký xe chờ xác nhận');assert.equal(asked.actorId,'user_tenant');assert.match(asked.body,/59-Z9 123\.45/);
  const {id}=asked.result,car=(await ok(owner,'/bootstrap')).data.vehicles.find(row=>row.id===id);
  const agreed=await heard(tenant,()=>ok(owner,'/vehicles/'+id,{...car,status:'active',fee:100000},'PATCH'));
  assert.equal(agreed.title,'Chủ trọ đã xác nhận đăng ký xe');assert.match(agreed.body,/100\.000 ₫\/tháng/);
  assert.equal((await heard(owner,()=>ok(tenant,'/vehicles/'+id,{},'DELETE'))).title,'Người thuê ngừng gửi xe');
});

test('money: a deposit, a corrected receipt and a refund reach the tenant',async t=>{
  const {store,owner,tenant,act,heard}=await fixture(t);
  const lease=store.get('contracts','contract_01');
  store.put('contracts',{...lease,deposit:lease.deposit+500000});
  const held=await heard(tenant,()=>act(owner,'deposit-record',{contractId:lease.id,type:'receipt',amount:500000,date:today()}));
  assert.equal(held.title,'Chủ trọ đã nhận tiền cọc');assert.match(held.body,/500\.000 ₫/);
  store.put('settings',{...store.get('settings','settings_property_01'),electricMethod:'fixed',waterMethod:'fixed'});
  const bill=await act(owner,'invoice-issue',{roomId:'room_101',period:today().slice(0,7)});
  const receipt=await act(owner,'payment-record',{invoiceId:bill.id,requestId:'thu-tien-1',amount:400000,date:today(),method:'cash',expectedBalance:bill.total,expectedVersion:bill.version});
  const paid=store.get('invoices',bill.id);
  const fixed=await heard(tenant,()=>act(owner,'payment-correct',{id:receipt.id,requestId:'sua-thu-1',amount:300000,date:today(),reason:'Gõ nhầm số tiền',expectedRevision:0,expectedTotal:paid.total,expectedPaid:paid.paid}));
  assert.equal(fixed.title,'Khoản đã thu được điều chỉnh');assert.match(fixed.body,/300\.000 ₫/);
  // The reason stays in the landlord's records, as it does on the receipt itself.
  assert.doesNotMatch(fixed.body,/Gõ nhầm/);
  assert.equal((await heard(tenant,()=>act(owner,'payment-refund',{invoiceId:bill.id,amount:100000,date:today(),note:'Hoàn phần thu thừa'}))).title,'Chủ trọ đã ghi nhận hoàn tiền');
});

test('a shared amenity and a notice to everybody reach the open screen',async t=>{
  const {store,owner,tenant,act,heard}=await fixture(t);
  store.put('bookings',{id:'slot',ownerId:'owner_demo',propertyId:'property_01',roomId:'room_101',amenityId:'amenity_01',tenantId:'tenant_01',date:'2099-01-05',startTime:'08:00',endTime:'09:00',status:'confirmed'});
  assert.equal((await heard(owner,()=>act(tenant,'booking-cancel',{id:'slot'}))).title,'Người thuê đã hủy lịch tiện ích');
  assert.equal((await heard(tenant,()=>act(owner,'notification-send',{propertyId:'property_01',scope:'all',title:'Cắt nước sáng mai',body:'Từ 08:00 đến 10:00.',kind:'general'}))).title,'Cắt nước sáng mai');
});

test('notices for the landlord or for another property leave the tenant screen alone',async t=>{
  const {store,tenant,revision}=await fixture(t),before=await revision(tenant);
  const row={ownerId:'owner_demo',propertyId:'property_01',title:'Việc riêng',body:'x',kind:'general',readBy:[]};
  store.put('notifications',{...row,id:'for-owner',recipientUserId:'owner_demo'});
  store.put('notifications',{...row,id:'elsewhere',propertyId:'property_02'});
  assert.equal(await revision(tenant),before);
});

test('a checked meter photo is confirmed to the tenant without the number',async t=>{
  const {store}=await fixture(t),photo={id:'sub',ownerId:'owner_demo',propertyId:'property_01',roomId:'room_101',tenantId:'tenant_01',utility:'electric',period:'2026-12',verifiedValue:766};
  const said=closed=>{const known=new Set(store.list('notifications','owner_demo').map(row=>row.id));confirmMeterPhoto(store,photo,closed);return store.list('notifications','owner_demo').find(row=>!known.has(row.id));};
  for(const closed of [false,true]){const notice=said(closed);assert.equal(notice.title,'Đã xác minh ảnh công tơ điện kỳ 2026-12');assert.equal(notice.tenantId,'tenant_01');assert.doesNotMatch(notice.body,/766/);}
  assert.match(said(true).body,/đã chốt/);
  // Photos the landlord took were never sent by a tenant.
  confirmMeterPhoto(store,{...photo,source:'owner'},true);
  assert.equal(store.list('notifications','owner_demo').filter(row=>row.meterSubmissionId==='sub').length,3);
});
