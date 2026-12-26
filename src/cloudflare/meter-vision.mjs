import {createHash} from 'node:crypto';
import {providerImage} from './provider-image.mjs';
import {fail} from '../backend/domain.mjs';
import {meterSubmissionUsage} from '../backend/meter-workflow.mjs';
import {assertReadable,confirmVision,visionOutcome,validProposal} from '../backend/meter-vision.mjs';
import {geminiVisionEnabled} from '../ai/gemini.mjs';
import {workerGemini} from '../ai/llm.mjs';
import {openOwnerStore} from './store.mjs';

// Private photo fields stay out of both receipt projections. The owner revision
// serializes updates with review, so a late API response cannot reopen a period.
function scope(store,ownerId,key,fileId,version){
  const row=store.get('meterSubmissions',key);
  if(!row||row.ownerId!==ownerId)fail(404,'Không tìm thấy bộ ảnh.');
  const photo=row.photos.find(item=>item.fileId===fileId);
  if(!photo)fail(403,'Ảnh không thuộc bộ gửi.');
  assertReadable(store,row,version);
  const file=store.fileInfo(fileId);
  if(!file||file.owner_id!==ownerId||file.room_id!==row.roomId||file.property_id!==row.propertyId||
    (file.tenant_id&&file.tenant_id!==row.tenantId)||!file.content_hash)fail(409,'Ảnh không còn khả dụng.');
  return {row,photo,file};
}

export function reviewProposal(store,user,row,body,fileId){
  if(body.proposalId===undefined)return null;
  const {photo,file}=scope(store,user.id,row.id,fileId,body.version);
  if(photo.vision?.hash!==file.content_hash)fail(409,'Ảnh đã thay đổi. Hãy đọc lại.');
  return confirmVision(photo.vision.proposal,row,body,fileId);
}

export function automaticView(store,user,key,fileId){
  if(user.role!=='landlord')fail(403,'Chỉ chủ trọ xem đề xuất.');
  const row=store.get('meterSubmissions',key);
  if(row?.ownerId!==user.id)fail(404,'Không tìm thấy bộ ảnh.');
  fileId ||= row.selectedFileId||row.photos[0].fileId;
  const {photo,file}=scope(store,user.id,key,fileId,row.version);
  const result=photo.vision;
  const proposal=result?.hash===file.content_hash&&validProposal(result.proposal,row,fileId)?result.proposal:null;
  const running=!result&&photo.visionStarted&&Date.now()-photo.visionStarted<60000;
  const status=proposal?'ready':running?'processing':result?.proposal?'expired':result?.status||'unavailable';
  return {status,proposal,fileId,submissionVersion:row.version,usage:meterSubmissionUsage(store,row,proposal)};
}

export async function readPhoto(env,user,key,fileId,version,started){
  const initial=await openOwnerStore(env,user);
  const ownerId=user.role==='landlord'?user.id:user.landlord_id;
  const {row,file,photo}=scope(initial,ownerId,key,fileId,version);
  if(started&&(photo.visionStarted!==started||photo.vision))return;
  if(!geminiVisionEnabled(env))fail(503,'Gemini Vision chưa sẵn sàng. Bạn có thể nhập tay.');
  const bytes=Buffer.from(await env.FILES.get(fileId,'arrayBuffer')||[]);
  if(!bytes.length||createHash('sha256').update(bytes).digest('hex')!==file.content_hash)
    fail(409,'Ảnh gốc đã thay đổi hoặc chưa sẵn sàng.');
  if(!started){
    // Commit the new attempt first. Concurrent reviews must not consume a superseded proposal.
    if(photo.visionStarted&&Date.now()-photo.visionStarted<60000)fail(409,'Ảnh đang được đọc.');
    started=Date.now();
    const photos=row.photos.map(item=>item.fileId===fileId?{...item,visionStarted:started,vision:null}:item);
    initial.put('meterSubmissions',{...row,photos});
    await initial.commit();
  }
  let outcome;
  try{
    const input=providerImage(bytes);
    if(!input)outcome={status:'retake',proposal:null};
    else{
      const raw=await workerGemini(env).geminiVisionMeter({...input,utility:row.utility});
      outcome=visionOutcome(raw,row,fileId);
    }
  }catch{outcome={status:'unavailable',proposal:null};}

  const fresh=await openOwnerStore(env,user);
  const current=scope(fresh,ownerId,key,fileId,version);
  if(file.content_hash!==current.file.content_hash||current.photo.visionStarted!==started)
    fail(409,'Ảnh hoặc đề xuất đã thay đổi.');
  const photos=current.row.photos.map(item=>item.fileId!==fileId?item:{
    ...item,visionStarted:null,vision:{hash:file.content_hash,status:outcome.status,proposal:outcome.proposal}
  });
  fresh.put('meterSubmissions',{...current.row,photos});
  await fresh.commit();
}

export async function readNewPhotos(env,user,row,started){
  for(const {fileId} of row.photos){
    try{await readPhoto(env,user,row.id,fileId,row.version,started);}
    catch{/* The original receipt stays usable even if background processing is interrupted. */}
  }
}
