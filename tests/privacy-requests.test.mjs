import test from 'node:test';
import assert from 'node:assert/strict';
import {openStore} from '../src/backend/db.mjs';
import {performAction,dataFor,createRecord,updateRecord,deleteRecord} from '../src/backend/domain.mjs';

function fixture(t){
  const store=openStore(':memory:');t.after(()=>store.close());
  const owner={id:'owner',role:'landlord',name:'Chủ trọ'};
  store.db.prepare('INSERT INTO users(id,name,email,password_hash,role,created_at) VALUES(?,?,?,?,?,?)').run(owner.id,owner.name,'owner@example.test','unused','landlord','2026-01-01');
  const user={id:'user',role:'tenant',tenant_id:'tenant',landlord_id:'owner',name:'An'};
  const put=(collection,row)=>store.put(collection,{ownerId:'owner',propertyId:'property',...row});
  put('properties',{id:'property',name:'Cơ sở A'});
  put('tenants',{id:'tenant',roomId:'room',name:'An',userId:'user',phone:'0900000000',email:'an@example.test',status:'left',moveOutDate:'2026-10-01',
    memberProfiles:[{id:'member',name:'Hà',status:'left',moveOutDate:'2026-10-01',phone:'0900000001',email:'ha@example.test'}]});
  const action=(name,input,actor=owner)=>store.transaction(()=>performAction(store,actor,'privacy-'+name,input));
  const submit=(changes={})=>action('submit',{fields:['phone','payments'],...changes},user);
  const review=(r,changes={})=>action('preview',{id:r.id,settled:true,neededFields:[],...changes});
  const confirm=(p)=>action('confirm',{id:p.id,previewId:p.previewId,confirmed:true,fields:p.decisions.filter(d=>d.eligible).map(d=>d.field)});
  return {owner,user,store,put,action,submit,review,confirm};
}

test('UC67 partially fulfills a personal request, leaves ledger and login untouched, and requires a fresh explicit confirmation',t=>{
  const {store,action,submit,review,confirm,user}=fixture(t);
  const receipt=store.put('payments',{id:'receipt',ownerId:'owner',propertyId:'property',tenantId:'tenant',amount:100});
  const r=submit();
  assert.throws(()=>action('confirm',{id:r.id,confirmed:true,fields:['phone']}),/xem trước/i);
  const p=review(r);
  assert.deepEqual(p.decisions.map(d=>[d.field,d.eligible]),[['phone',true],['payments',false]]);
  assert.throws(()=>action('confirm',{id:r.id,previewId:p.previewId,confirmed:false,fields:['phone']}),/xác nhận/i);
  assert.throws(()=>action('confirm',{id:r.id,previewId:p.previewId,confirmed:true,fields:['phone','payments']}),/phạm vi|đủ điều kiện/i);
  assert.throws(()=>action('confirm',{id:r.id,previewId:p.previewId,confirmed:true,fields:['phone']},user),e=>e.status===403);
  const profile=store.get('tenants','tenant');store.put('tenants',{...profile,phone:'0900000022'});
  assert.throws(()=>confirm(p),e=>e.status===409);
  const current=review(r);assert.equal(confirm(current).status,'partial');
  assert.equal(confirm(current).status,'partial');
  assert.equal(store.get('tenants','tenant').phone,'');assert.equal(store.get('tenants','tenant').email,profile.email);
  assert.deepEqual(store.get('payments','receipt'),receipt);
  assert.equal(store.get('tenants','tenant').memberProfiles[0].phone,'0900000001');
  assert.equal(dataFor(store,user).privacyRequests[0].status,'partial');
  const traces=JSON.stringify([...store.list('privacyRequests'),...store.list('audits'),...store.list('notifications')]);
  assert.doesNotMatch(traces,/0900000022|0900000000/);
});

test('UC67 limits online requests to self, verifies a delegate offline, and isolates member results',t=>{
  const {store,owner,user,action,submit,review,confirm}=fixture(t);
  assert.throws(()=>submit({personId:'member'}),e=>e.status===403);
  assert.throws(()=>submit({tenantId:'someone-else'}),e=>e.status===403);
  const r=action('submit',{propertyId:'property',tenantId:'tenant',personId:'member',source:'delegate',requesterName:'Người đại diện',fields:['email','loginEmail']});
  assert.throws(()=>review(r),/xác minh|đối chiếu/i);
  assert.throws(()=>review(r,{identityChecked:true}),/ủy quyền/i);
  assert.throws(()=>action('preview',{id:r.id},{id:'other',role:'landlord'}),e=>e.status===404);
  assert.equal(dataFor(store,user).privacyRequests.length,0);
  for(const fn of [()=>createRecord(store,owner,'privacyRequests',r),()=>updateRecord(store,owner,'privacyRequests',r.id,{status:'complete'}),()=>deleteRecord(store,owner,'privacyRequests',r.id)])assert.throws(fn);
  const p=review(r,{identityChecked:true,authorityChecked:true});
  assert.equal(confirm(p).status,'partial');
  assert.equal(store.get('tenants','tenant').memberProfiles[0].email,'');
  assert.equal(store.get('tenants','tenant').email,'an@example.test');
  assert.equal(dataFor(store,user).notifications.length,0);
  assert.ok(action('delivered',{id:r.id}).deliveredAt);
});

test('UC67 retains in-use, unsettled and unresolved fields, and records cancellation and rejection',t=>{
  const {store,put,action,submit,review,confirm}=fixture(t);
  const r=submit({fields:['phone','email','other']});
  put('invoices',{id:'debt',tenantId:'tenant',status:'issued',total:100,paid:0});
  let p=review(r);assert.ok(p.decisions.every(d=>!d.eligible));
  put('invoices',{id:'debt',tenantId:'tenant',status:'issued',total:100,paid:100});
  p=review(r,{neededFields:['email']});assert.deepEqual(p.decisions.map(d=>d.eligible),[true,false,false]);
  const profile=store.get('tenants','tenant');put('tenants',{...profile,status:'active',occupantStatus:'active'});
  assert.throws(()=>confirm(p),e=>e.status===409);
  const held=review(r);assert.equal(confirm(held).status,'retained');
  assert.equal(store.get('tenants','tenant').phone,profile.phone);
  assert.equal(action('cancel',{id:submit().id}).status,'cancelled');
  assert.equal(action('reject',{id:submit().id,reason:'identity'}).status,'rejected');
});

test('UC67 rechecks new open cases, rolls back contact removal with its result, and allows safe retry',t=>{
  const {store,put,submit,review,confirm}=fixture(t);
  const r=submit({fields:['phone','email']});
  const initial=review(r);put('tickets',{id:'case',tenantId:'tenant',status:'open'});
  assert.throws(()=>confirm(initial),e=>e.status===409);
  const fresh=review(r);
  store.db.exec("CREATE TEMP TRIGGER fail_privacy_result BEFORE INSERT ON records WHEN NEW.collection='notifications' BEGIN SELECT RAISE(ABORT,'simulated delivery record failure'); END;");
  assert.throws(()=>confirm(fresh),/simulated/);
  assert.equal(store.get('tenants','tenant').phone,'0900000000');
  assert.equal(store.get('privacyRequests',r.id).status,'reviewed');
  store.db.exec('DROP TRIGGER fail_privacy_result');
  assert.equal(confirm(fresh).status,'complete');
  assert.equal(store.get('tenants','tenant').email,'');
  assert.equal(confirm(fresh).status,'complete');
  assert.equal(store.list('audits').filter(a=>a.action==='privacy-complete').length,1);
});

test('UC67 copies out only the verified requester\'s own records, also after the account was detached',t=>{
  const {store,put,action,confirm,user}=fixture(t);
  put('contracts',{id:'lease',tenantId:'tenant',roomId:'room',status:'ended',startDate:'2026-01-01',endDate:'2026-10-01',rent:100});
  put('invoices',{id:'bill',tenantId:'tenant',roomId:'room',period:'2026-09',status:'issued',total:100,paid:100});
  put('invoices',{id:'draft',tenantId:'tenant',roomId:'room',period:'2026-10',status:'draft',total:5,paid:0});
  put('invoices',{id:'next-guest',tenantId:'other',roomId:'room',period:'2026-11',status:'issued',total:70,paid:0});
  const request={kind:'copy',propertyId:'property',tenantId:'tenant',source:'delegate',requesterName:'Chị Mai',fields:['tenants','contracts','invoices','vehicles']};
  assert.throws(()=>action('submit',{...request,source:'linked',tenantId:undefined,propertyId:undefined},user),e=>e.status===403);
  assert.throws(()=>action('submit',{...request,fields:['transactions']}),e=>e.status===400);
  const row=action('submit',request);
  assert.throws(()=>action('preview',{id:row.id,identityChecked:true}),/ủy quyền/);
  const review=()=>action('preview',{id:row.id,identityChecked:true,authorityChecked:true});
  const first=review();
  assert.deepEqual(first.decisions.map(d=>[d.field,d.count]),[['tenants',1],['contracts',1],['invoices',1],['vehicles',0]]);
  put('invoices',{id:'late',tenantId:'tenant',roomId:'room',period:'2026-08',status:'issued',total:9,paid:9});
  assert.throws(()=>confirm(first),e=>e.status===409);
  assert.throws(()=>action('download',{id:row.id}),e=>e.status===409);
  const before=JSON.stringify([store.get('tenants','tenant'),store.list('invoices')]);
  const done=confirm(review());
  assert.equal(done.status,'partial');assert.equal(confirm({...done,previewId:store.get('privacyRequests',row.id).previewId}).status,'partial');
  const file=action('download',{id:row.id});
  assert.deepEqual([file.subject,file.requester,Object.keys(file.data)],['An','Chị Mai',['tenants','contracts','invoices']]);
  assert.deepEqual(file.data.invoices.map(item=>item.id).sort(),['bill','late']);
  assert.ok(!JSON.stringify(file).includes('Hà'),'other household members are left out');
  assert.equal(JSON.stringify([store.get('tenants','tenant'),store.list('invoices')]),before);
  const notices=store.list('notifications').filter(item=>item.privacyRequestId===row.id);
  assert.deepEqual(notices.map(item=>item.recipientUserId).sort(),['owner','user'],'the account holder hears about a copy given to somebody else');
  assert.match(store.list('audits').find(item=>item.action==='privacy-partial').detail,/Đã xuất một phần · .*Hóa đơn · Người yêu cầu Chị Mai/);
  assert.throws(()=>action('download',{id:row.id},user),e=>e.status===403);

  store.put('privacyRequests',{...store.get('privacyRequests',row.id),finishedAt:'2026-11-01T00:00:00.000Z'});
  assert.throws(()=>action('download',{id:row.id}),e=>e.status===410);
  store.put('tenants',{...store.get('tenants','tenant'),userId:null});
  const again=action('submit',{...request,source:'external',requesterName:'An',fields:['contracts']});
  const ready=confirm(action('preview',{id:again.id,identityChecked:true}));
  assert.equal(ready.status,'complete');assert.equal(action('download',{id:again.id}).data.contracts[0].id,'lease');
});

test('UC67 gives a household member only their own profile',t=>{
  const {put,action,confirm}=fixture(t);
  put('contracts',{id:'lease',tenantId:'tenant',roomId:'room',status:'ended',startDate:'2026-01-01',endDate:'2026-10-01',rent:100});
  const row=action('submit',{kind:'copy',propertyId:'property',tenantId:'tenant',personId:'member',source:'external',requesterName:'Hà',fields:['tenants','contracts']});
  const preview=action('preview',{id:row.id,identityChecked:true});
  assert.deepEqual(preview.decisions.map(d=>d.eligible),[true,false]);
  confirm(preview);
  const {data}=action('download',{id:row.id});
  assert.deepEqual(data.tenants.map(({name,phone})=>[name,phone]),[['Hà','0900000001']]);
  assert.equal(data.contracts,undefined);
});
