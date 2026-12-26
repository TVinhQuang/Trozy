import {createHash} from 'node:crypto';
import sharp from 'sharp';
import {analyzeMeterPixels} from '../shared/meter-image-quality.mjs';
import {now} from './db.mjs';
import {audit,fail} from './domain.mjs';
import {rasterMimeFromBytes} from '../shared/raster-image.mjs';
import {geminiVisionEnabled,geminiVisionMeter} from '../ai/gemini.mjs';
import {assertReadable,confirmVision,visionOutcome,visionStatus} from './meter-vision.mjs';
const must=(condition,message,status=400)=>{if(!condition)fail(status,message);};
const stringId=value=>typeof value==='string'&&value.length>0&&value.length<=80;
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const MAX_IMAGE_BYTES=5*1024*1024,MAX_PIXELS=12_000_000;

export function initializeMeterReader(store){
 store.db.exec(`CREATE TABLE IF NOT EXISTS meter_reader_proposals(
 id TEXT PRIMARY KEY,owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 submission_id TEXT NOT NULL,file_id TEXT NOT NULL REFERENCES files(id) ON DELETE CASCADE,
 submission_version INTEGER NOT NULL,file_hash TEXT NOT NULL,result TEXT NOT NULL CHECK(json_valid(result)),
 created_at TEXT NOT NULL,expires_at INTEGER NOT NULL,used_at TEXT);
 CREATE INDEX IF NOT EXISTS meter_reader_proposal_owner ON meter_reader_proposals(owner_id,submission_id,created_at DESC);`);
}

function owner(user){must(user?.role==='landlord','Chỉ chủ nhà được đọc và xác minh ảnh công tơ.',403);}
export function validateReaderProposalForReview(store,user,row,input,selectedFileId){
 if(input.proposalId===undefined)return null;
 must(stringId(input.proposalId),'Mã đề xuất công tơ không hợp lệ.');
 const record=store.db.prepare('SELECT * FROM meter_reader_proposals WHERE id=? AND owner_id=? AND submission_id=?').get(input.proposalId,user.id,row.id);
 must(record&&!record.used_at&&record.expires_at>Date.now()&&record.submission_version===row.version&&record.file_id===selectedFileId,'Đề xuất đã hết hạn hoặc không còn khớp ảnh/phiên bản đang xem. Hãy đọc lại ảnh.',409);
 const file=store.db.prepare('SELECT bytes FROM files WHERE id=? AND owner_id=? AND (expires_at IS NULL OR expires_at>unixepoch())').get(selectedFileId,user.id);
 must(file&&hash(file.bytes)===record.file_hash,'Ảnh nguồn của đề xuất đã thay đổi. Hãy đọc lại ảnh.',409);
 const proposal=confirmVision(JSON.parse(record.result),row,input,selectedFileId);
 store.db.prepare('UPDATE meter_reader_proposals SET used_at=? WHERE id=?').run(now(),record.id);
 return proposal;
}

export function createMeterReaderService(store,options={}){
 initializeMeterReader(store);
 const run=options.visionRun||geminiVisionMeter,enabled=options.visionEnabled||geminiVisionEnabled;
 function scope(user,key,fileId,version,{image=false}={}){
  owner(user);must(stringId(key)&&stringId(fileId),'Ảnh hoặc bộ gửi không hợp lệ.');
  const row=store.get('meterSubmissions',key);
  must(row&&row.ownerId===user.id,'Không tìm thấy bộ ảnh thuộc quyền quản lý.',404);
  if(!image)assertReadable(store,row,version);
  must((row.photos||[]).some(photo=>photo.fileId===fileId),'Ảnh không thuộc bộ gửi đang xem.',403);
  const file=store.db.prepare('SELECT * FROM files WHERE id=? AND owner_id=? AND (expires_at IS NULL OR expires_at>unixepoch())').get(fileId,user.id);
  must(file&&file.property_id===row.propertyId&&(!file.room_id||file.room_id===row.roomId)&&(!file.tenant_id||file.tenant_id===row.tenantId),'Ảnh không thuộc quyền hoặc phòng đang xem.',403);
  return {row,file,fileHash:hash(file.bytes)};
 }
 async function normalize(file){
  const bytes=Buffer.from(file.bytes);
  must(bytes.length>0&&bytes.length<=MAX_IMAGE_BYTES,'Ảnh để đọc công tơ tối đa 5 MB.',413);
  must(rasterMimeFromBytes(bytes),'Chỉ đọc ảnh công tơ PNG, JPEG hoặc WebP.');
  try{
   const image=sharp(bytes,{limitInputPixels:MAX_PIXELS,animated:false,failOn:'error'}),metadata=await image.metadata();
   must(['png','jpeg','webp'].includes(metadata.format)&&(!metadata.pages||metadata.pages===1)&&metadata.width>0&&metadata.height>0&&metadata.width<=8000&&metadata.height<=8000&&metadata.width*metadata.height<=MAX_PIXELS,'Ảnh cần là ảnh tĩnh không quá 12 triệu pixel và 8000 pixel mỗi cạnh.');
   must(Math.max(metadata.width,metadata.height)>=180&&Math.min(metadata.width,metadata.height)>=28,
     'Ảnh quá nhỏ. Hãy chụp lại rõ hàng số hoặc nhập chỉ số thủ công.',422);
   const preview=await image.clone().resize({width:960,height:960,fit:'inside',withoutEnlargement:true})
    .flatten({background:'#ffffff'}).toColourspace('srgb').raw().toBuffer({resolveWithObject:true});
   const quality=analyzeMeterPixels({data:preview.data,...preview.info},{scope:'counter'});
   must(quality.canSubmit,quality.reasons[0],422);
   // Apply orientation and strip EXIF, including GPS, before sending only the image.
   const normalized=await image.rotate().resize({width:3000,height:3000,fit:'inside',withoutEnlargement:true})
    .flatten({background:'#ffffff'}).toColourspace('srgb').jpeg({quality:94}).toBuffer({resolveWithObject:true});
   must(normalized.data.length<=10*1024*1024,'Ảnh giải mã vượt giới hạn Gemini Vision.',413);
   return {bytes:normalized.data,width:normalized.info.width,height:normalized.info.height};
  }catch(error){if(error.status)throw error;fail(400,'Ảnh bị hỏng hoặc không thể giải mã an toàn. Vui lòng chọn ảnh khác.');}
 }

 async function automatic(user,key,input,{signal,guard,onPersist}){
  const scoped=scope(user,key,input.fileId,input.version);
  const decoded=await normalize(scoped.file);
  guard();
  must(enabled(),'Gemini Vision chưa sẵn sàng.',503);
  const raw=await run({...decoded,mime:'image/jpeg',utility:scoped.row.utility,signal});
  const outcome=visionOutcome(raw,scoped.row,input.fileId);
  return store.transaction(()=>{
   guard();
   const current=scope(user,key,input.fileId,input.version);
   must(current.fileHash===scoped.fileHash,'Ảnh đã thay đổi trong lúc đọc tự động.',409);
   const {proposal}=outcome;
   if(proposal){
    const created=proposal.createdAt,expires=Date.parse(proposal.expiresAt);
    store.db.prepare('INSERT INTO meter_reader_proposals(id,owner_id,submission_id,file_id,submission_version,file_hash,result,created_at,expires_at) VALUES(?,?,?,?,?,?,?,?,?)').run(proposal.id,user.id,key,input.fileId,input.version,scoped.fileHash,JSON.stringify(proposal),created,expires);
    audit(store,user,'meter-auto-proposal','meterSubmissions',current.row,`${proposal.id} · Gemini Vision (${proposal.model}) · chờ đối chiếu ảnh`);
   }
   onPersist(outcome,current.row);
   return outcome;
  });
 }
 function status(user,utility){
   owner(user);
   must(utility===undefined||['electric','water'].includes(utility),'Loại công tơ không hợp lệ.');
   return visionStatus(Boolean(enabled()));
 }
 return {scope,automatic,status,enabled};
}
