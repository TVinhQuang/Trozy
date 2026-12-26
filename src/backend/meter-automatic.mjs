/** Durable private photo jobs. Only a landlord's review can commit a meter reading. */
import {createHash} from 'node:crypto';
import {id,now} from './db.mjs';
import {fail} from './domain.mjs';
import {assertMeterSubmissionBaseline,meterSubmissionUsage} from './meter-submissions.mjs';
import {ENGINE,validProposal,assertReadable} from './meter-vision.mjs';

const must=(condition,message,status=400)=>{if(!condition)fail(status,message);};
const object=value=>value&&typeof value==='object'&&!Array.isArray(value);
const only=(input,keys)=>must(object(input)&&Object.keys(input).every(key=>keys.includes(key)),'Dữ liệu đọc tự động chứa trường không hợp lệ.');
const stringId=value=>typeof value==='string'&&value.length>0&&value.length<=80;
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const owner=user=>must(user?.role==='landlord','Chỉ chủ nhà được xem đề xuất.',403);
const REASONS={
 queued:'Ảnh đang chờ đọc tự động.',
 processing:'Gemini Vision đang đọc ảnh.',
 retake:'Hãy xem ảnh gốc hoặc yêu cầu người thuê chụp lại mặt số.',
 unavailable:'Gemini Vision chưa sẵn sàng. Hãy thử lại hoặc nhập chỉ số thủ công.',
 stale:'Ảnh hoặc bộ gửi đã thay đổi. Hãy tải lại và thử lại.',
 expired:'Đề xuất đã hết hạn. Hãy đọc tự động lại trước khi xác minh.'
};

export function initializeMeterAutomatic(store){
 store.db.exec(`CREATE TABLE IF NOT EXISTS meter_reader_jobs(
 id TEXT PRIMARY KEY,owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 submission_id TEXT NOT NULL,file_id TEXT NOT NULL REFERENCES files(id) ON DELETE CASCADE,
 submission_version INTEGER NOT NULL,file_hash TEXT NOT NULL,
 status TEXT NOT NULL CHECK(status IN ('queued','processing','ready','needs_review','retake','unavailable')),
 attempts INTEGER NOT NULL DEFAULT 0,next_attempt_at INTEGER NOT NULL DEFAULT 0,
 lease_token TEXT,lease_until INTEGER,proposal_id TEXT,reason TEXT NOT NULL,
 created_at TEXT NOT NULL,updated_at TEXT NOT NULL,
 UNIQUE(submission_id,file_id));
 CREATE INDEX IF NOT EXISTS meter_reader_jobs_due ON meter_reader_jobs(status,next_attempt_at,lease_until);
 CREATE INDEX IF NOT EXISTS meter_reader_jobs_owner ON meter_reader_jobs(owner_id,submission_id);`);
 const columns=store.db.prepare('PRAGMA table_info(meter_reader_jobs)').all();
 if(!columns.some(column=>column.name==='engine'))store.db.exec("ALTER TABLE meter_reader_jobs ADD COLUMN engine TEXT NOT NULL DEFAULT ''");
}

export function createMeterAutomaticService(store,reader,options={}){
 initializeMeterAutomatic(store);
 const leaseMs=options.leaseMs??180_000,retryMs=options.retryMs??5_000,maxAttempts=options.maxAttempts??3;
 let closed=false,timer=null,active=null,running=null;
 function queueRow(row,fileId,{replace=false}={}){
  const file=store.db.prepare('SELECT * FROM files WHERE id=? AND owner_id=? AND (expires_at IS NULL OR expires_at>unixepoch())').get(fileId,row.ownerId);
  must(file&&(row.photos||[]).some(photo=>photo.fileId===fileId),'Ảnh không thuộc bộ gửi.',403);
  const existing=store.db.prepare('SELECT * FROM meter_reader_jobs WHERE submission_id=? AND file_id=?').get(row.id,fileId);
  const fileHash=hash(file.bytes);
  if(!replace&&existing?.engine===ENGINE&&existing.submission_version===row.version&&existing.file_hash===fileHash)return;
  // A second request replaces the previous suggestion even when the next call fails.
  if(existing?.proposal_id)store.db.prepare('UPDATE meter_reader_proposals SET expires_at=0 WHERE id=? AND used_at IS NULL').run(existing.proposal_id);
  const state=reader.enabled()?'queued':'unavailable',time=now();
  store.db.prepare(`INSERT INTO meter_reader_jobs(id,owner_id,submission_id,file_id,submission_version,file_hash,status,reason,created_at,updated_at,engine)
   VALUES(?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(submission_id,file_id) DO UPDATE SET
   id=excluded.id,owner_id=excluded.owner_id,submission_version=excluded.submission_version,file_hash=excluded.file_hash,
   status=excluded.status,engine=excluded.engine,attempts=0,next_attempt_at=0,lease_token=NULL,lease_until=NULL,proposal_id=NULL,reason=excluded.reason,created_at=excluded.created_at,updated_at=excluded.updated_at`)
   .run(id('meter_job'),row.ownerId,row.id,fileId,row.version,fileHash,state,REASONS[state],time,time,ENGINE);
 }
 /** Runs inside the submission transaction; deferred wake cannot run before its commit. */
 function enqueueCreated(row){
  must(!closed,'Bộ đọc tự động đang dừng.',503);
  must(row?.status==='pending','Bộ ảnh không còn chờ xác minh.',409);
  for(const photo of row.photos||[])queueRow(row,photo.fileId);wake();
 }
 /** Explicit internal enqueue; startup resumes job records and never scans old photos. */
 function enqueue(key){
  store.transaction(()=>enqueueCreated(store.get('meterSubmissions',key)));
 }
 function scoped(user,key,fileId,version){
  owner(user);must(stringId(key),'Mã bộ ảnh không hợp lệ.');
  const row=store.get('meterSubmissions',key);must(row?.ownerId===user.id,'Không tìm thấy bộ ảnh thuộc quyền quản lý.',404);
  fileId=fileId||row.selectedFileId||row.photos?.[0]?.fileId;
  const {fileHash}=reader.scope(user,key,fileId,version??row.version,{image:version===undefined});
  return {row,fileId,fileHash};
 }
 function get(user,key,fileId){
  const scopedRow=scoped(user,key,fileId),{row}=scopedRow;fileId=scopedRow.fileId;
  const job=store.db.prepare('SELECT * FROM meter_reader_jobs WHERE owner_id=? AND submission_id=? AND file_id=?').get(user.id,key,fileId);
  let state=job?.status||'unavailable',reason=job?.reason||'Ảnh chưa có đề xuất. Hãy bấm đọc ảnh.',proposal=null;
  if(job){
   if(job.engine!==ENGINE||row.status!=='pending'||job.submission_version!==row.version||scopedRow.fileHash!==job.file_hash){state='needs_review';reason=REASONS.stale;}
   else if(job.proposal_id){
    const record=store.db.prepare('SELECT * FROM meter_reader_proposals WHERE id=? AND owner_id=? AND submission_id=?').get(job.proposal_id,user.id,key);
    if(record&&!record.used_at&&record.expires_at>Date.now()&&record.submission_version===row.version&&record.file_id===fileId&&record.file_hash===job.file_hash){
     const candidate=JSON.parse(record.result);
     if(candidate.id===record.id&&validProposal(candidate,row,fileId))proposal=candidate;
     else{state='needs_review';reason='Bộ đọc hoặc phiên bản mô hình công tơ đã thay đổi. Hãy đọc lại ảnh.';}
    }
    else{state='needs_review';reason=REASONS.expired;}
   }
  }
  if(row.status==='pending')try{assertReadable(store,row,row.version);}catch(error){if(![403,404,409].includes(error.status))throw error;state='needs_review';reason=REASONS.stale;proposal=null;}
  return {status:state,proposal,reason,fileId,submissionVersion:row.version,usage:meterSubmissionUsage(store,row,proposal)};
 }
 function retry(user,key,input){
  owner(user);only(input,['fileId','version']);must(stringId(input.fileId)&&Number.isSafeInteger(input.version),'Chọn ảnh và phiên bản bộ gửi hợp lệ.');
  const {row,fileId}=scoped(user,key,input.fileId,input.version);
  const job=store.db.prepare('SELECT * FROM meter_reader_jobs WHERE submission_id=? AND file_id=?').get(key,fileId);
  if(job&&job.engine===ENGINE&&['queued','processing'].includes(job.status)&&job.submission_version===row.version)return get(user,key,fileId);
  store.transaction(()=>queueRow(row,fileId,{replace:true}));wake();return get(user,key,fileId);
 }
 function revision(user){owner(user);return store.db.prepare('SELECT id,status,proposal_id,updated_at FROM meter_reader_jobs WHERE owner_id=? ORDER BY submission_id,file_id').all(user.id);}
 function guard(job,token){
  const current=store.db.prepare('SELECT id FROM meter_reader_jobs WHERE id=? AND status=? AND lease_token=? AND lease_until>?').get(job.id,'processing',token,Date.now());
  must(current&&!closed,'Tác vụ tự động đã bị thay thế hoặc dừng.',409);
  const row=store.get('meterSubmissions',job.submission_id);must(row?.status==='pending'&&row.version===job.submission_version,'Bộ ảnh đã thay đổi.',409);assertMeterSubmissionBaseline(store,row);
 }
 function finish(job,token,outcome,row){
  guard(job,token);
  store.db.prepare('UPDATE meter_reader_jobs SET status=?,reason=?,proposal_id=?,lease_token=NULL,lease_until=NULL,updated_at=? WHERE id=? AND lease_token=?').run(outcome.status,outcome.reason,outcome.proposal?.id||null,now(),job.id,token);
  if(outcome.status==='ready')store.put('notifications',{id:id('not'),ownerId:row.ownerId,propertyId:row.propertyId,roomId:row.roomId,recipientUserId:row.ownerId,meterSubmissionId:row.id,title:`Đã có chỉ số ${row.utility==='electric'?'điện':'nước'} đề xuất kỳ ${row.period}`,body:'Bộ đọc tự động đã hoàn tất. Hãy mở ảnh gốc và xác nhận chỉ số trước khi lưu.',kind:'general',readBy:[]});
 }
 async function processJob(job,token,controller){
  try{
   const user=store.db.prepare('SELECT * FROM users WHERE id=?').get(job.owner_id),scopedRow=reader.scope(user,job.submission_id,job.file_id,job.submission_version);
   must(job.engine===ENGINE&&scopedRow.fileHash===job.file_hash,'Ảnh hoặc bộ đọc đã thay đổi.',409);
   if(!reader.enabled())throw Object.assign(new Error(REASONS.unavailable),{status:503});
   await reader.automatic(user,job.submission_id,{fileId:job.file_id,version:job.submission_version},{signal:controller.signal,guard:()=>guard(job,token),onPersist:(outcome,row)=>finish(job,token,outcome,row)});
  }catch(error){
   const current=store.db.prepare('SELECT * FROM meter_reader_jobs WHERE id=? AND lease_token=?').get(job.id,token);if(!current)return;
   const shutdown=closed&&controller.signal.aborted,transient=reader.enabled()&&![400,403,404,409,413,415,422].includes(error.status);
   const attempts=shutdown?Math.max(0,current.attempts-1):current.attempts,again=shutdown||(transient&&attempts<maxAttempts);
   const state=again?'queued':([400,413,422].includes(error.status)?'retake':[403,404,409].includes(error.status)?'needs_review':'unavailable');
   store.db.prepare('UPDATE meter_reader_jobs SET status=?,attempts=?,next_attempt_at=?,reason=?,lease_token=NULL,lease_until=NULL,updated_at=? WHERE id=? AND lease_token=?').run(state,attempts,Date.now()+(shutdown?0:retryMs*Math.max(1,attempts)),REASONS[state]||REASONS.stale,now(),job.id,token);
  }
 }
 function wake(){
  if(closed||running)return;
  if(timer){clearTimeout(timer);timer=null;}
  timer=setTimeout(()=>{timer=null;void drain();},0);timer.unref?.();
 }
 async function drain(){
  if(closed||running)return;
  const time=Date.now();
  const candidate=store.db.prepare("SELECT * FROM meter_reader_jobs WHERE engine=? AND ((status='queued' AND next_attempt_at<=?) OR (status='processing' AND lease_until<=?)) ORDER BY created_at,file_id LIMIT 1").get(ENGINE,time,time);
  if(!candidate){
   const next=store.db.prepare("SELECT MIN(CASE WHEN status='queued' THEN next_attempt_at ELSE lease_until END) AS due FROM meter_reader_jobs WHERE engine=? AND status IN ('queued','processing')").get(ENGINE);
   if(next?.due!==null&&next?.due!==undefined){timer=setTimeout(()=>{timer=null;void drain();},Math.max(10,Math.min(60_000,next.due-Date.now())));timer.unref?.();}return;
  }
  if(candidate.attempts>=maxAttempts){
   store.db.prepare("UPDATE meter_reader_jobs SET status='unavailable',lease_token=NULL,lease_until=NULL,reason=?,updated_at=? WHERE id=? AND ((status='queued' AND next_attempt_at<=?) OR (status='processing' AND lease_until<=?))").run(REASONS.unavailable,now(),candidate.id,time,time);wake();return;
  }
  const token=id('meter_lease'),claim=store.db.prepare("UPDATE meter_reader_jobs SET status='processing',attempts=attempts+1,lease_token=?,lease_until=?,reason=?,updated_at=? WHERE id=? AND ((status='queued' AND next_attempt_at<=?) OR (status='processing' AND lease_until<=?))").run(token,time+leaseMs,REASONS.processing,now(),candidate.id,time,time);
  if(!claim.changes){wake();return;}
  const controller=new AbortController();active={controller};
  running=processJob(candidate,token,controller);
  try{await running;}finally{running=null;active=null;if(!closed)wake();}
 }
 async function close(){closed=true;if(timer)clearTimeout(timer);timer=null;active?.controller.abort();if(running)await running;}
 // Old jobs were created for local processing. Never upload those photos on startup.
 if(store.db.prepare("SELECT 1 FROM meter_reader_jobs WHERE engine=? AND status IN ('queued','processing') LIMIT 1").get(ENGINE))wake();
 return {enqueue,enqueueCreated,get,retry,revision,close};
}
