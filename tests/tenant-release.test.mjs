import assert from 'node:assert/strict';
import {once} from 'node:events';
import test from 'node:test';
import {createApp} from '../src/backend/server.mjs';
import {now} from '../src/backend/model.mjs';

const settled={ownerId:'owner_demo',propertyId:'property_01',roomId:'room_101',tenantId:'tenant_01',contractId:'contract_01'};
/** contract_01 with every step finished except closing the tenancy. */
async function fixture(t){
  const app=createApp({dbPath:':memory:',seed:true});t.after(()=>app.close());
  app.server.listen(0,'127.0.0.1');await once(app.server,'listening');
  const base='http://127.0.0.1:'+app.server.address().port,{store}=app;
  const call=async(cookie,path,body,method=body?'POST':'GET')=>{
    const response=await fetch(base+'/api'+path,{method,headers:{'Content-Type':'application/json',cookie},body:body&&JSON.stringify(body)});
    return {status:response.status,cookie:response.headers.get('set-cookie')?.split(';')[0],body:response.headers.get('content-type')?.includes('json')?await response.json():null};
  };
  const login=async email=>(await call('','/auth/login',{email,password:'Trozy@2026'})).cookie;
  for(const invoice of store.list('invoices','owner_demo').filter(row=>row.tenantId==='tenant_01'))store.put('invoices',{...invoice,paid:invoice.total});
  const last=store.get('invoices','HD-10-101');
  store.put('invoices',{...last,contractId:'contract_01',finalInvoice:true});
  store.put('contracts',{...store.get('contracts','contract_01'),status:'terminating',agreedEndDate:last.period+'-28'});
  for(const row of store.list('deposits','owner_demo').filter(row=>row.contractId==='contract_01'))store.remove('deposits',row.id);
  store.put('depositSettlements',{...settled,id:'plan',status:'refunded',refundedAt:now(),deductions:[],refundAmount:0});
  const owner=await login('chu@trozy.vn'),tenant=await login('thue@trozy.vn');
  const account=()=>store.account('user_tenant');
  return {app,store,call,owner,tenant,account,close:()=>call(owner,'/actions/tenancy-close',{id:'contract_01'}),end:last.period+'-28'};
}

test('closing a settled tenancy detaches the account, which keeps only the stay and can join a new landlord',async t=>{
  const {store,call,owner,tenant,account,close,end}=await fixture(t);
  const contract=store.get('contracts','contract_01'),property=store.get('properties','property_01');
  store.db.prepare("INSERT INTO files(id,owner_id,uploader_id,property_id,tenant_id,name,type,bytes,created_at) VALUES('face','owner_demo','user_tenant','property_01','tenant_01','a.png','image/png',x'89504e47',?)").run(now());
  store.db.prepare("UPDATE users SET avatar_file_id='face' WHERE id='user_tenant'").run();
  store.db.prepare("INSERT INTO ai_history(id,user_id,feature,input,result,created_at) VALUES('chat','user_tenant','B01','{}','{}',?)").run(now());
  assert.equal((await call(tenant,'/invoices/HD-10-101')).status,200);
  const kept=JSON.stringify(['invoices','payments','deposits'].map(name=>store.list(name,'owner_demo')));

  const closed=await close();
  assert.equal(closed.status,200,closed.body.error);
  assert.equal(account().tenant_id,null);assert.equal(account().landlord_id,null);
  const profile=store.get('tenants','tenant_01');
  assert.equal(profile.userId,null);assert.ok(profile.accountReleasedAt);
  assert.equal(JSON.stringify(['invoices','payments','deposits'].map(name=>store.list(name,'owner_demo'))),kept);
  assert.equal((await call(owner,'/invoices/HD-10-101')).status,200);

  const boot=(await call(tenant,'/bootstrap')).body;
  assert.equal(boot.user.tenantId,undefined);
  assert.ok(Object.values(boot.data).every(rows=>rows.length===0));
  assert.equal((await call(tenant,'/invoices/HD-10-101')).status,404);
  assert.equal(store.db.prepare("SELECT count(*) AS n FROM ai_history WHERE user_id='user_tenant'").get().n,0);
  assert.equal((await call(tenant,'/files/face')).status,200);
  const stay={landlordName:store.account('owner_demo').name,propertyName:property.name,roomCode:'101',startDate:contract.startDate,endDate:end};
  const past=(await call(tenant,'/auth/tenant-link-requests')).body;
  assert.equal(past.status,null);
  assert.deepEqual(past.stays.map(({id,...row})=>row),[stay]);

  store.put('properties',{id:'new-place',ownerId:'owner_other',name:'Nhà chú Hùng'});
  store.put('tenants',{id:'new-profile',ownerId:'owner_other',propertyId:'new-place',status:'pending',name:'Nam',email:'',inviteCode:'NEWPLACE',inviteExpiresAt:Date.now()+60000});
  const linked=await call(tenant,'/auth/link-tenant',{inviteCode:'newplace'});
  assert.deepEqual([linked.status,linked.body.status],[200,'linked']);
  assert.equal(account().landlord_id,'owner_other');
  assert.equal((await call(tenant,'/auth/tenant-link-requests')).body.stays.length,1);
  assert.equal((await call(owner,'/actions/invite-tenant',{id:'tenant_01'})).status,409);
});

test('the account stays linked while anything is unfinished and is released once it is settled',async t=>{
  const {store,call,owner,tenant,account,close}=await fixture(t);
  assert.equal((await call(tenant,'/actions/privacy-submit',{fields:['phone']})).status,200);
  const request=store.list('privacyRequests','owner_demo')[0];
  assert.equal((await close()).status,200);
  assert.equal(account().tenant_id,'tenant_01');
  assert.equal((await call(tenant,'/invoices/HD-10-101')).status,200,'UC44: a former tenant still reads documents until everything is settled');
  const waiting=await call(tenant,'/auth/link-tenant',{inviteCode:'ANY'});
  assert.equal(waiting.status,409);assert.match(waiting.body.error,/tự tách/);

  const recover=await call(owner,'/actions/invoice-recover',{id:'HD-10-101',requestId:'recover-1',confirmed:true,reason:'Thiếu tiền nước',amount:50000,
    period:store.get('invoices','HD-10-101').period,dueDate:'2099-01-01'});
  assert.equal(recover.status,200,recover.body.error);
  assert.equal((await call(owner,'/actions/privacy-reject',{id:request.id,reason:'scope'})).status,200);
  assert.equal(account().tenant_id,'tenant_01','an unpaid bill keeps the account linked');
  assert.equal((await call(owner,'/actions/payment-record',{invoiceId:recover.body.id,amount:50000,method:'cash'})).status,200);
  assert.equal(account().tenant_id,'tenant_01','the tenant has not read the result of the data request');
  const result=store.list('notifications','owner_demo').find(row=>row.privacyRequestId===request.id&&row.recipientUserId==='user_tenant');
  assert.equal((await call(tenant,'/actions/notification-read',{id:result.id})).status,200);
  assert.equal(account().tenant_id,'tenant_01','reading a notice never detaches the open session');
  const other=store.list('invoices','owner_demo').find(row=>row.status==='issued'&&row.paid<row.total);
  assert.equal((await call(owner,'/actions/payment-record',{invoiceId:other.id,amount:1,method:'cash'})).status,200);
  assert.equal(account().tenant_id,null);
});

test('registering again with a known email explains how to use the existing account',async t=>{
  const {call}=await fixture(t);
  const again=await call('','/auth/register',{name:'Nam',email:'thue@trozy.vn',password:'Trozy@2026',role:'tenant',phone:'0912345678',consent:true});
  assert.equal(again.status,409);assert.match(again.body.error,/đăng nhập.*mã mời/);
});
