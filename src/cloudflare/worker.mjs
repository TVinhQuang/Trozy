import {mailConfigured,queueNewNotices,queueAutomaticReminders,deliverQueuedNotifications} from './mail.mjs';
import {exportJobs,ownedExport,prepareExportFile,finishExport,requestExport} from '../backend/scoped-export.mjs';
import {audit,createRecord,dataFor,dataSources,deleteRecord,fail,generateReminders,getRecord,importRecords,matchingAudits,ownerId,performAction,prepareBillingDrafts,previewImport,publicTenant,updateRecord} from '../backend/domain.mjs';
import {COLLECTIONS,hashToken,id,now,safeUser,today} from '../backend/model.mjs';
import {tenantUpdatesParams,tenantUpdatesQuery,tenantUpdatesResult} from '../backend/tenant-updates.mjs';
import {readContractConfirmation} from '../backend/contract-confirmation.mjs';
import {applyDueTransfers,occupancyAction} from '../backend/occupancy.mjs';
import {meterWorkflow} from '../backend/meter-workflow.mjs';
import {geminiVisionEnabled} from '../ai/gemini.mjs';
import {visionStatus} from '../backend/meter-vision.mjs';
import {automaticView,readNewPhotos,readPhoto,reviewProposal} from './meter-vision.mjs';
import {accessLogQuery} from '../backend/access-log.mjs';
import {classifyMaintenance} from '../ai/maintenance-engine.mjs';
import {workerGemini} from '../ai/llm.mjs';
import {contractTarget,contractExcerpt,readPaperContract,proposedFields} from '../backend/paper-contract.mjs';
import {answerQuestion} from '../ai/copilot-engine.mjs';
import {analyzeUtilities} from '../ai/anomalies.mjs';
import {scopeInput,validateResult,syncUtilityNotifications,alertFingerprint} from '../backend/ai-scope.mjs';
import {contractDocument,invoiceDocument,receiptDocument} from '../backend/business-documents.mjs';
import {authRoute,limit,processLandlordSignups,sessionUser} from './auth.mjs';
import {openOwnerStore} from './store.mjs';
import {releaseFormerAccounts} from '../backend/tenant-release.mjs';
import {cleanInterruptedUploads,downloadFile,uploadFile} from './files.mjs';

const capabilities={B01:true,B02:true,B04:true,B05:false,browserPdf:true,binaryUpload:true};
const json=(value,status=200,headers={})=>Response.json(value,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff',...headers}});

async function readBytes(request,maxBytes) {
  if(!request.body)fail(400,'Yêu cầu thiếu dữ liệu.');
  const reader=request.body.getReader(),chunks=[];
  let size=0;
  while(true){
    const {done,value}=await reader.read(); if(done) break;
    size+=value.byteLength;
    if(size>maxBytes){await reader.cancel();fail(413,'Dữ liệu vượt dung lượng cho phép.');}
    chunks.push(value);
  }
  return Buffer.concat(chunks);
}
async function requestBody(request) {
  if(['GET','HEAD'].includes(request.method)||!request.body) return {};
  if(!request.headers.get('Content-Type')?.toLowerCase().startsWith('application/json')) fail(415,'Yêu cầu cần sử dụng JSON.');
  const bytes=await readBytes(request,8*1024*1024);
  if(!bytes.length) return {};
  try {const body=JSON.parse(bytes.toString('utf8'));if(body&&typeof body==='object'&&!Array.isArray(body)) return body;} catch {}
  fail(400,'Dữ liệu JSON không hợp lệ.');
}
function access(env,user,row,resource,key,action,outcome) {
  return env.DB.prepare('INSERT INTO access_events(id,ownerId,propertyId,actorId,actorName,createdAt,resource,recordId,action,outcome) VALUES(?,?,?,?,?,?,?,?,?,?)')
    .bind(id('access'),ownerId(user)||user.id,row?.ownerId===ownerId(user)?row.propertyId||null:null,user.id,user.name,now(),resource,key,action,outcome);
}
// Load what a request can use. Anything not named here takes the store default.
function storeScope(user,method,path) {
  if(path.startsWith('/export/files/')||path==='/export/jobs')return {only:['exportJobs','properties']};
  if(path.startsWith('/export'))return {without:[]};
  if(method!=='GET')return {};
  if(path.startsWith('/access-log'))return {only:['properties']};
  const collection=path==='/meter/submissions'?'meterSubmissions':/^\/([A-Za-z]+)(?:\/[^/]+)?$/.exec(path)?.[1];
  if(collection==='files'||COLLECTIONS.includes(collection)) {
    if(user.role==='tenant')return {tenantBootstrap:true};
    return {only:collection==='files'?[]:dataSources(collection)};
  }
  return {without:['audits','writeReceipts']};
}
async function processExports(env,user){
  const store=await openOwnerStore(env,user,{includeFiles:false,without:[]});
  for(const job of store.list('exportJobs',user.id)){
    if(job.expiresAt<=Date.now()){store.remove('exportJobs',job.id);continue;}
    if(job.status!=='queued')continue;
    const payload=prepareExportFile(store,user,job);
    if(payload)await env.FILES.put('export/'+job.id,payload,{expiration:Math.max(Math.ceil(job.expiresAt/1000),Math.ceil(Date.now()/1000)+61)});
    finishExport(store,job,!!payload);
    if(payload)audit(store,user,job.operation,'data',{id:job.propertyId,propertyId:job.propertyId},job.collections.join(', '));
  }
  await store.commit(queueNewNotices(env,store));
  return store.version;
}

const scheduledMark=(env,name,cursor)=>env.DB.prepare('INSERT INTO scheduled_work(name,cursor) VALUES(?,?) ON CONFLICT(name) DO UPDATE SET cursor=excluded.cursor')
  .bind(name,cursor).run();
const releaseAccounts=(env,store,landlord)=>releaseFormerAccounts(store,landlord)
  .flatMap(({writes})=>writes.map(([sql,params])=>env.DB.prepare(sql).bind(...params)));
function sendNewMail(env,ctx){
  if(!ctx?.waitUntil||!mailConfigured(env))return;
  ctx.waitUntil(deliverQueuedNotifications(env,{freshOnly:true}).catch(error=>console.error('Trozy mail delivery failed',error.name)));
}
/**
 * Each landlord keeps the day and revision of the last finished pass. A pass is due
 * once a day and again after a change, so idle accounts cost no reads. A retry mark
 * is written before the work: an account that fails or exhausts the CPU limit goes to
 * the back of the queue ('retry' sorts after dates, the oldest attempt first).
 */
const LANDLORD_CRON='0,30,45 * * * *';
async function runLandlordSchedule(env){
  const date=today();
  const due=await env.DB.prepare(`SELECT u.* FROM users u
    LEFT JOIN owner_revisions r ON r.owner_id=u.id
    LEFT JOIN scheduled_work w ON w.name='owner:'||u.id
    WHERE u.role='landlord' AND (w.cursor IS NULL OR w.cursor<>?||':'||coalesce(r.version,0))
    ORDER BY coalesce(w.cursor,''),u.id LIMIT 4`).bind(date).all();
  let failed=0;
  for(const user of due.results){
    await scheduledMark(env,'owner:'+user.id,'retry:'+Date.now());
    try{
      const store=await openOwnerStore(env,user,{includeFiles:false});
      applyDueTransfers(store,user);generateReminders(store,user);prepareBillingDrafts(store,user);
      const released=releaseAccounts(env,store,user);
      await store.commit([...released,...queueNewNotices(env,store),...queueAutomaticReminders(env,store,user.id)]);
      const version=store.list('exportJobs',user.id).length?await processExports(env,user):store.version;
      await scheduledMark(env,'owner:'+user.id,date+':'+version);
    }catch(error){failed++;console.error('Trozy scheduled account failed',user.id,error.name,error.status||'');}
  }
  if(failed)throw new Error(failed+' scheduled account(s) failed');
}

async function api(request,env,url,path,ctx) {
  const method=request.method;
  if(method==='GET'&&path==='/health') {
    await env.DB.prepare('SELECT version FROM owner_revisions LIMIT 1').first();
    return json({ok:true,database:'d1',files:'kv',landlordSignup:true,mailAvailable:mailConfigured(env)});
  }
  if(!['GET','HEAD'].includes(method)){
    const origin=request.headers.get('Origin');
    if(request.headers.get('Sec-Fetch-Site')==='cross-site'||(origin&&origin!==url.origin)) fail(403,'Nguồn yêu cầu không hợp lệ.');
  }
  const user=await sessionUser(env,request);
  if(!user&&!path.startsWith('/auth/')) fail(401,'Vui lòng đăng nhập.');
  const rawUpload=method==='POST'&&path==='/files'&&request.headers.get('Content-Type')==='application/octet-stream';
  let input;
  if(rawUpload){
    try {input=JSON.parse(decodeURIComponent(request.headers.get('X-Trozy-Upload')||''));}
    catch {fail(400,'Thông tin tệp không hợp lệ.');}
    if(!input||typeof input!=='object'||Array.isArray(input))fail(400,'Thông tin tệp không hợp lệ.');
  }else input=await requestBody(request);
  if(path.startsWith('/auth/')){
    const response=await authRoute(env,request,path,input,user,json);
    if(method==='POST'&&['/auth/link-tenant','/auth/tenant-link-requests','/auth/verify-email'].includes(path))sendNewMail(env,ctx);
    return response;
  }
  const confirmation = path.match(/^\/contracts\/([^/]+)\/confirmation$/);
  if (method === 'GET' && confirmation) {
    return json(await readContractConfirmation(user, confirmation[1],
      (sql, ...params) => env.DB.prepare(sql).bind(...params).first()));
  }
  if(path==='/tenant/updates'&&method==='GET'){
    const {results}=await env.DB.prepare(tenantUpdatesQuery).bind(...tenantUpdatesParams(user)).all();
    return json(tenantUpdatesResult(user,results));
  }
  if(path==='/meter/updates'&&method==='GET'){
    if(user.role!=='landlord') fail(403,'Chỉ chủ nhà nhận cập nhật bộ ảnh.');
    const row=await env.DB.prepare('SELECT version FROM owner_revisions WHERE owner_id=?').bind(user.id).first();
    return json({revision:hashToken(user.id+':'+(row?.version??0))});
  }
  if(path==='/ai/status'&&method==='GET')return json(workerGemini(env).getStatus());
  // Take the tenant revision before the snapshot so it never runs ahead of visible data.
  const bootstrapTenant=path==='/bootstrap' && method==='GET' && user.role==='tenant'
    ?tenantUpdatesResult(user,(await env.DB.prepare(tenantUpdatesQuery).bind(...tenantUpdatesParams(user)).all()).results)
    :null;
  const meterEnabled=geminiVisionEnabled(env);
  let store=await openOwnerStore(env,user,{includeFiles:method==='GET'?path.endsWith('/automatic'):method!=='HEAD'&&path!=='/files',tenantBootstrap:!!bootstrapTenant,...storeScope(user,method,path)});
  let result,status=200,newPhotos,mails=[]; const extra=[];
  const post=method==='POST';
  if(path==='/bootstrap'&&method==='GET'){
    applyDueTransfers(store,user); generateReminders(store,user);syncUtilityNotifications(store,user);
    result={user:safeUser(user),data:dataFor(store,user,{invoiceSummaries:request.headers.get('X-Trozy-Invoices')==='summary'}),capabilities:{...capabilities,B03:meterEnabled,meterReader:meterEnabled},
      ...bootstrapTenant};
  } else if(path==='/files'&&post) {
    await limit(env,'files:'+user.id,30);
    return json(await uploadFile(env,store,user,input,rawUpload?await readBytes(request,5*1024*1024):undefined),201);
  } else if(/^\/files\/[^/]+$/.test(path)&&method==='GET') {
    return downloadFile(env,store,user,path.slice(7),url.searchParams.get('inline')==='1');
  } else if(path.startsWith('/meter/')) {
    const workflow=meterWorkflow(store,{validateReaderProposalForReview:reviewProposal,onCreated(row){
      if(!meterEnabled||!ctx?.waitUntil)return;
      const started=Date.now();
      store.put('meterSubmissions',{...row,photos:row.photos.map(photo=>({...photo,visionStarted:started}))});
      newPhotos={row,started};
    }});
    const parts=path.split('/'), key=parts[3],action=parts[4];
    if(path==='/meter/submissions'&&method==='GET') result={records:dataFor(store,user,{only:['meterSubmissions']}).meterSubmissions};
    else if(post&&['/meter/submissions','/meter/owner-evidence'].includes(path)){
      await limit(env,'meter:'+user.id,8);
      const sent=path.endsWith('owner-evidence')?workflow.submitOwnerEvidence(user,input):workflow.submitPhotos(user,input);
      result=sent;status=path.endsWith('owner-evidence')?201:202;
    }else if(parts[2]==='submissions'&&key&&action==='review'&&post) result=workflow.review(user,key,input);
    else if(path==='/meter/reader/status'&&method==='GET'){
      if(user.role!=='landlord') fail(403,'Chỉ chủ trọ đọc công tơ.');
      const utility=url.searchParams.get('utility');
      if(utility&&!['electric','water'].includes(utility))fail(400,'Loại công tơ không hợp lệ.');
      result=visionStatus(meterEnabled);
    }else if(parts[2]==='submissions'&&key&&action==='automatic'&&method==='GET'&&parts.length===5){
      result=automaticView(store,user,key,url.searchParams.get('fileId'));
    }else if(parts[2]==='submissions'&&key&&action==='automatic'&&parts[5]==='retry'&&parts.length===6&&post){
      if(user.role!=='landlord')fail(403,'Chỉ chủ trọ được yêu cầu đọc lại.');
      if(!input||typeof input.fileId!=='string'||Object.keys(input).some(k=>!['fileId','version'].includes(k)))fail(400,'Chọn ảnh và phiên bản hợp lệ.');
      await limit(env,'meter-retry:'+user.id,12);
      await readPhoto(env,user,key,input.fileId,input.version);
      return json(automaticView(await openOwnerStore(env,user),user,key,input.fileId),202);
    }else fail(404,'Không tìm thấy chức năng công tơ.');
  } else if(path.startsWith('/occupancy/')&&post){
    result=occupancyAction(store,user,path.slice(11),input);
  } else if(path==='/import/preview'&&post) result=previewImport(store,user,input);
  else if(path==='/import'&&post){
    if(input.propertyId&&(!Array.isArray(input.rows)||input.rows.some(r=>r.propertyId!==input.propertyId))) fail(400,'Phạm vi nhập không khớp.');
    result=importRecords(store,user,input.collection,input.rows);
  } else if(path==='/export'&&method==='GET'){
    if(user.role==='landlord') fail(400,'Chọn cơ sở và xem trước dữ liệu xuất.');
    result={format:'trozy-backup-v1',exportedAt:now(),user:safeUser(user),data:dataFor(store,user)};
  } else if(path==='/export/jobs'&&method==='GET'){
    result=exportJobs(store,user,url.searchParams.get('propertyId'));
  } else if(path.startsWith('/export/files/')&&method==='GET'){
    const job=ownedExport(store,user,path.slice('/export/files/'.length));
    const payload=await env.FILES.get('export/'+job.id,'stream');
    if(!payload)fail(503,'Tệp đang đồng bộ. Vui lòng thử tải lại.');
    await access(env,user,store.get('properties',job.propertyId),'data',job.id,'download','success').run();
    return new Response(payload,{headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','Content-Disposition':'attachment; filename="trozy-'+job.id+'.json"'}});
  } else if(['/export/preview','/export/download'].includes(path)&&post){
    result=requestExport(store,user,input,path.endsWith('/download'),env.TROZY_DATA_KEY);
    if(result.jobId)status=202;
    else if(path.endsWith('/download'))audit(store,user,input.operation,'data',{id:input.propertyId,propertyId:input.propertyId},input.collections.join(', '));
    extra.push(access(env,user,store.get('properties',input.propertyId),'data',input.propertyId,path.endsWith('/download')?'download':'view','success'));
  } else if(/^\/access-log(?:\/[^/]+)?$/.test(path)&&method==='GET'){
    const key=path.split('/')[2],{sql,args}=accessLogQuery(store,user,url.searchParams,key);
    const rows=(await env.DB.prepare(sql).bind(...args).all()).results;
    if(key&&!rows.length) fail(404,'Không tìm thấy sự kiện.');result=key?rows[0]:{records:rows};
  } else if(/^\/(contracts|invoices|payments)\/[^/]+\/pdf$/.test(path)&&method==='GET'){
    const [,collection,key]=path.split('/');
    const document=collection==='contracts'?contractDocument(store,user,key,url.searchParams.get('version')):(collection==='payments'?receiptDocument:invoiceDocument)(store,user,key);
    if(url.searchParams.get('definition')==='1'){
      await access(env,user,store.get(collection,key),collection,key,'download','success').run();
      return json({definition:document.definition,filename:collection+'-'+key+'-v'+document.version+'.pdf'});
    }
    const {renderDocument}=await import('./pdf.mjs');
    const bytes=await renderDocument(document.definition);
    await access(env,user,store.get(collection,key),collection,key,'download','success').run();
    return new Response(bytes,{headers:{'Content-Type':'application/pdf','Cache-Control':'private, no-store',
      'Content-Disposition':(url.searchParams.has('preview')?'inline':'attachment')+'; filename="'+collection+'-'+encodeURIComponent(key)+'-v'+document.version+'.pdf"'}});
  } else if(post&&['/paper-contract/extract','/paper-contract/confirm'].includes(path)){
    contractTarget(store,user,input);
    if(path.endsWith('/confirm'))return json({ok:true});
    const excerpt=contractExcerpt(input);
    await limit(env,'paper-ocr:'+user.id,12);
    const lines=await readPaperContract(excerpt,input.collection,workerGemini(env));
    const fresh=await openOwnerStore(env,user);
    const room=contractTarget(fresh,user,input);
    const fields=proposedFields(fresh,room,input.collection,lines);
    if(!Object.keys(fields).length)fail(422,'Chưa đọc được trường có nhãn rõ trên hợp đồng. Chọn ảnh rõ hơn hoặc nhập tay.');
    return json({fields});
  } else if(path==='/ai/history'&&method==='GET'){
    const history=store.list('aiHistory').filter(row=>row.userId===user.id&&(!url.searchParams.get('feature')||row.feature===url.searchParams.get('feature'))).reverse().slice(0,40);
    result={entries:history.reverse().map(({id,feature,input,result,createdAt})=>({id,feature,input,result,createdAt}))};
  } else if(path==='/ai/history/clear'&&post){
    for(const row of store.list('aiHistory').filter(row=>row.userId===user.id)) store.remove('aiHistory',row.id);
    result={ok:true};
  } else if(/^\/ai\/alerts\/[^/]+\/review$/.test(path)&&post){
    const key=path.split('/')[3];
    if(input.status==='dismissed'&&user.role!=='landlord')fail(403,'Chỉ chủ trọ được bác bỏ cảnh báo.');
    if(!['open','reviewed','dismissed'].includes(input.status))fail(400,'Trạng thái không hợp lệ.');
    const analysis=analyzeUtilities(scopeInput(store,user,'B02',input));
    const alert=analysis.alerts.find(a=>a.id===key);
    if(!alert)fail(404,'Cảnh báo không còn trong phạm vi truy cập.');
    const note=String(input.note||'').slice(0,1000);
    store.put('alertReviews',{id:hashToken(user.id+':'+key),ownerId:ownerId(user),fingerprint:alertFingerprint(alert),status:input.status,note});
    result={ok:true,id:key,status:input.status,reviewed:input.status==='reviewed',note};
  } else if(/^\/extensions\/B0[124]$/.test(path)&&post){
    const feature=path.slice(-3),options={user:safeUser(user),...scopeInput(store,user,feature,input)};
    const provider=feature==='B02'?null:workerGemini(env);
    if(provider)await limit(env,'ai:'+user.id,20);
    const raw=feature==='B01'?await answerQuestion(options,provider):feature==='B02'?analyzeUtilities(options):await classifyMaintenance(options,provider);
    if(provider)store=await openOwnerStore(env,user);
    const answer=validateResult(feature,raw,provider?scopeInput(store,user,feature,input).data:options.data);
    if(feature==='B02')for(const alert of answer.alerts){
      const review=store.get('alertReviews',hashToken(user.id+':'+alert.id));
      const matches=review?.fingerprint===alertFingerprint(alert);
      alert.reviewed=!!matches&&['reviewed','dismissed'].includes(review.status);alert.dismissed=!!matches&&review.status==='dismissed';alert.reviewNote=matches?review.note:'';
    }
    if(feature!=='B02'){
      const past=store.list('aiHistory').filter(row=>row.userId===user.id);
      for(const old of past.slice(0,Math.max(0,past.length-199)))store.remove('aiHistory',old.id);
      store.put('aiHistory',{id:id('ai'),ownerId:ownerId(user)||user.id,userId:user.id,feature,input:{...input,history:undefined},result:answer});
    }
    result={result:answer};
  } else if(path.startsWith('/actions/')&&post){
    result=performAction(store,user,path.slice(9),input);
    if(path==='/actions/notification-send'){
      const emailQueued=mailConfigured(env)?result.emailRecipients.filter(person=>person.enabled&&person.email).length:0;
      result={notification:result.notification,emailQueued,emailDelivery:mailConfigured(env)?'queued':'awaiting_smtp_configuration'};
    }
  } else if(post&&(path==='/issues'||path==='/issues/retry-classification')){
    const retry=path.endsWith('retry-classification');
    if(retry&&user.role!=='landlord') fail(403,'Chỉ chủ trọ có quyền phân loại lại.');
    const issue=retry?getRecord(store,user,'issues',input.id):createRecord(store,user,'issues',input);
    if(issue.classificationAttempt&&!retry) result=issue;
    else {
      // Save the ticket and its notification before waiting for the external model.
      const previous=store.get('issues',issue.id);
      mails=queueNewNotices(env,store);
      await store.commit(mails);
      let provider=workerGemini(env);
      try{await limit(env,'ai:'+user.id,20);}catch(error){if(error.status!==429)throw error;provider=null;}
      let proposal;
      try{
        proposal=await classifyMaintenance({user,data:dataFor(store,user),input:{title:issue.title,description:issue.description,roomId:issue.roomId,assetId:issue.assetId}},provider);
      }catch(error){if(!error.status)throw error;}
      store=await openOwnerStore(env,user);
      const latest=getRecord(store,user,'issues',issue.id);
      const unchanged=['description','title','assetId','roomId','updatedAt'].every(key=>latest[key]===previous[key]);
      const attempt={at:now(),status:proposal?'available':'failed',proposal};
      result=unchanged?store.put('issues',{...latest,classificationAttempt:attempt.status,classificationProposal:proposal||latest.classificationProposal,
        classificationHistory:[...(latest.classificationHistory||[]),attempt]}):latest;
      const notice=unchanged&&store.get('notifications','issue_notice_'+issue.id);
      if(notice)store.put('notifications',{...notice,body:issue.title+' · '+(proposal?'Gợi ý: '+proposal.category:'Cần phân loại thủ công')});
    }
    status=retry?200:201;
  } else {
    const match=/^\/([A-Za-z]+)(?:\/([^/]+))?$/.exec(path);
    if(!match||!COLLECTIONS.includes(match[1])) fail(404,'Chức năng chưa khả dụng trên bản cloud.');
    const [,collection,key]=match;
    if(method==='GET'){
      let rows=dataFor(store,user,{only:[collection]})[collection];
      if(collection==='audits')rows=matchingAudits(rows,url.searchParams);
      result=key?rows.find(r=>r.id===key):{records:rows};
      if(!result) fail(404,'Không tìm thấy dữ liệu.');
      if(key) extra.push(access(env,user,store.get(collection,key),collection,key,'view','success'));
    }else if(post&&!key||method==='PATCH'&&key){
      const saved=post?createRecord(store,user,collection,input):updateRecord(store,user,collection,key,input);
      result=collection==='tenants'?publicTenant(saved,user.role):saved;
      status=post?201:200;
    }else if(method==='DELETE'&&key) result=deleteRecord(store,user,collection,key,input);
    else fail(405,'Phương thức không hợp lệ.');
  }
  if(post&&(path.startsWith('/meter/submissions/')||path.startsWith('/readings')||['/actions/reading-finalize','/actions/invoice-adjust'].includes(path))){
    extra.push(...queueAutomaticReminders(env,store,ownerId(user)));
  }
  if(post&&path.startsWith('/actions/')&&user.role==='landlord')extra.push(...releaseAccounts(env,store,user));
  const added=queueNewNotices(env,store);
  mails=[...mails,...added];
  try{await store.commit([...extra,...added]);}
  catch(error){
    const create=post&&((path==='/tickets'&&input.submissionId)||(['/transactions','/bookings','/charges'].includes(path)&&input.requestId));
    const replayable=create||['/actions/payment-report-transfer','/actions/payment-confirm-transfer'].includes(path)
      ||post&&input.requestId&&['/actions/deposit-record','/actions/payment-record','/actions/payment-refund','/actions/credit-refund',
        '/actions/payment-apply-credit','/actions/credit-apply','/actions/ticket-reply','/actions/invoice-issue','/actions/invoice-recover','/actions/invoice-adjust','/actions/deposit-settlement-refund'].includes(path);
    if(error.status!==409||!replayable)throw error;
    const fresh=await openOwnerStore(env,user);
    result=create?createRecord(fresh,user,path.slice(1),input):performAction(fresh,user,path.slice(9),input);
    mails=queueNewNotices(env,fresh);
    await fresh.commit(mails);
  }
  if(mails.length)sendNewMail(env,ctx);
  // A bootstrap can commit due transfers or reminders. Use the committed snapshot's token.
  if(path==='/bootstrap'&&method==='GET'&&user.role==='landlord')result.revision=hashToken(user.id+':'+store.version);
  if(newPhotos)ctx.waitUntil(readNewPhotos(env,user,newPhotos.row,newPhotos.started));
  if(status===202&&result?.jobId&&result.status==='queued'&&ctx?.waitUntil)ctx.waitUntil(processExports(env,user));
  return json(result,status);
}

export default {
  async fetch(request,env,ctx) {
    const url=new URL(request.url);
    if(!url.pathname.startsWith('/api/')&&url.pathname!=='/api') return env.ASSETS.fetch(request);
    try { return await api(request,env,url,decodeURIComponent(url.pathname.slice(4)),ctx); }
    catch(error) {
      if(error instanceof URIError) return json({error:'Đường dẫn không hợp lệ.'},400);
      if(error.status) return json({error:error.message,...(error.duplicateToken?{duplicateToken:error.duplicateToken}:{})},error.status);
      if(/UNIQUE constraint/.test(error.message)) return json({error:'Dữ liệu bị trùng.'},409);
      console.error('Trozy cloud request failed',request.method,url.pathname.split('/').slice(0,3).join('/'),error.name);
      return json({error:'Không thể xử lý yêu cầu.'},500);
    }
  },
  async scheduled(event,env) {
    // Mail stays hourly: three attempts should outlast a short provider outage.
    // Run every job, then report failures so Cloudflare still marks the run.
    const failed=[];
    const jobs=event.cron===LANDLORD_CRON?{landlords:runLandlordSchedule}
      :{signups:processLandlordSignups,uploads:cleanInterruptedUploads,mail:deliverQueuedNotifications,landlords:runLandlordSchedule};
    for(const [name,run] of Object.entries(jobs)){
      try{await run(env);}
      catch(error){failed.push(name);console.error('Trozy scheduled job failed',name,error.name);}
    }
    if(failed.length)throw new Error('Scheduled work incomplete: '+failed.join(', '));
  },
};
