import assert from 'node:assert/strict';
import test from 'node:test';
import {openTestD1} from './fixtures/cloudflare-d1.mjs';
import {createHash} from 'node:crypto';
import {openOwnerStore} from '../src/cloudflare/store.mjs';
import worker from '../src/cloudflare/worker.mjs';
import {meterPhotoExpiry} from '../src/shared/file-policy.mjs';

test('meter photos expire one calendar month after upload, clamped to the last day in Vietnam', () => {
  assert.equal(new Date(meterPhotoExpiry('2027-01-31T12:20:00+07:00') * 1000).toISOString(), '2027-02-28T05:20:00.000Z');
  assert.equal(new Date(meterPhotoExpiry('2028-01-31T00:15:00+07:00') * 1000).toISOString(), '2028-02-28T17:15:00.000Z');
});

// Run exactly the D1 migration and SQL locally; KV intentionally stores no file in SQL.
function fixture(t) {
  const {sql, db} = openTestD1();
  t.after(() => sql.close());
  const blobs = new Map();
  const env = {DB:db, FILES:{
    async put(key,bytes,options){blobs.set(key,{bytes:Buffer.from(bytes),options});},
    async get(key){return blobs.get(key)?.bytes ?? null;},
    async delete(key){blobs.delete(key);},
  }, TROZY_DATA_KEY:'12'.repeat(32)};
  for (const [id,role,tenant,owner] of [['o','landlord',null,null],['t','tenant','tenant','o'],['other','landlord',null,null],['neighbor','tenant','n','o']]) {
    sql.prepare('INSERT INTO users(id,name,email,password_hash,role,tenant_id,landlord_id,verified,created_at) VALUES(?,?,?,?,?,?,?,1,?)').run(id,id,id+'@test.example','unused',role,tenant,owner,new Date().toISOString());
    sql.prepare('INSERT INTO sessions(token_hash,user_id,expires_at) VALUES(?,?,?)').run(createHash('sha256').update(id).digest('hex'),id,Date.now()+600000);
  }
  for (const [collection,id,extra] of [['properties','p',{}],['rooms','r',{code:'101',propertyId:'p'}],['tenants','tenant',{roomId:'r',propertyId:'p',status:'active',userId:'t'}],['rooms','next',{code:'102',propertyId:'p'}],['tenants','n',{roomId:'next',propertyId:'p',status:'active',userId:'neighbor'}],['contracts','c',{roomId:'r',tenantId:'tenant',propertyId:'p',status:'active',startDate:'2020-01-01',endDate:'2099-12-31'}]]) {
    sql.prepare('INSERT INTO records(collection,id,owner_id,property_id,tenant_id,data) VALUES(?,?,?,?,?,?)').run(collection,id,'o',extra.propertyId??null,extra.tenantId??null,JSON.stringify({id,ownerId:'o',...extra}));
  }
  function request(user,path,body,method=body?'POST':'GET',ctx={}) {
    return worker.fetch(new Request('https://trozy.example/api'+path,{method,
      headers:{cookie:'trozy_session='+user,'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined}),env,ctx);
  }
  return {sql,blobs,request,env};
}

test('Worker D1 replays one expense across conflicting snapshots and isolates actors',async t=>{
  const {request}=fixture(t);
  const payload={propertyId:'p',type:'expense',category:'Vệ sinh',description:'Dọn sân',amount:80000,date:'2026-10-01',requestId:'expense-retry'};
  const send=()=>request('o','/transactions',payload);
  const [a,b]=await Promise.all([send(),send()]);
  for(const r of [a,b])assert.equal(r.status,201,await r.clone().text());
  assert.equal((await a.json()).id,(await b.json()).id);
  assert.equal((await request('o','/transactions',{...payload,description:'Thay đổi'})).status,409);
  assert.equal((await request('t','/transactions',payload)).status,403);
  const owner=await (await request('o','/bootstrap')).json();
  assert.equal(owner.data.transactions.length,1);
  assert.equal(owner.data.writeReceipts,undefined);
});

test('Worker keeps update tokens in sync and deduplicates retries only within a ticket attempt',async t=>{
  const {request,env}=fixture(t);
  const ownerStore=await openOwnerStore(env,{id:'o',role:'landlord'});
  ownerStore.put('invoices',{id:'test-bill',ownerId:'o',propertyId:'p',roomId:'r',tenantId:'tenant',status:'issued',period:'2026-10',total:900000,paid:0,version:1});
  await ownerStore.commit();
  const snapshot=async actor=>(await request(actor,'/bootstrap')).json();
  const revision=async actor=>(await (await request(actor,actor==='o'?'/meter/updates':'/tenant/updates')).json()).revision;
  const before=await snapshot('t'),owner=await snapshot('o'),neighbor=await revision('neighbor');
  assert.equal(before.revision,await revision('t'));
  assert.equal(owner.revision,await revision('o'));
  const payload={title:'Kiểm tra đèn',body:'Đèn không sáng',roomId:'r',tenantId:'tenant',propertyId:'p',category:'Khác',submissionId:crypto.randomUUID()};
  const first=await request('t','/tickets',payload),again=await request('t','/tickets',payload);
  assert.ok(first.ok,await first.clone().text());
  assert.equal((await again.json()).id,(await first.json()).id);
  assert.equal((await request('t','/tickets',{...payload,title:'Khác'})).status,409);
  assert.equal((await snapshot('o')).data.tickets.length,1);
  assert.notEqual(await revision('o'),owner.revision);
  const tenantRevision=await revision('t');
  const receipt=await request('o','/actions/payment-record',{invoiceId:'test-bill',amount:900000,method:'cash',date:'2026-10-10',requestId:crypto.randomUUID(),expectedVersion:1,expectedBalance:900000});
  assert.ok(receipt.ok,await receipt.clone().text());
  assert.notEqual(await revision('t'),tenantRevision);
  assert.equal((await snapshot('t')).data.invoices[0].paid,900000);
  assert.equal(await revision('neighbor'),neighbor);
});
test('Worker publishes a tenant acknowledgement to that landlord’s contract revision',async t=>{
  const {request}=fixture(t);
  const updates='/meter/updates?scope=contracts';
  async function revision(actor){
    const response=await request(actor,updates);
    assert.equal(response.status,200);
    const {revision}=await response.json();
    assert.match(revision,/^[a-f0-9]{64}$/);
    return revision;
  }
  const before=await revision('o'), otherBefore=await revision('other');
  const confirmation='/contracts/c/confirmation';
  assert.equal((await request('other',confirmation)).status,404);
  assert.equal((await request('t',confirmation)).status,403);
  assert.deepEqual(await (await request('o',confirmation)).json(),{version:1,acceptedAt:null});
  assert.equal((await request('t','/actions/contract-accept',{id:'c',version:1})).status,200);
  assert.notEqual(await revision('o'),before);
  assert.equal(await revision('other'),otherBefore);
  assert.equal((await request('t',updates)).status,403);
  const {data}=await (await request('o','/bootstrap')).json();
  const contract=data.contracts.find(row=>row.id==='c');
  assert.ok(contract.acceptedAt);
  assert.deepEqual(await (await request('o',confirmation)).json(),{version:1,acceptedAt:contract.acceptedAt});
});

test('Worker finishes a queued export in its scheduler and privately serves its JSON',async t=>{
  const {sql,request,env}=fixture(t);
  const insert=sql.prepare("INSERT INTO records(collection,id,owner_id,property_id,data) VALUES('rooms',?,'o','p',?)");
  for(let n=0;n<1000;n++){
    const room={id:'bulk'+n,code:'B'+n,ownerId:'o',propertyId:'p'};
    insert.run(room.id,JSON.stringify(room));
  }
  const scope={propertyId:'p',operation:'export',collections:['rooms']};
  const preview=await (await request('o','/export/preview',scope)).json();
  const pending=await request('o','/export/download',{...scope,revision:preview.revision});
  assert.equal(pending.status,202);
  const {jobId}=await pending.json();
  await worker.scheduled({},env);
  const file=await request('o','/export/files/'+jobId);
  assert.equal(file.status,200);
  assert.equal((await file.json()).data.rooms.length,preview.counts.rooms);
  assert.equal((await request('other','/export/files/'+jobId)).status,404);
  assert.equal((await request('t','/export/files/'+jobId)).status,403);
});

test('UC18 Worker serializes decisions, invalidates stale requests and consumes accepted codes',async t=>{
  const {sql,env,request}=fixture(t);
  const owner=await openOwnerStore(env,{id:'o',role:'landlord'});
  owner.put('tenants',{id:'new-tenant',name:'Người thuê mới',ownerId:'o',propertyId:'p',roomId:'r',status:'active',email:'old@test.example'});
  await owner.commit();
  const account=sql.prepare("INSERT INTO users(id,name,email,password_hash,role,verified,created_at) VALUES(?,?,?,'unused','tenant',1,?)");
  for(const id of ['new-account','different-account']){
    account.run(id,id,id+'@test.example',new Date().toISOString());
    sql.prepare('INSERT INTO sessions VALUES(?,?,?)').run(createHash('sha256').update(id).digest('hex'),id,Date.now()+600000);
  }
  const code=async()=> (await (await request('o','/actions/invite-tenant',{id:'new-tenant'})).json()).inviteCode;
  const submit=(inviteCode,actor='new-account')=>request(actor,'/auth/link-tenant',{inviteCode});
  const endpoint='/auth/tenant-link-requests';
  const visible=async()=> (await (await request('o',endpoint)).json()).requests;
  const first=await code();
  assert.deepEqual(await (await submit(first)).json(),{ok:true,status:'pending'});
  assert.equal((await submit(first,'different-account')).status,409);
  const firstRequest=(await visible())[0];
  const second=await code();
  assert.equal((await (await request('new-account',endpoint)).json()).status,'expired');
  assert.equal((await request('o',endpoint,{id:firstRequest.id,decision:'approve'})).status,409);
  assert.deepEqual(await (await submit(second)).json(),{ok:true,status:'pending'});
  const pending=(await visible())[0];
  assert.equal(pending.requestedEmail,'new-account@test.example');
  assert.equal((await request('other',endpoint,{id:pending.id,decision:'reject'})).status,404);
  assert.equal((await request('new-account',endpoint,{id:pending.id,decision:'approve'})).status,403);
  const decisions=await Promise.all(['approve','reject'].map(decision=>request('o',endpoint,{id:pending.id,decision})));
  assert.deepEqual(decisions.map(result=>result.status).sort(),[200,409]);
  const decision=await decisions.find(result=>result.ok).json();
  const profile=JSON.parse(sql.prepare("SELECT data FROM records WHERE collection='tenants' AND id='new-tenant'").get().data);
  const linked=(await (await request('new-account','/bootstrap')).json()).user;
  assert.equal(profile.inviteCode,null);
  assert.equal(profile.email,decision.status==='approved'?'new-account@test.example':'old@test.example');
  assert.equal(linked.tenantId??null,decision.status==='approved'?'new-tenant':null);
  assert.equal((await submit(second,'different-account')).status,400);
});

test('linked tenant sees their residence before a contract and detects changes to their own support thread', async t => {
  const {sql,env,request}=fixture(t);
  sql.prepare("DELETE FROM records WHERE collection='contracts'").run();
  const store=await openOwnerStore(env,{id:'o',role:'landlord'});
  store.put('properties',{...store.get('properties','p'),name:'Nhà An Nhiên'});
  store.put('tenants',{...store.get('tenants','tenant'),name:'Người thuê mới',status:'pending',identityNumber:'012345678912'});
  await store.commit();
  const {data}=await (await request('t','/bootstrap')).json();
  assert.deepEqual(data.properties,[]); assert.deepEqual(data.rooms,[]);
  assert.equal(data.tenants.length,1);
  assert.equal(data.tenants[0].residencePropertyName,'Nhà An Nhiên');
  assert.equal(data.tenants[0].residenceRoomCode,'101');
  assert.equal(data.tenants[0].identityNumber,'••••8912');
  async function revision(actor){
    const res=await request(actor,'/tenant/updates');assert.equal(res.status,200);
    const {revision}=await res.json();assert.match(revision,/^[a-f0-9]{64}$/);return revision;
  }
  const before=await revision('t'), otherBefore=await revision('neighbor');
  const update=await openOwnerStore(env,{id:'o',role:'landlord'});
  update.put('tickets',{id:'question',tenantId:'tenant',ownerId:'o',propertyId:'p',roomId:'r',messages:[{body:'Đã phản hồi'}]});
  await update.commit();
  assert.notEqual(await revision('t'),before);
  assert.equal(await revision('neighbor'),otherBefore);
  assert.equal((await request('o','/tenant/updates')).status,403);
});

test('UC67 Worker scopes linked requests, preserves account email and commits a reviewed partial deletion once',async t=>{
  const {sql,env,request}=fixture(t);
  const store=await openOwnerStore(env,{id:'o',role:'landlord'});
  store.put('tenants',{...store.get('tenants','tenant'),name:'Test tenant',status:'left',moveOutDate:'2026-01-01',email:'profile@example.test'});
  store.put('contracts',{...store.get('contracts','c'),status:'ended'});await store.commit();
  const step=(actor,name,body)=>request(actor,'/actions/privacy-'+name,body);
  const response=await step('t','submit',{fields:['email','loginEmail','invoices']});assert.equal(response.status,200);
  const row=await response.json();
  assert.equal((await request('neighbor','/privacyRequests/'+row.id)).status,404);
  assert.equal((await request('other','/privacyRequests/'+row.id)).status,404);
  assert.equal((await step('t','preview',{id:row.id})).status,403);
  const preview=await (await step('o','preview',{id:row.id,settled:true,neededFields:[]})).json();
  assert.equal(preview.decisions.filter(d=>d.eligible).length,1);
  const confirmation={id:row.id,previewId:preview.previewId,fields:['email'],confirmed:true};
  assert.equal((await step('other','confirm',confirmation)).status,404);
  assert.equal((await (await step('o','confirm',confirmation)).json()).status,'partial');
  assert.equal((await step('o','confirm',confirmation)).status,200);
  const result=await (await request('t','/privacyRequests/'+row.id)).json();
  assert.equal(result.fingerprint,undefined);assert.equal(result.previewId,undefined);
  assert.equal((await (await request('t','/tenants/tenant')).json()).email,'');
  assert.equal(sql.prepare('SELECT email FROM users WHERE id=?').get('t').email,'t@test.example');
  assert.equal((await (await request('t','/bootstrap')).json()).data.privacyRequests.length,1);
});

test('UC70 Worker finalization saves private alerts and queues email once according to recipient preferences',async t=>{
  const {env,sql,request}=fixture(t),owner={id:'o',role:'landlord'};
  env.MAILER={fetch(){throw Error('No real mail in this test');}};
  sql.prepare('UPDATE users SET notification_preferences=? WHERE id=?').run(JSON.stringify({email_alerts:false}),'t');
  const store=await openOwnerStore(env,owner);
  let electric=0,water=0;
  for(let month=1;month<=4;month++){
    const usage=month===4?400:100;
    store.put('readings',{id:'read'+month,ownerId:'o',propertyId:'p',roomId:'r',period:'2026-0'+month,
      confirmed:month<4,electricOld:electric,electricNew:electric+usage,waterOld:water,waterNew:water+5});
    electric+=usage;water+=5;
  }
  await store.commit();
  const step=()=>request('o','/actions/reading-finalize',{id:'read4',confirmAnomaly:true});
  assert.equal((await step()).status,200);
  const fresh=await openOwnerStore(env,owner);
  const notices=fresh.list('notifications').filter(row=>row.readingId==='read4');
  assert.deepEqual(notices.map(row=>row.recipientUserId).sort(),['o','t']);
  const tenantNotice=notices.find(row=>row.recipientUserId==='t');
  assert.equal((await request('t','/notifications/'+tenantNotice.id)).status,200);
  assert.equal((await request('neighbor','/notifications/'+tenantNotice.id)).status,404);
  assert.equal((await step()).status,409);
  assert.deepEqual(sql.prepare('SELECT user_id FROM notification_mail_outbox').all().map(row=>row.user_id),['o']);
});

test('UC37/39 concurrent retries return the persisted payment and one ledger entry per receipt',async t=>{
  const {env,request}=fixture(t);
  const owner={id:'o',role:'landlord'};
  const store=await openOwnerStore(env,owner);
  store.put('invoices',{id:'bill',ownerId:'o',propertyId:'p',roomId:'r',tenantId:'tenant',status:'issued',total:10000,paid:0});await store.commit();
  async function duplicate(actor,action,input){
    const responses=await Promise.all([request(actor,'/actions/'+action,input),request(actor,'/actions/'+action,input)]);
    const results=await Promise.all(responses.map(response=>response.json()));
    assert.deepEqual(responses.map(response=>response.status),[200,200],JSON.stringify(results));
    assert.equal(results[0].id,results[1].id);return results[0];
  }
  const report={invoiceId:'bill',amount:2000,requestId:'tenant-first'};
  const pending=await duplicate('t','payment-report-transfer',report);
  assert.equal((await request('t','/actions/payment-report-transfer',{...report,amount:3000})).status,409);
  const secondTab={...report,requestId:'tenant-second-tab'};
  assert.equal((await request('t','/actions/payment-report-transfer',{...secondTab,amount:1000})).status,409);
  assert.equal((await (await request('t','/actions/payment-report-transfer',secondTab)).json()).id,pending.id);
  const receipt=await duplicate('o','payment-confirm-transfer',{id:pending.id});
  assert.equal(receipt.status,'confirmed');
  assert.equal((await request('o','/actions/payment-confirm-transfer',{id:receipt.id,amount:3000})).status,409);
  assert.equal((await request('o','/actions/payment-confirm-transfer',{id:receipt.id,reference:'changed'})).status,409);
  assert.equal((await (await request('t','/actions/payment-report-transfer',report)).json()).id,receipt.id);
  assert.equal((await (await request('t','/actions/payment-report-transfer',secondTab)).json()).id,receipt.id);
  assert.equal((await request('other','/actions/payment-confirm-transfer',{id:receipt.id})).status,404);
  assert.equal((await request('neighbor','/actions/payment-report-transfer',report)).status,404);
  await duplicate('o','payment-record',{invoiceId:'bill',method:'cash',amount:500,requestId:'owner-first',expectedBalance:8000});
  const fresh=await openOwnerStore(env,owner);
  assert.equal(fresh.get('invoices','bill').paid,2500);assert.equal(fresh.list('transactions').length,2);
});

test('cloud receipt correction, authorized PDF and all-device logout use the same confirmed figures', async t=>{
  const {request,env}=fixture(t);
  const store=await openOwnerStore(env,{id:'o',role:'landlord'});
  store.put('invoices',{id:'bill',ownerId:'o',propertyId:'p',roomId:'r',tenantId:'tenant',status:'issued',total:200000,paid:0,period:'2026-11'});await store.commit();
  const receipt=await (await request('o','/actions/payment-record',{invoiceId:'bill',amount:40000,method:'cash'})).json();
  const correction={id:receipt.id,requestId:'cloud-correction',reason:'Đã kiểm tra số tiền mặt',amount:60000,date:'2026-11-27',expectedRevision:0,expectedPaid:40000,expectedTotal:200000};
  assert.equal((await request('o','/actions/payment-correct',correction)).status,200);
  const path='/payments/'+receipt.id+'/pdf?definition=1';
  const pdf=await (await request('t',path)).json();
  assert.match(pdf.filename,/-v2\.pdf$/);assert.match(JSON.stringify(pdf.definition),/60\.000/);
  assert.equal((await request('neighbor',path)).status,404);
  const file=path.split('?')[0],binary=await request('t',file);
  assert.equal(binary.status,200);
  assert.equal(binary.headers.get('content-type'),'application/pdf');
  assert.equal(Buffer.from(await binary.arrayBuffer()).subarray(0,5).toString(),'%PDF-');
  assert.equal((await request('neighbor',file)).status,404);
  assert.equal((await request('o','/auth/logout',{allDevices:true})).status,200);
  assert.equal((await request('o','/bootstrap')).status,401);
  assert.equal((await request('t','/bootstrap')).status,200);
});

// The provider should receive decodable image data with no application metadata.
const sharp=(await import('sharp')).default;
const meterA=(await sharp('tests/fixtures/meter-synthetic.png').jpeg().toBuffer()).toString('base64');
const meterB=(await sharp('tests/fixtures/meter-synthetic.png').resize(240,90).jpeg().toBuffer()).toString('base64');
test('UC28 · Worker reads only new photos through Gemini and requires owner review',async t=>{
  const {env,request}=fixture(t),jobs=[];
  env.GEMINI_API_KEY='fixture';env.GEMINI_MODELS='fixture-model';
  let calls=0;
  t.mock.method(globalThis,'fetch',async(url,init)=>{
    calls++;
    const parts=JSON.parse(init.body).contents[0].parts;
    assert.deepEqual(parts[1].inlineData,{mimeType:'image/jpeg',data:meterA});
    assert.ok(!init.body.includes('meter.jpg'));
    return Response.json({candidates:[{finishReason:'STOP',content:{parts:[{text:JSON.stringify({readable:true,uncertain:false,reading:123,unit:'m3',reason:'clear'})}]}}]});
  });
  const file=await (await request('t','/files',{name:'meter.jpg',type:'image/jpeg',purpose:'meter',roomId:'r',data:meterA})).json();
  const photo={fileId:file.id};
  const sent=await request('t','/meter/submissions',{roomId:'r',period:'2026-11',utility:'water',photos:[photo]},'POST',{waitUntil:p=>jobs.push(p)});
  assert.equal(sent.status,202);
  const receipt=await sent.json(),path='/meter/submissions/'+receipt.id;
  assert.equal(jobs.length,1);
  await Promise.all(jobs);
  const get=actor=>request(actor,path+'/automatic?fileId='+file.id);
  assert.equal((await get('t')).status,403);assert.equal((await get('other')).status,404);
  const result=await (await get('o')).json();
  assert.equal(result.status,'ready',JSON.stringify(result));assert.equal(calls,1);
  assert.equal(result.proposal.reading.integerValue,123);
  for(const actor of ['t','o'])assert.ok(!JSON.stringify(await (await request(actor,'/bootstrap')).json()).includes(result.proposal.id));
  const retry=body=>request('o',path+'/automatic/retry',body);
  assert.equal((await retry({...photo,version:3})).status,409);
  assert.equal((await retry({...photo,version:1,host:'bad'})).status,400);
  assert.equal((await retry({...photo,version:1})).status,202);
  assert.equal(calls,2);
  const fresh=await (await get('o')).json();
  const approve=overrides=>request('o',path+'/review',{decision:'approve',version:1,value:123,selectedFileId:file.id,
    imageChecked:true,note:'Đã kiểm tra ảnh gốc',proposalId:fresh.proposal.id,...overrides});
  assert.equal((await approve({proposalId:result.proposal.id})).status,409);
  assert.equal((await approve({value:124})).status,400);
  assert.equal((await approve({imageChecked:false})).status,400);
  assert.equal((await approve()).status,200);assert.equal((await approve()).status,409);
});

test('UC28 · reread cancels old approval immediately and cannot overwrite a manual review',async t=>{
  const {env,request}=fixture(t);
  Object.assign(env,{GEMINI_API_KEY:'fixture',GEMINI_MODELS:'example'});
  const image={name:'electric.jpg',type:'image/jpeg',purpose:'meter',roomId:'r',data:meterA};
  const {id:fileId}=await (await request('o','/files',image)).json();
  const sent=await request('o','/meter/owner-evidence',{roomId:'r',period:'2026-11',utility:'electric',photos:[{fileId}]});
  assert.equal(sent.status,201);
  const row=await sent.json(),path='/meter/submissions/'+row.id;
  let release,entered;
  const calling=new Promise(resolve=>{entered=resolve;});
  let calls=0;
  t.mock.method(globalThis,'fetch',async()=>{
    if(++calls===2){entered();await new Promise(resolve=>{release=resolve;});}
    return Response.json({candidates:[{finishReason:'STOP',content:{parts:[{text:JSON.stringify({readable:true,uncertain:false,reading:123,unit:'kWh'})}]}}]});
  });
  const retry=()=>request('o',path+'/automatic/retry',{fileId,version:1});
  const first=await (await retry()).json();
  assert.equal(first.status,'ready');
  const next=retry();
  await calling;
  try{
    const view=await (await request('o',path+'/automatic')).json();
    assert.equal(view.status,'processing');
    assert.equal(view.proposal,null);
    assert.equal((await retry()).status,409);
    const review={decision:'approve',version:1,value:123,imageChecked:true,note:'Đã đối chiếu ảnh điện.'};
    assert.equal((await request('o',path+'/review',{...review,proposalId:first.proposal.id})).status,409);
    assert.equal((await request('o',path+'/review',review)).status,200);
  }finally{release();}
  assert.equal((await next).status,409);
  const updated=await (await request('o','/meter/submissions')).json();
  assert.equal(updated.records.find(item=>item.id===row.id).verificationSource,'manual');
});

test('UC28 · independent results per Worker photo, review refuses the wrong image and expired evidence',async t=>{
  const {request,env,sql}=fixture(t),pending=[];
  Object.assign(env,{GEMINI_API_KEY:'test',GEMINI_MODELS:'vision'});
  const upload=async data=>(await (await request('o','/files',{name:'photo.jpg',type:'image/jpeg',purpose:'meter',roomId:'r',data})).json()).id;
  const a=await upload(meterA),b=await upload(meterB);
  t.mock.method(globalThis,'fetch',async(_url,init)=>{
    const first=JSON.parse(init.body).contents[0].parts[1].inlineData.data===meterA;
    const data={readable:first,uncertain:!first,reading:351,unit:'m3',reason:'fixture'};
    return Response.json({candidates:[{finishReason:'STOP',content:{parts:[{text:JSON.stringify(data)}]}}]});
  });
  const response=await request('o','/meter/owner-evidence',{roomId:'r',period:'2026-11',utility:'water',photos:[{fileId:a},{fileId:b}]},'POST',{waitUntil:p=>pending.push(p)});
  assert.equal(response.status,201);
  const path='/meter/submissions/'+(await response.json()).id;
  await Promise.all(pending);
  const get=file=>request('o',path+'/automatic?fileId='+file);
  const first=await (await get(a)).json(),second=await (await get(b)).json();
  assert.equal(first.status,'ready');assert.equal(second.status,'needs_review');assert.equal(second.proposal,null);
  const input={version:1,decision:'approve',value:351,proposalId:first.proposal.id,selectedFileId:b,imageChecked:true,note:'Đã đối chiếu ảnh nước'};
  assert.equal((await request('o',path+'/review',input)).status,409);
  sql.prepare('UPDATE files SET expires_at=1 WHERE id=?').run(a);
  assert.equal((await get(a)).status,409);
  assert.equal((await request('o',path+'/review',{...input,selectedFileId:a})).status,410);
  assert.equal((await request('o','/meter/reader/status?utility=gas')).status,400);
  assert.equal((await request('o',path+'/locate',{})).status,404);
});

test('UC28 · Worker guards manual retry, changed files and an unavailable Gemini service',async t=>{
  const {env,request,blobs}=fixture(t);
  const file=await (await request('t','/files',{name:'capture.jpg',type:'image/jpeg',purpose:'meter',roomId:'r',data:meterA})).json();
  const sub=await (await request('t','/meter/submissions',{roomId:'r',period:'2026-11',utility:'water',photos:[{fileId:file.id}]})).json();
  const url='/meter/submissions/'+sub.id+'/automatic';
  const retry=(actor='o',override={})=>request(actor,url+'/retry',{fileId:file.id,version:1,...override});
  assert.equal((await request('t','/meter/reader/status')).status,403);
  assert.equal((await (await request('o','/meter/reader/status')).json()).available,false);
  assert.equal((await retry('t')).status,403);
  assert.equal((await retry('other')).status,404);
  assert.equal((await retry('o',{fileId:'other-file'})).status,403);
  assert.equal((await retry()).status,503);
  assert.equal((await (await request('o',url)).json()).status,'unavailable');
  Object.assign(env,{GEMINI_API_KEY:'test',GEMINI_MODELS:'model'});
  t.mock.method(globalThis,'fetch',async()=>{throw Error('offline')});
  const original=blobs.get(file.id);
  blobs.delete(file.id);
  assert.equal((await retry()).status,409);
  blobs.set(file.id,original);
  const result=await (await retry()).json();
  assert.equal(result.status,'unavailable');
  assert.equal(result.proposal,null);
  const review={decision:'approve',version:1,value:123,imageChecked:true,note:'Đã đối chiếu ảnh gốc.'};
  assert.equal((await request('o','/meter/submissions/'+sub.id+'/review',{...review,proposalId:'missing'})).status,409);
  assert.equal((await request('o','/meter/submissions/'+sub.id+'/review',review)).status,200);
});

test('cloud tenant submits a 4 MiB image, owner reviews, unrelated owner cannot read; expiry preserves history', async t => {
  const {sql,blobs,request}=fixture(t);
  const bytes=Buffer.alloc(4*1024*1024); bytes.set([255,216,255]);
  const upload=await request('t','/files',{name:'meter.jpg',type:'image/jpeg',purpose:'meter',roomId:'r',data:bytes.toString('base64')});
  assert.equal(upload.status,201);
  const file=await upload.json();
  assert.ok(blobs.get(file.id).options.expiration>Date.now()/1000);
  assert.equal((await request('other','/files/'+file.id)).status,404);
  assert.equal((await request('neighbor','/files/'+file.id)).status,404);
  const image=await request('o','/files/'+file.id+'?inline=1');
  assert.equal(image.status,200); assert.equal((await image.arrayBuffer()).byteLength,bytes.length);
  const body={roomId:'r',period:'2026-11',utility:'electric',photos:[{fileId:file.id}]};
  assert.equal((await request('t','/meter/submissions',{...body,value:123})).status,400);
  const sent=await request('t','/meter/submissions',body);
  assert.equal(sent.status,202); const sub=await sent.json();
  assert.equal(sub.photos[0].expiresAt,file.expiresAt);
  const ownerInbox=await (await request('o','/meter/submissions')).json();
  const review={decision:'approve',version:ownerInbox.records.find(r=>r.id===sub.id).version,value:123,imageChecked:true,note:'Đã đối chiếu ảnh gốc.'};
  assert.equal((await request('t','/meter/submissions/'+sub.id+'/review',review)).status,403);
  assert.equal((await request('o','/meter/submissions/'+sub.id+'/review',{...review,imageChecked:false})).status,400);
  const watched=async()=>(await (await request('t','/tenant/updates')).json()).revision,before=await watched();
  assert.equal((await request('o','/meter/submissions/'+sub.id+'/review',review)).status,200);
  // The tenant's open screen notices the decision, which never states the reading itself.
  assert.notEqual(await watched(),before);
  const told=(await (await request('t','/bootstrap')).json()).data.notifications.find(row=>row.meterSubmissionId===sub.id);
  assert.match(told.title,/^Đã xác minh ảnh công tơ/);assert.doesNotMatch(told.title+told.body,/123/);
  sql.prepare('UPDATE files SET expires_at=1 WHERE id=?').run(file.id);
  assert.equal((await request('o','/files/'+file.id)).status,410);
  const bootstrap=await (await request('o','/bootstrap')).json();
  assert.equal(bootstrap.data.readings[0].electricNew,123);
  assert.equal(bootstrap.data.meterSubmissions[0].status,'approved');
  const attachment=await (await request('o','/files',{name:'note.txt',type:'text/plain',data:'b2s='})).json();
  assert.equal(blobs.get(attachment.id).options?.expiration,undefined);
});

test('expired evidence blocks approval, allows a retake and retains the receipt', async t => {
  const {sql,request}=fixture(t);
  const file=await (await request('t','/files',{name:'photo.jpg',type:'image/jpeg',purpose:'meter',roomId:'r',data:'/9j/'})).json();
  const sub=await (await request('t','/meter/submissions',{roomId:'r',period:'2026-11',utility:'water',photos:[{fileId:file.id}]})).json();
  sql.prepare('UPDATE files SET expires_at=1 WHERE id=?').run(file.id);
  const url='/meter/submissions/'+sub.id+'/review';
  assert.equal((await request('o',url,{decision:'approve',version:1,imageChecked:true,value:20,note:'Đã xem công tơ nước.'})).status,410);
  assert.equal((await request('o',url,{decision:'reject',version:1,note:'Ảnh hết hạn, vui lòng chụp lại.'})).status,200);
  const data=(await (await request('t','/bootstrap')).json()).data;
  assert.equal(data.meterSubmissions[0].status,'rejected');
  assert.equal(data.readings.length,0);
});

test('stale D1 write rolls back its entire batch', async t => {
  const {env,sql}=fixture(t), owner=sql.prepare("SELECT * FROM users WHERE id='o'").get();
  const first=await openOwnerStore(env,owner), older=await openOwnerStore(env,owner);
  first.put('rooms',{...first.get('rooms','r'),code:'103'});
  older.put('rooms',{...older.get('rooms','r'),code:'104'});
  older.put('rooms',{id:'extra',ownerId:'o',propertyId:'p',code:'105'});
  await first.commit(); await assert.rejects(older.commit(),{status:409});
  const saved=await openOwnerStore(env,owner);
  assert.equal(saved.get('rooms','r').code,'103');
  assert.equal(saved.get('rooms','extra'),null);
});

test('mail verification uses a private delivery binding; OTP and reset grant are single use', async t=>{
  const {env,request}=fixture(t);
  const sent=[];
  env.MAILER={async fetch(_url,opts){sent.push(JSON.parse(opts.body));return new Response(null,{status:202});}};
  const email='demo@trozy.example', creds={email,password:'demo-pass-in-test'};
  assert.equal((await request('','/auth/register',{...creds,name:'Diệu Linh',phone:'0900000000',consent:true,role:'landlord'})).status,201);
  assert.equal((await request('','/auth/login',creds)).status,403);
  const token=new URL(sent.at(-1).url).searchParams.get('token');
  assert.equal((await request('','/auth/verify-email',{token})).status,200);
  const replay=await request('','/auth/verify-email',{token});
  assert.equal(replay.status,409);
  assert.equal(replay.headers.get('set-cookie'),null);
  assert.match((await replay.json()).error,/đã được xác thực/);
  assert.equal((await request('','/auth/login',creds)).status,200);
  assert.equal((await request('','/auth/forgot-password',{email})).status,200);
  const otp=sent.at(-1).otp;
  const grant=await request('','/auth/verify-reset-otp',{email,otp});
  assert.equal(grant.status,200);
  assert.equal((await request('','/auth/verify-reset-otp',{email,otp})).status,400);
  const reset={password:'a-new-demo-pass',confirmation:'a-new-demo-pass',token:(await grant.json()).resetToken};
  assert.equal((await request('','/auth/reset-password',reset)).status,200);
  assert.equal((await request('','/auth/reset-password',reset)).status,400);
  assert.equal((await request('','/auth/login',creds)).status,401);
});

test('landlord signup waits for mail, verifies the inbox once and opens an isolated workspace', async t=>{
  const {env,request,sql}=fixture(t);
  const email='new-owner@example.test';
  const details={name:'Chủ trọ mới',phone:'0912345678',password:'owner-password',consent:true};
  const start=await request('','/auth/landlord-signup',{email});
  assert.equal(start.status,202);
  assert.equal((await start.json()).delivery,'pending');
  assert.equal(sql.prepare('SELECT count(*) AS n FROM users WHERE email=?').get(email).n,0);
  assert.equal((await request('','/auth/login',{email,password:details.password})).status,401);
  const sent=[];
  env.TROZY_PUBLIC_URL='https://trozy.example';
  env.MAILER={async fetch(_url,opts){sent.push(JSON.parse(opts.body));return new Response(null,{status:202});}};
  await worker.scheduled({},env);
  await worker.scheduled({},env);
  assert.equal(sent.length,1);
  assert.equal(sent[0].to,email);
  const link=new URL(sent[0].url);
  assert.equal(link.origin,env.TROZY_PUBLIC_URL);
  assert.equal(link.searchParams.get('action'),'create-landlord');
  const token=new URLSearchParams(link.hash.slice(1)).get('token');
  assert.ok(token);
  assert.equal((await request('','/auth/landlord-activate',{...details,token,consent:false})).status,400);
  const activated=await request('','/auth/landlord-activate',{...details,token,role:'tenant',email:'other@test.example',landlord_id:'o'});
  assert.equal(activated.status,201);
  assert.equal(activated.headers.get('Set-Cookie'),null);
  assert.equal((await request('','/auth/landlord-activate',{...details,token})).status,400);
  const login=await request('','/auth/login',{email,password:details.password});
  assert.equal(login.status,200);
  const session=login.headers.get('Set-Cookie').split(';')[0].slice('trozy_session='.length);
  const bootstrap=await (await request(session,'/bootstrap')).json();
  assert.equal(bootstrap.user.role,'landlord');
  assert.equal(bootstrap.user.email,email);
  assert.deepEqual(bootstrap.data.properties,[]);
  assert.deepEqual(bootstrap.data.rooms,[]);
});

test('a signup request never replaces an existing account or discloses a verification link',async t=>{
  const {env,request,sql}=fixture(t);
  const sent=[];
  env.MAILER={async fetch(_url,opts){sent.push(JSON.parse(opts.body));return new Response(null,{status:202});}};
  const start=await request('','/auth/landlord-signup',{email:'o@test.example'});
  assert.equal(start.status,202);
  assert.equal(sent.length,0);
  const fresh=await request('','/auth/landlord-signup',{email:'fresh@example.test'});
  assert.equal(fresh.status,202);
  assert.equal(sent.length,1);
  assert.deepEqual(await start.json(),await fresh.json());
  const token=new URLSearchParams(new URL(sent[0].url).hash.slice(1)).get('token');
  sql.prepare('UPDATE landlord_signups SET expires_at=1').run();
  const expired=await request('','/auth/landlord-activate',{token,name:'Họ tên',phone:'0987654321',password:'expired-pass',consent:true});
  assert.equal(expired.status,400);
});

test('delivery failure retries later and resend works for an unfinished landlord signup',async t=>{
  const {env,request,sql}=fixture(t);
  const email='retry@example.test';
  env.TROZY_PUBLIC_URL='https://trozy.example';
  env.MAILER={async fetch(){return new Response(null,{status:503});}};
  assert.equal((await request('','/auth/landlord-signup',{email})).status,202);
  assert.ok(sql.prepare('SELECT next_send_at FROM landlord_signups WHERE email=?').get(email).next_send_at);
  sql.prepare('UPDATE landlord_signups SET next_send_at=0').run();
  const sent=[];
  env.MAILER={async fetch(_url,opts){sent.push(JSON.parse(opts.body));return new Response(null,{status:202});}};
  await worker.scheduled({},env);
  assert.equal(sent.length,1);
  await request('','/auth/resend-registration',{email});
  assert.equal(sent.length,1);
  sql.prepare('UPDATE landlord_signups SET requested_at=requested_at-600001').run();
  await request('','/auth/resend-registration',{email});
  assert.equal(sent.length,2);
  assert.notEqual(sent[0].url,sent[1].url);
  sql.prepare('UPDATE landlord_signups SET requested_at=0').run();
  await worker.scheduled({},env);
  assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM landlord_signups').get().n,0);
});

test('a failed resend keeps the previously delivered landlord link usable',async t=>{
  const {env,request,sql}=fixture(t);
  const email='resend-owner@example.test';
  let delivered;
  env.MAILER={async fetch(_url,options){delivered=JSON.parse(options.body);return new Response(null,{status:202});}};
  await request('','/auth/landlord-signup',{email});
  const token=new URLSearchParams(new URL(delivered.url).hash.slice(1)).get('token');
  sql.prepare('UPDATE landlord_signups SET requested_at=requested_at-600001 WHERE email=?').run(email);
  env.MAILER={async fetch(){return new Response(null,{status:503});}};
  await request('','/auth/resend-registration',{email});
  assert.ok(sql.prepare('SELECT next_send_at FROM landlord_signups WHERE email=?').get(email).next_send_at);
  const activated=await request('','/auth/landlord-activate',{token,name:'Chủ thử',phone:'0912345678',password:'owner-password',consent:true});
  assert.equal(activated.status,201);
});

test('notification dispatch uses the authorized recipient list and persists delivery',async t=>{
  const {env,request,sql}=fixture(t),sent=[];
  env.MAILER={async fetch(_url,opts){sent.push(JSON.parse(opts.body));return new Response(null,{status:202});}};
  const r=await request('o','/actions/notification-send',{propertyId:'p',scope:'tenant',tenantId:'tenant',title:'Lịch bảo trì',body:'Bảo trì vào sáng mai.'});
  assert.equal(r.status,200);assert.equal((await r.json()).emailQueued,1);
  await worker.scheduled({},env);
  await worker.scheduled({},env);
  assert.equal(sent.length,1);assert.equal(sent[0].to,'t@test.example');
  assert.equal(sql.prepare('SELECT status FROM notification_mail_outbox').get().status,'sent');
});

test('UC54 cloud reminders go to the linked tenant and owner once per phase and respect channel preferences',async t=>{
  const {env,sql}=fixture(t),sent=[];
  env.MAILER={async fetch(_url,opts){sent.push(JSON.parse(opts.body));return new Response(null,{status:202});}};
  const owner={role:'landlord',id:'o'};
  async function bill(dueDate){
    const store=await openOwnerStore(env,owner);
    store.put('invoices',{id:'due',ownerId:'o',propertyId:'p',roomId:'r',tenantId:'tenant',period:dueDate.slice(0,7),dueDate,total:100,paid:0,status:'issued'});
    await store.commit();
  }
  await bill(new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Ho_Chi_Minh'}).format(new Date()));
  for(let i=0;i<3;i++)await worker.scheduled({},env);
  assert.deepEqual(sent.map(m=>m.to).sort(),['o@test.example','t@test.example']);
  sql.prepare('UPDATE users SET notification_preferences=? WHERE id=?').run(JSON.stringify({email_invoices:false}),'t');
  await bill('2020-01-01');
  for(let i=0;i<3;i++)await worker.scheduled({},env);
  assert.equal(sent.length,3);assert.equal(sent[2].to,'o@test.example');assert.match(sent[2].subject,/quá hạn/);
});

test('public binary upload enforces size and capacity before any KV write',async t=>{
  const {request,sql,env,blobs}=fixture(t);
  const bytes=Buffer.alloc(5*1024*1024+1);
  const huge=await worker.fetch(new Request('https://trozy.example/api/files',{method:'POST',
    headers:{cookie:'trozy_session=o','Content-Type':'application/octet-stream','X-Trozy-Upload':encodeURIComponent(JSON.stringify({type:'image/png',name:'large.png',purpose:'meter',roomId:'r'}))},
    body:bytes}),env);
  assert.equal(huge.status,413);assert.equal(blobs.size,0);
  const ok=await (await request('o','/files',{name:'text.txt',type:'text/plain',data:'eA=='})).json();
  // Model the full 1 GB namespace with 200 valid 5 MB metadata rows.
  sql.prepare('UPDATE files SET size=5000000 WHERE id=?').run(ok.id);
  const insert=sql.prepare(`INSERT INTO files(id,owner_id,uploader_id,name,type,content_hash,size,purpose,created_at,state)
    SELECT ?,owner_id,uploader_id,name,type,content_hash,size,purpose,created_at,state FROM files WHERE id=?`);
  for(let i=1;i<200;i++)insert.run('quota-'+i,ok.id);
  assert.equal((await request('t','/files',{name:'image.jpg',type:'image/jpeg',purpose:'meter',roomId:'r',data:'/9j/'})).status,507);
  assert.equal(blobs.size,1);
});

test('UC16 rejects identity and unknown documents before Gemini and sends only screened contract text',async t=>{
  const {env,blobs,request}=fixture(t);
  const image='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jgT8AAAAASUVORK5CYII=';
  const contractText='HỢP ĐỒNG THUÊ PHÒNG\nBên thuê: Nguyễn An\nPhòng: 101\nGiá thuê: 3.500.000 đồng\nSố CCCD: 012345678901';
  const input={roomId:'r',collection:'contracts',source:'paper-contract',fileName:'contract.png',geminiConsent:true,contractText};
  const extract=(user,changes={})=>request(user,'/paper-contract/extract',{...input,...changes});
  assert.equal((await extract('o')).status,503);
  Object.assign(env,{GEMINI_API_KEY:'fixture-private-key',GEMINI_MODELS:'test-model'});
  let output={isRentalContract:true,room:'101',rent:'3.500.000 đồng',endDate:'2026-02-31',identityNumber:'invalid'},calls=0;
  t.mock.method(globalThis,'fetch',async(url,init)=>{
    calls++;
    assert.equal(new URL(url).hostname,'generativelanguage.googleapis.com');
    const payload=JSON.parse(init.body);
    assert.equal(payload.contents[0].parts.length,1);
    assert.match(payload.contents[0].parts[0].text,/3\.500\.000/);
    assert(!init.body.includes('012345678901'));assert(!init.body.includes('inlineData'));
    assert(!init.body.includes('fixture-private-key'));
    return Response.json({candidates:[{content:{parts:[{text:JSON.stringify(output)}]}}]});
  });
  assert.equal((await extract('t')).status,403);
  assert.equal((await extract('other')).status,404);
  assert.equal((await extract('o',{geminiConsent:false})).status,400);
  assert.equal((await extract('o',{fileName:'CCCD.png'})).status,400);
  assert.equal((await extract('o',{id:'c'})).status,409);
  for(const contractText of ['CĂN CƯỚC CÔNG DÂN\nHọ tên: Ví Dụ','Ảnh chụp không rõ','HỢP ĐỒNG THUÊ NHÀ\nCITIZEN IDENTITY CARD\nGiá thuê: 500000']){
    assert.equal((await extract('o',{contractText})).status,422);
  }
  assert.equal((await extract('o',{contractText:undefined,image})).status,422);
  assert.equal(calls,0);
  assert.deepEqual(await (await extract('o')).json(),{fields:{roomId:'r',rent:'3500000'}});
  assert.equal((await request('o','/paper-contract/confirm',{roomId:'r',collection:'contracts'})).status,200);
  assert.equal(calls,1);assert.equal(blobs.size,0);
  output={isRentalContract:false,rent:'1'};
  assert.equal((await extract('o')).status,422);
});

test('Worker uses Gemini for scoped drafts and saved repair tickets and keeps review manual',async t=>{
  const {env,sql,request}=fixture(t);
  const status=async()=>await (await request('o','/ai/status')).json();
  assert.equal((await status()).available,false);
  Object.assign(env,{GEMINI_API_KEY:'fixture-private-key',GEMINI_MODELS:'test-model'});
  assert.equal((await status()).provider,'gemini');
  let savedAtFetch=false, calls=0;
  t.mock.method(globalThis,'fetch',async(url,init)=>{
    calls++;
    const prompt=JSON.parse(JSON.parse(init.body).contents[0].parts[0].text);
    let answer;
    if(prompt.allowedCategories){
      savedAtFetch=!!sql.prepare("SELECT id FROM records WHERE collection='issues'").get();
      assert(!JSON.stringify(prompt).includes('person@example.test'));
      answer={category:'Khác',priority:'low',confidence:70,reasons:['Cần kiểm tra.'],suggestedTitle:'Kiểm tra ổ cắm',suggestedSteps:[]};
    }else answer=prompt.draft;
    return Response.json({candidates:[{content:{parts:[{text:JSON.stringify(answer)}]}}]});
  });
  const draft=await (await request('o','/extensions/B01',{question:'Soạn thông báo kiểm tra điện nước'})).json();
  assert.equal(draft.result.engine,'gemini',JSON.stringify(draft));
  const description='Ổ cắm có tia lửa, liên hệ person@example.test';
  const response=await request('t','/issues',{title:'Kiểm tra ổ cắm',description,roomId:'r',propertyId:'p',category:'Điện'});
  const issue=await response.json();
  assert.equal(response.status,201,JSON.stringify(issue));
  assert(savedAtFetch);assert.equal(issue.classificationProposal.engine,'gemini');
  assert.equal(issue.classificationProposal.priority,'urgent');assert(issue.classificationProposal.requiresConfirmation);
  assert.equal((await request('t','/issues/retry-classification',{id:issue.id})).status,403);
  const retry=await (await request('o','/issues/retry-classification',{id:issue.id})).json();
  assert.equal(retry.classificationHistory.length,2);
  assert.equal(calls,3);
});

test('Worker D1 · bảo vệ mốc bàn giao, giá nháp và tháng trả phòng', async t=>{
  const send=await billingFixture(t);
  const handover={contractId:'c',tenantId:'tenant',roomId:'r',propertyId:'p',type:'move_in',
    date:'2026-11-01',condition:'Đã kiểm tra',electricReading:1000,waterReading:100};
  const {id}=await send('handovers',handover,201);
  await send('actions/handover-confirm',{id});
  await send('actions/handover-confirm',{id},200,'POST','t');
  await send('handovers',handover,409);
  const draft=await send('actions/invoice-draft',{roomId:'r',period:'2026-11'});
  await send('actions/contract-renew',{id:'c',endDate:'2099-12-31',effectiveDate:'2026-11-01',rent:3600000});
  await send('actions/invoice-issue',{id:draft.id},409);
  const preview=await send('actions/invoice-preview',{id:draft.id,rent:3600000});
  assert.equal(preview.total,draft.total+100000);
  await send('actions/contract-end',{id:'c',endDate:'2026-11-30',reason:'Đã thống nhất lịch'});
  await send('actions/invoice-draft',{roomId:'r',period:'2026-12'},409);
  const issued=await send('actions/invoice-issue',{id:draft.id,rent:3600000,previewToken:preview.previewToken});
  assert.equal(issued.total,preview.total);
});

async function billingFixture(t){
  const {request,env}=fixture(t);
  const store=await openOwnerStore(env,{id:'o',role:'landlord'});
  store.put('contracts',{...store.get('contracts','c'),rent:3500000,deposit:3500000,version:1});
  store.put('rooms',{...store.get('rooms','r'),price:3500000,status:'occupied'});
  store.put('readings',{id:'nov',ownerId:'o',propertyId:'p',roomId:'r',period:'2026-11',
    confirmed:true,electricOld:1000,electricNew:1100,waterOld:100,waterNew:105});
  await store.commit();
  return async(path,data,code=200,method,user='o')=>{
    const res=await request(user,'/'+path,data,method);
    const body=await res.json();
    assert.equal(res.status,code,path+' '+(body.error||''));return body;
  };
}
const nov={roomId:'r',period:'2026-11'};
test('Worker D1 · closed lease keeps its paid final bill and an independent, idempotent recovery for an already billed month',async t=>{
  const {request,env}=fixture(t);
  const store=await openOwnerStore(env,{id:'o',role:'landlord'});
  store.put('contracts',{...store.get('contracts','c'),status:'ended',agreedEndDate:'2026-12-31'});
  const common={ownerId:'o',propertyId:'p',roomId:'r',tenantId:'tenant',contractId:'c',status:'issued',total:0,paid:0};
  store.put('invoices',{...common,id:'paid',period:'2026-11'});
  store.put('invoices',{...common,id:'final',period:'2026-12',finalInvoice:true});
  await store.commit();
  const claim={id:'final',period:'2026-11',dueDate:'2099-01-01',reason:'Tiền gửi xe bổ sung',amount:50000,confirmed:true,requestId:'claim-001'};
  const path='/actions/invoice-recover';
  assert.equal((await request('t',path,claim)).status,403);
  assert.equal((await request('other',path,claim)).status,404);
  const sent=await request('o',path,claim);
  assert.equal(sent.status,200);
  const bill=await sent.json();
  assert.equal((await (await request('o',path,claim)).json()).id,bill.id);
  assert.equal((await request('o',path,{...claim,requestId:'request-2'})).status,409);
  assert.equal((await request('o','/actions/invoice-issue',nov)).status,409);
  assert.equal((await request('neighbor','/invoices/'+bill.id)).status,404);
  const tenant=(await (await request('t','/bootstrap')).json()).data;
  assert.equal(tenant.invoices.find(x=>x.recoveryOf==='final').total,50000);
  assert.equal(tenant.notifications.filter(n=>n.body.includes(claim.reason)).length,1);
  assert.equal(tenant.invoices.find(i=>i.id==='paid').total,0);
});

const cost={...nov,propertyId:'p',tenantId:'tenant',type:'charge',amount:60000,reason:'Sửa vòi nước',requestId:'charge-nov'};
test('Worker D1 rejects stale preview and publishes the reviewed amount to the tenant only once',async t=>{
  const call=await billingFixture(t);
  const fee=await call('charges',cost,201);
  const {id}=await call('actions/invoice-draft',nov);
  const first=await call('actions/invoice-preview',{...nov,id});
  assert.ok(first.previewToken);
  await call('charges/'+fee.id,{amount:170000},200,'PATCH');
  await call('actions/invoice-issue',{...nov,id,previewToken:first.previewToken},409);
  assert.equal((await call('invoices/'+id)).status,'draft');
  const snapshot=await call('actions/invoice-preview',{...nov,id});
  assert.equal(snapshot.total-first.total,110000);
  await call('actions/invoice-issue',{...nov,id,previewToken:snapshot.previewToken});
  const tenant=await call('bootstrap',undefined,200,'GET','t');
  assert.deepEqual(tenant.data.invoices.map(r=>r.total),[snapshot.total]);
});
for(const [collection,path,body,code] of [
  ['charges','charges',cost,201],
  ['deposits','actions/deposit-record',{contractId:'c',amount:350000,type:'receipt',note:'Cọc mẫu',requestId:'deposit-once'},200],
]){
  test('Worker D1 concurrent '+collection+' retries commit only one record',async t=>{
    const call=await billingFixture(t);
    const revision=async()=>(await call('meter/updates')).revision;
    const before=await revision();
    const [a,b]=await Promise.all([call(path,body,code),call(path,body,code)]);
    assert.ok(a.id);assert.equal(a.id,b.id);assert.notEqual(await revision(),before);
    await call(path,{...body,amount:body.amount+1000},409);
    assert.deepEqual((await call('bootstrap')).data[collection].map(r=>r.amount),[body.amount]);
  });
}
test('Worker D1 refuses stale expense edits and stale deletions, accepts the current version',async t=>{
  const call=await billingFixture(t);
  const tx=await call('transactions',{propertyId:'p',type:'expense',amount:450000,date:'2026-11-03',category:'Sửa chữa',description:'Sơn tường'},201);
  const key='transactions/'+tx.id;
  const updated=await call(key,{expectedVersion:1,amount:525000},200,'PATCH');
  await call(key,{expectedVersion:1,amount:450000},409,'PATCH');
  await call(key,{expectedVersion:1},409,'DELETE');
  assert.equal((await call(key)).amount,525000);
  await call(key,{expectedVersion:updated.version},200,'DELETE');
  assert.equal((await call('bootstrap')).data.transactions.length,0);
});

test('D1 tenant bootstrap loads only leased room histories and individual invoices, falling back for scheduled work',async t=>{
  const {env,request}=fixture(t),owner={id:'o',role:'landlord'},user={id:'t',role:'tenant',landlord_id:'o',tenant_id:'tenant'};
  const store=await openOwnerStore(env,owner);
  store.put('contracts',{...store.get('contracts','c'),currentRoomFrom:'2024-03-01',roomPeriods:[{roomId:'old',from:'2024-02-01',until:'2024-02-29'}]});
  for(const roomId of ['old','r','next']){
    for(const period of ['2024-02','2024-03'])store.put('readings',{ownerId:'o',propertyId:'p',id:roomId+period,roomId,period,confirmed:true});
  }
  for(const tenantId of ['tenant','n']){
    store.put('invoices',{ownerId:'o',propertyId:'p',id:'i'+tenantId,tenantId,roomId:tenantId==='n'?'next':'r',period:'2024-02',status:'issued',total:1000,paid:1000});
    store.put('payments',{ownerId:'o',propertyId:'p',id:'p'+tenantId,tenantId,amount:1000,invoiceId:'i'+tenantId,kind:'receipt'});
  }
  await store.commit();
  const options={includeFiles:false,tenantBootstrap:true};
  const view=await openOwnerStore(env,user,options);
  assert.deepEqual(view.list('invoices').map(r=>r.id),['itenant']);
  assert.deepEqual(view.list('payments').map(r=>r.id),['ptenant']);
  assert.deepEqual(view.list('readings').map(r=>r.id),['old2024-02','old2024-03','r2024-02','r2024-03']);
  const result=await (await request('t','/bootstrap')).json();
  assert.deepEqual(result.data.readings.map(r=>r.id),['old2024-02','r2024-03']);
  assert.deepEqual(result.data.invoices.map(r=>r.id),['itenant']);
  const all=await openOwnerStore(env,owner);
  all.put('occupancyTransfers',{id:'scheduled',ownerId:'o',status:'scheduled',date:'2020-03-01'});
  await all.commit();
  assert.equal((await openOwnerStore(env,user,options)).list('invoices').length,2);
});

test('D1 simultaneous distinct payment forms warn before writing a second receipt',async t=>{
  const {env,request}=fixture(t),owner={id:'o',role:'landlord'};
  const store=await openOwnerStore(env,owner);
  store.put('invoices',{id:'bill',ownerId:'o',propertyId:'p',roomId:'r',tenantId:'tenant',status:'issued',total:10000,paid:0});
  await store.commit();
  const action=requestId=>request('o','/actions/payment-record',{invoiceId:'bill',amount:500,method:'cash',requestId});
  const responses=await Promise.all([action('form-first'),action('form-second')]);
  assert.deepEqual(responses.map(r=>r.status).sort(),[200,409]);
  assert.ok((await responses.find(r=>r.status===409).json()).duplicateToken);
  const saved=await openOwnerStore(env,owner);
  assert.equal(saved.list('transactions').length,1);
  assert.equal(saved.get('invoices','bill').paid,500);
});
