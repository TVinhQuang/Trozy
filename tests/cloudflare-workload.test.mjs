import assert from 'node:assert/strict';
import {createHash,pbkdf2Sync} from 'node:crypto';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {openTestD1} from './fixtures/cloudflare-d1.mjs';
import {openOwnerStore} from '../src/cloudflare/store.mjs';
import worker from '../src/cloudflare/worker.mjs';
import {createRecord,dataFor} from '../src/backend/domain.mjs';
import {COLLECTIONS,today} from '../src/backend/model.mjs';

const owner={id:'o',role:'landlord',name:'o'};
function fixture(t,landlords=['o']){
  const {sql,db}=openTestD1();
  t.after(()=>sql.close());
  // Remember which landlords had their records loaded and how many rows came back.
  const loads=[];const failing=new Set();
  const DB=new Proxy(db,{get(target,name){
    if(name!=='batch')return typeof target[name]==='function'?target[name].bind(target):target[name];
    return async statements=>{
      const results=await target.batch(statements);
      if(/^SELECT version FROM owner_revisions/.test(statements[0].query)){
        const id=statements[0].args[0];
        loads.push({id,rows:results[1].results.length});
        if(failing.has(id))throw Error('simulated failure');
      }
      return results;
    };
  }});
  const env={DB,FILES:{async put(){},async get(){return null;},async delete(){}},TROZY_DATA_KEY:'12'.repeat(32)};
  const user=(id,role,tenant=null,landlord=null)=>{
    sql.prepare('INSERT INTO users(id,name,email,password_hash,role,tenant_id,landlord_id,verified,created_at) VALUES(?,?,?,?,?,?,?,1,?)').run(id,id,id+'@test.example','unused',role,tenant,landlord,new Date().toISOString());
    sql.prepare('INSERT INTO sessions(token_hash,user_id,expires_at) VALUES(?,?,?)').run(createHash('sha256').update(id).digest('hex'),id,Date.now()+600000);
  };
  const put=(collection,id,ownerId,data)=>sql.prepare('INSERT INTO records(collection,id,owner_id,property_id,tenant_id,data) VALUES(?,?,?,?,?,?)')
    .run(collection,id,ownerId,data.propertyId??null,data.tenantId??null,JSON.stringify({id,ownerId,createdAt:'2020-01-01T00:00:00.000Z',...data}));
  for(const id of landlords)user(id,'landlord');
  const request=(who,path,body,method=body?'POST':'GET')=>worker.fetch(new Request('https://trozy.example/api'+path,{method,
    headers:{cookie:'trozy_session='+who,'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined}),env,{});
  const revision=async who=>(await (await request(who,'/meter/updates')).json()).revision;
  return {sql,env,user,put,request,revision,loads,failing};
}
function lease(f){
  f.user('t','tenant','tenant','o');
  f.put('properties','p','o',{name:'Nhà A'});
  f.put('rooms','r','o',{propertyId:'p',code:'P101',status:'occupied'});
  f.put('tenants','tenant','o',{propertyId:'p',roomId:'r',status:'active',userId:'t',name:'An'});
  f.put('contracts','c','o',{propertyId:'p',roomId:'r',tenantId:'tenant',status:'active',startDate:'2020-01-01',endDate:'2099-12-31',rent:1000,deposit:1000,version:1});
  f.put('invoices','bill','o',{propertyId:'p',roomId:'r',tenantId:'tenant',contractId:'c',period:'2020-02',dueDate:'2020-02-05',status:'issued',total:1000,paid:1000});
  f.put('payments','pay','o',{propertyId:'p',roomId:'r',tenantId:'tenant',invoiceId:'bill',kind:'receipt',amount:1500,appliedAmount:1000,creditAmount:500,date:'2020-02-03'});
  f.put('settings','cfg','o',{propertyId:'p',billingDay:5});
  f.put('transactions','cash','o',{propertyId:'p',type:'expense',amount:10,date:'2020-02-03',category:'Khác'});
  f.put('audits','log','o',{propertyId:'p',actorId:'o',actorName:'o',action:'update',collection:'rooms',recordId:'r'});
}

test('opening a record is logged without reloading other tabs or rejecting a save in progress',async t=>{
  const f=fixture(t);lease(f);
  await request200(f.request('o','/bootstrap'));
  const before=await f.revision('o');
  const editing=await openOwnerStore(f.env,owner);
  createRecord(editing,owner,'rooms',{propertyId:'p',code:'P102',area:20,capacity:2,price:1000,floor:1});
  await request200(f.request('o','/rooms/r'));
  await request200(f.request('t','/invoices/bill'));
  assert.equal(await f.revision('o'),before);
  assert.deepEqual(f.sql.prepare('SELECT actorId,resource,action FROM access_events ORDER BY rowid').all().map(r=>({...r})),
    [{actorId:'o',resource:'rooms',action:'view'},{actorId:'t',resource:'invoices',action:'view'}]);
  await editing.commit();
  assert.notEqual(await f.revision('o'),before);
});
async function request200(pending){const response=await pending;assert.equal(response.status,200);return response.json();}

test('a list loads only its own rows and still matches the full snapshot for both roles',async t=>{
  const f=fixture(t);lease(f);
  const all=await openOwnerStore(f.env,owner,{without:[]});
  const landlord=dataFor(all,owner,{audits:true}),tenant=dataFor(all,{id:'t',role:'tenant',tenant_id:'tenant',landlord_id:'o'});
  assert.equal(landlord.audits.length,1);
  for(const collection of COLLECTIONS){
    assert.deepEqual((await request200(f.request('o','/'+collection))).records,JSON.parse(JSON.stringify(landlord[collection])),collection);
    assert.deepEqual((await request200(f.request('t','/'+collection))).records,JSON.parse(JSON.stringify(tenant[collection])),collection);
  }
  f.loads.length=0;
  await request200(f.request('o','/rooms/r'));
  assert.deepEqual(f.loads,[{id:'o',rows:1}]);
});

test('the activity log stays out of the snapshot and is served per property or record',async t=>{
  const f=fixture(t);lease(f);
  assert.deepEqual((await request200(f.request('o','/bootstrap'))).data.audits,[]);
  const ids=async query=>(await request200(f.request('o','/audits?'+query))).records.map(row=>row.id);
  assert.deepEqual(await ids('propertyId=p'),['log']);
  assert.deepEqual(await ids('propertyId=other'),[]);
  assert.deepEqual(await ids('collection=rooms&recordId=r'),['log']);
  assert.deepEqual(await ids('collection=assets&recordId=r'),[]);
  assert.equal((await f.request('o','/audits/log?propertyId=other')).status,404);
  assert.deepEqual((await request200(f.request('t','/audits?propertyId=p'))).records,[]);
  const store=await openOwnerStore(f.env,owner);
  assert.throws(()=>store.list('audits'),/not loaded/);
  const narrow=await openOwnerStore(f.env,owner,{only:['rooms']});
  assert.throws(()=>narrow.get('tenants','tenant'),/not loaded/);
});

test('one failing landlord cannot hold back the others, and idle accounts are not read again',async t=>{
  const names=['a1','a2','a3','a4','a5','a6'],f=fixture(t,names);
  for(const id of names)f.put('properties','p-'+id,id,{name:id});
  f.failing.add('a2');
  const errors=t.mock.method(console,'error',()=>{});
  const passes=async count=>{for(let i=0;i<count;i++)await worker.scheduled({},f.env).catch(error=>assert.match(error.message,/landlords/));};
  await passes(2);
  assert.deepEqual([...new Set(f.loads.map(row=>row.id))].sort(),names);
  assert.ok(errors.mock.callCount()>0);
  assert.ok(!JSON.stringify(errors.mock.calls.map(call=>call.arguments)).includes('@test.example'));

  f.failing.clear();await passes(1);f.loads.length=0;
  await passes(3);
  assert.deepEqual(f.loads,[]);

  const store=await openOwnerStore(f.env,{id:'a5',role:'landlord'});
  store.put('properties',{...store.get('properties','p-a5'),name:'Đổi tên'});await store.commit();
  f.loads.length=0;await passes(2);
  assert.deepEqual(f.loads.map(row=>row.id),['a5']);
});

test('failed accounts take turns, so a recovered one is not stuck behind broken ones',async t=>{
  const names=['a1','a2','a3','a4','a5','a6'],f=fixture(t,names);
  for(const id of names){f.put('properties','p-'+id,id,{name:id});f.failing.add(id);}
  t.mock.method(console,'error',()=>{});
  t.mock.timers.enable({apis:['Date'],now:Date.parse('2027-03-05T03:00:00Z')});
  const pass=async()=>{t.mock.timers.tick(900000);await worker.scheduled({},f.env).catch(()=>{});};
  await pass();await pass();
  f.failing.delete('a6');f.loads.length=0;
  await pass();await pass();
  assert.ok(f.loads.some(row=>row.id==='a6'));
  f.loads.length=0;await pass();await pass();
  assert.ok(!f.loads.some(row=>row.id==='a6'));
});

test('the extra landlord passes leave the hourly mail retries alone',async t=>{
  const crons=JSON.parse(readFileSync(new URL('../wrangler.jsonc',import.meta.url),'utf8')).triggers.crons;
  assert.equal(crons.length,2);
  const f=fixture(t);lease(f);
  f.env.MAILER={fetch:async()=>new Response(null,{status:503})};
  f.put('notifications','n','o',{propertyId:'p',tenantId:'tenant',title:'Nhắc',body:'Nội dung'});
  f.sql.prepare('INSERT INTO notification_mail_outbox(id,notification_id,owner_id,user_id,email,created_at) VALUES(?,?,?,?,?,?)').run('mail','n','o','t','t@test.example',new Date().toISOString());
  const attempts=()=>f.sql.prepare("SELECT attempts FROM notification_mail_outbox WHERE id='mail'").get().attempts;
  await worker.scheduled({cron:crons[1]},f.env);
  assert.deepEqual([attempts(),f.loads.length>0],[0,true]);
  await worker.scheduled({cron:crons[0]},f.env);
  assert.equal(attempts(),1);
});

test('a scheduled pass drafts the ready room, names the waiting one and finishes it after a change',async t=>{
  const f=fixture(t);lease(f);
  t.mock.timers.enable({apis:['Date'],now:Date.parse('2027-03-05T03:00:00Z')});
  f.sql.prepare('UPDATE sessions SET expires_at=?').run(Date.now()+600000);
  f.sql.prepare("UPDATE records SET data=json_set(data,'$.electricMethod','meter','$.waterMethod','fixed','$.waterFixedFee',50,'$.electricRate',10) WHERE id='cfg'").run();
  await worker.scheduled({},f.env);
  const notice=async()=>(await request200(f.request('o','/notifications'))).records.find(row=>row.id==='billing_p_2027-03');
  const waiting=await notice();
  assert.equal(waiting.phase,'pending');
  assert.match(waiting.body,/• Phòng P101: Cần chốt chỉ số/);
  assert.equal((await request200(f.request('t','/notifications'))).records.some(row=>row.id===waiting.id),false);
  const store=await openOwnerStore(f.env,owner);
  store.put('readings',{id:'now',ownerId:'o',propertyId:'p',roomId:'r',tenantId:'tenant',period:'2027-03',electricOld:0,electricNew:7,waterOld:0,waterNew:0,confirmed:true});
  await store.commit();
  t.mock.timers.setTime(Date.parse('2027-03-06T03:00:00Z'));
  f.sql.prepare('UPDATE sessions SET expires_at=?').run(Date.now()+600000);
  assert.equal(today(),'2027-03-06');
  await worker.scheduled({},f.env);
  const drafts=(await request200(f.request('o','/invoices'))).records.filter(row=>row.period==='2027-03');
  assert.deepEqual(drafts.map(row=>[row.roomId,row.status,row.total]),[['r','draft',1120]]);
  assert.equal((await notice()).phase,'ready');
});

test('the Worker detaches a settled account, sends one farewell mail and catches up on its schedule',async t=>{
  const f=fixture(t);lease(f);const mails=[];
  f.env.MAILER={fetch:async(url,options)=>{const request=url instanceof Request?url:new Request(url,options);mails.push(await request.json());return new Response(null,{status:204});}};
  f.sql.prepare("UPDATE users SET name='Cô Lan' WHERE id='o'").run();
  f.put('aiHistory','chat','o',{userId:'t',feature:'B01'});
  f.sql.prepare("INSERT INTO tenant_link_requests(id,tenant_id,owner_id,user_id,invite_code,profile_email,requested_email,status) VALUES('old','tenant','o','t','','','','approved')").run();
  const close=await openOwnerStore(f.env,owner);
  close.put('tenants',{...close.get('tenants','tenant'),status:'left',moveOutDate:'2020-02-28'});
  close.put('contracts',{...close.get('contracts','c'),status:'ended',agreedEndDate:'2020-02-28'});
  await close.commit();
  const link=()=>({...f.sql.prepare("SELECT tenant_id,landlord_id FROM users WHERE id='t'").get()});
  await worker.scheduled({},f.env);
  assert.deepEqual(link(),{tenant_id:'tenant',landlord_id:'o'},'credit of 500 is still owed to the tenant');
  const refunded=await openOwnerStore(f.env,owner);
  refunded.put('payments',{...refunded.get('payments','pay'),amount:1000,creditAmount:0});await refunded.commit();

  await worker.scheduled({},f.env);
  assert.deepEqual(link(),{tenant_id:null,landlord_id:null});
  const status=await request200(f.request('t','/auth/tenant-link-requests'));
  assert.equal(status.status,null);
  assert.deepEqual(status.stays.map(({id,...row})=>row),[{landlordName:'Cô Lan',propertyName:'Nhà A',roomCode:'P101',startDate:'2020-01-01',endDate:'2020-02-28'}]);
  assert.equal((await f.request('t','/invoices/bill')).status,404);
  await request200(f.request('o','/invoices/bill'));
  assert.equal(f.sql.prepare("SELECT count(*) AS n FROM records WHERE collection='aiHistory'").get().n,0);

  await worker.scheduled({},f.env);await worker.scheduled({},f.env);
  assert.deepEqual(mails.filter(mail=>mail.to==='t@test.example').map(mail=>mail.subject),['Đã hoàn tất lượt thuê']);
  assert.equal(f.sql.prepare('SELECT count(*) AS n FROM tenant_stays').get().n,1);
});

test('the Worker mails a new notice right after the request and leaves a failed one to the schedule',async t=>{
  const f=fixture(t);lease(f);const mails=[];let down=false;
  f.env.MAILER={fetch:async(url,options)=>{
    if(down)return new Response(null,{status:503});
    const request=url instanceof Request?url:new Request(url,options);mails.push(await request.json());return new Response(null,{status:204});
  }};
  const send=async(who,path,body)=>{
    const waiting=[],response=await worker.fetch(new Request('https://trozy.example/api'+path,{method:'POST',headers:{cookie:'trozy_session='+who,'Content-Type':'application/json'},body:JSON.stringify(body)}),f.env,{waitUntil:task=>waiting.push(task)});
    await Promise.all(waiting);const result=await response.json();
    assert.ok(response.status<300,result.error);return result;
  };
  const got=()=>mails.splice(0).map(mail=>[mail.to,mail.subject]);
  const {id}=await send('t','/tickets',{title:'Xin nuôi mèo',category:'Nội quy',body:'Em xin nuôi một bé mèo ạ.',submissionId:'pet'});
  assert.deepEqual(got(),[['o@test.example','Yêu cầu hỗ trợ mới']]);
  await send('o','/actions/ticket-transition',{id,status:'resolved',rejected:true,reason:'Nội quy không cho nuôi thú'});
  const refused=got();assert.equal(refused.length,1);assert.equal(refused[0][0],'t@test.example');
  down=true;await send('t','/actions/ticket-transition',{id,status:'open',reason:'Mèo ở trong lồng'});
  assert.deepEqual(got(),[]);
  down=false;await send('o','/actions/ticket-transition',{id,status:'progress'});
  assert.deepEqual(got().map(mail=>mail[0]),['t@test.example'],'a failed mail is not retried on every request');
  await worker.scheduled({},f.env);await worker.scheduled({},f.env);
  assert.equal(got().filter(([to,subject])=>to==='o@test.example'&&subject==='Xin nuôi mèo').length,1);
});

test('the Worker tells both sides about a new link and lets an unlinked account set only a photo',async t=>{
  const f=fixture(t);lease(f);f.user('new','tenant');
  f.put('tenants','next','o',{propertyId:'p',roomId:'r',status:'active',name:'new',email:'new@test.example',inviteCode:'WELCOME',inviteExpiresAt:Date.now()+60000});
  const image=await f.request('new','/files',{name:'a.png',type:'image/png',data:Buffer.from('89504e470d0a1a0a0000000d49484452','hex').toString('base64')});
  assert.equal(image.status,201,(await image.clone().json()).error);
  assert.notEqual((await f.request('new','/files',{name:'a.txt',type:'text/plain',data:Buffer.from('note').toString('base64')})).status,201);
  assert.equal((await request200(f.request('new','/auth/link-tenant',{inviteCode:'WELCOME'}))).status,'linked');
  const notices=f.sql.prepare("SELECT data FROM records WHERE collection='notifications'").all().map(row=>JSON.parse(row.data)).map(row=>[row.title,row.recipientUserId]);
  assert.deepEqual(notices.sort(),[['Người thuê đã liên kết tài khoản','o'],['Đã liên kết hồ sơ thuê','new']]);
});

test('the Worker locks an address after repeated wrong passwords, not after normal sign-ins',async t=>{
  const f=fixture(t),salt='00'.repeat(16);
  const digest=pbkdf2Sync('Trozy@2026',Buffer.from(salt,'hex'),100000,32,'sha256').toString('hex');
  const attempt=async password=>(await worker.fetch(new Request('https://trozy.example/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json','CF-Connecting-IP':'192.0.2.7'},body:JSON.stringify({email:'o@test.example',password})}),f.env,{})).status;
  f.sql.prepare("UPDATE users SET password_hash=? WHERE id='o'").run('pbkdf2:100000:'+salt+':'+digest);
  for(let i=0;i<9;i++)assert.equal(await attempt('Trozy@2026'),200);
  for(let i=0;i<8;i++)assert.equal(await attempt('sai-mat-khau'),401);
  assert.equal(await attempt('Trozy@2026'),429);
});

test('UC67 · the Worker copies out one verified former tenant and nothing about the next one',async t=>{
  const f=fixture(t);lease(f);
  f.put('invoices','next','o',{propertyId:'p',roomId:'r',tenantId:'guest',period:'2026-12',dueDate:'2026-12-05',status:'issued',total:5,paid:0});
  const act=(name,body,who='o')=>f.request(who,'/actions/privacy-'+name,body);
  const {id}=await request200(act('submit',{kind:'copy',propertyId:'p',tenantId:'tenant',source:'external',requesterName:'An',fields:['contracts','invoices','deposits']}));
  const preview=await request200(act('preview',{id,identityChecked:true}));
  assert.equal((await request200(act('confirm',{id,previewId:preview.previewId,confirmed:true,fields:['contracts','invoices']}))).status,'partial');
  assert.equal((await act('download',{id},'t')).status,403);
  const {data}=await request200(act('download',{id}));
  assert.deepEqual([data.contracts.map(row=>row.id),data.invoices.map(row=>row.id)],[['c'],['bill']]);
});
