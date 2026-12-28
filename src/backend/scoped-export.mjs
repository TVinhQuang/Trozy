import {createHash,createHmac} from 'node:crypto';
import {COLLECTIONS,id,now} from './model.mjs';
import {dataFor,fail,getRecord} from './domain.mjs';

const lifetime=24*60*60*1000;
export function exportSnapshot(store,user,input){
  if(user.role!=='landlord')fail(403,'Chỉ chủ trọ được xuất dữ liệu cơ sở.');
  const property=getRecord(store,user,'properties',input.propertyId);
  if(!['backup','export'].includes(input.operation)||!Array.isArray(input.collections)||!input.collections.length||input.collections.some(c=>!COLLECTIONS.includes(c)))fail(400,'Chọn nghiệp vụ và loại dữ liệu hợp lệ.');
  const scoped=dataFor(store,user,{audits:true});
  const data={};
  for(const c of [...new Set(input.collections)].sort()){
    const rows=scoped[c].filter(r=>(c==='properties'?r.id:r.propertyId)===property.id);
    data[c]=rows.map(r=>{
      if(c!=='tenants')return r;
      const {inviteCode,inviteExpiresAt,...profile}=r;
      return profile;
    }).sort((a,b)=>a.id.localeCompare(b.id));
  }
  const checksum=createHash('sha256').update(JSON.stringify([user.id,property.id,input.operation,data])).digest('hex');
  return {data,checksum};
}
export function requestExport(store,user,input,download,key){
  const {data,checksum}=exportSnapshot(store,user,input);
  const revision=createHmac('sha256',key).update(checksum).digest('hex');
  const counts=Object.fromEntries(Object.entries(data).map(([k,v])=>[k,v.length]));
  if(!download)return {revision,counts,operation:input.operation,propertyId:input.propertyId};
  if(input.revision!==revision)fail(409,'Dữ liệu đã thay đổi. Vui lòng xem trước lại.');
  if(Object.values(counts).reduce((a,b)=>a+b,0)<1000)return exportFile(input,data);
  const previous=store.list('exportJobs',user.id).find(j=>j.checksum===checksum&&j.status!=='failed'&&j.expiresAt>Date.now());
  const job=previous||store.put('exportJobs',{id:id('export'),ownerId:user.id,propertyId:input.propertyId,operation:input.operation,
    collections:Object.keys(data),checksum,status:'queued',expiresAt:Date.now()+lifetime});
  return {jobId:job.id,status:job.status};
}
function exportFile(job,data){
  return {format:'trozy-backup-v1',operation:job.operation,propertyId:job.propertyId,exportedAt:now(),data};
}
export function exportJobs(store,user,propertyId){
  if(user.role!=='landlord')fail(403,'Chỉ chủ trọ được xem tệp xuất.');
  getRecord(store,user,'properties',propertyId);
  return store.list('exportJobs',user.id).filter(j=>j.propertyId===propertyId&&j.expiresAt>Date.now())
    .sort((a,b)=>b.createdAt.localeCompare(a.createdAt)).map(({id,status,operation})=>({jobId:id,status,operation}));
}
export function ownedExport(store,user,key){
  if(user.role!=='landlord')fail(403,'Chỉ chủ trọ được tải tệp xuất.');
  const job=getRecord(store,user,'exportJobs',key);
  getRecord(store,user,'properties',job.propertyId);
  if(job.expiresAt<=Date.now())fail(410,'Tệp đã hết hạn. Vui lòng xuất lại.');
  if(job.status!=='ready')fail(409,'Tệp chưa sẵn sàng.');
  return job;
}
export function prepareExportFile(store,user,job){
  const {data,checksum}=exportSnapshot(store,user,job);
  if(checksum!==job.checksum)return null;
  return JSON.stringify(exportFile(job,data));
}
export function finishExport(store,job,ready){
  store.put('exportJobs',{...job,status:ready?'ready':'failed'});
  store.put('notifications',{id:'notice_'+job.id,ownerId:job.ownerId,propertyId:job.propertyId,recipientUserId:job.ownerId,kind:'general',
    title:ready?'Tệp dữ liệu đã sẵn sàng':'Cần xuất lại dữ liệu',body:ready?'Mở Cài đặt → Xuất và sao lưu dữ liệu để tải tệp trong 24 giờ.':'Dữ liệu đã thay đổi. Vui lòng xem trước lại phạm vi xuất.',readBy:[]});
}
