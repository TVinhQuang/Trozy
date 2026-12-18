import {COLLECTIONS} from './model.mjs';
import {dataFor,fail,ownerId,readingSpans,syncReadingAlerts} from './domain.mjs';
import {createHash} from 'node:crypto';
const sourcePages={properties:'properties',rooms:'rooms',tenants:'tenants',contracts:'contracts',readings:'readings',services:'services',invoices:'invoices',payments:'payments',credits:'payments',deposits:'deposits',transactions:'transactions',issues:'issues',assets:'assets',handovers:'handovers',notifications:'notifications',tickets:'tickets',documents:'documents',vehicles:'vehicles',amenities:'amenities',bookings:'amenities',settings:'settings'};
const isObject=value=>value&&typeof value==='object'&&!Array.isArray(value);
const requireText=(value,label,max,min=1)=>{if(typeof value!=='string'||value.trim().length<min||value.length>max)fail(400,`${label} cần từ ${min} đến ${max} ký tự.`);return value.trim();};
const period=value=>typeof value==='string'&&/^\d{4}-(0[1-9]|1[0-2])$/.test(value);
export const alertFingerprint=alert=>createHash('sha256').update(JSON.stringify([alert.currentUsage,alert.baseline,alert.threshold,alert.readingId,alert.history])).digest('hex');

export function scopeInput(store,user,name,value){
 if(!isObject(value))fail(400,'Đầu vào tính năng cần là JSON hợp lệ.');
 const input=structuredClone(value),original=dataFor(store,user);
 const refs={propertyId:'properties',roomId:'rooms',tenantId:'tenants',invoiceId:'invoices',documentId:'documents',issueId:'issues',assetId:'assets'};
 for(const [key,collection] of Object.entries(refs))if(input[key]!==undefined&&input[key]!==null&&input[key]!==''){
  if(typeof input[key]!=='string'||!original[collection].some(row=>row.id===input[key]))fail(403,'Dữ liệu được chọn không thuộc phạm vi truy cập của bạn.');
 }
 if(input.period!==undefined&&!period(input.period))fail(400,'Kỳ phân tích cần có dạng YYYY-MM.');
 if(input.roomId&&input.propertyId&&original.rooms.find(row=>row.id===input.roomId)?.propertyId!==input.propertyId)fail(400,'Phòng không thuộc cơ sở được chọn.');
 if(input.assetId&&input.roomId&&original.assets.find(row=>row.id===input.assetId)?.roomId!==input.roomId)fail(400,'Tài sản không thuộc phòng được chọn.');
 const data=Object.fromEntries(COLLECTIONS.map(collection=>[collection,original[collection].filter(row=>{
  if(input.propertyId&&(collection==='properties'?row.id!==input.propertyId:row.propertyId&&row.propertyId!==input.propertyId))return false;
  if(input.roomId&&collection==='rooms'&&row.id!==input.roomId)return false;
  if(input.roomId&&row.roomId&&row.roomId!==input.roomId)return false;
  return true;
 })]));
 if(name==='B01'){
  input.question=requireText(input.question,'Câu hỏi',2000);
  if(input.history!==undefined){if(!Array.isArray(input.history)||input.history.length>8)fail(400,'Chỉ gửi tối đa 8 lượt hội thoại gần nhất.');input.history=input.history.map(entry=>{if(!isObject(entry)||!['user','assistant'].includes(entry.role))fail(400,'Lịch sử hội thoại không hợp lệ.');return {role:entry.role,content:requireText(entry.content,'Nội dung hội thoại',2000)};});}
 }
 if(name==='B04'){
  input.description=requireText(input.description,'Mô tả sự cố',2000,10);
  if(input.title!==undefined&&input.title!=='')input.title=requireText(input.title,'Tiêu đề',150);
 }
 return {data,input};
}

export function validateResult(name,result,data){
 if(!isObject(result)||result.feature!==name||JSON.stringify(result).length>300000)fail(502,'Kết quả hỗ trợ không hợp lệ. Vui lòng thử lại.');
 if(name==='B01'){
  if(typeof result.answer!=='string'||result.answer.length>20000||!Array.isArray(result.sources))fail(502,'Câu trả lời trợ lý không hợp lệ.');
  const sourceKeys=new Set();result.sources=result.sources.filter(source=>isObject(source)&&Object.hasOwn(data,source.collection)&&Array.isArray(data[source.collection])&&data[source.collection].some(row=>row.id===source.id)&&!sourceKeys.has(`${source.collection}:${source.id}`)&&sourceKeys.add(`${source.collection}:${source.id}`)).map(source=>({collection:source.collection,id:source.id,label:String(source.label||source.id).slice(0,200),page:sourcePages[source.collection]||'dashboard',...(source.excerpt?{excerpt:String(source.excerpt).slice(0,1000)}:{})})).slice(0,30);
  if(result.draft){const draft=result.draft;if(!isObject(draft)||typeof draft.title!=='string'||typeof draft.body!=='string'||draft.title.length>150||draft.body.length>5000)delete result.draft;else draft.roomIds=(Array.isArray(draft.roomIds)?draft.roomIds:[]).filter(key=>data.rooms.some(room=>room.id===key));}
 }
 if(name==='B04'){
  if(!['Điện','Nước','Thiết bị','Kết cấu','Khác'].includes(result.category)||!['low','normal','urgent'].includes(result.priority)||!Number.isFinite(result.confidence))fail(502,'Gợi ý phân loại không hợp lệ.');
  result.requiresConfirmation=true;
 }
 return result;
}

export function syncUtilityNotifications(store,user){
 const ownerUser=user.role==='landlord'?user:store.account(ownerId(user));
 if(!ownerUser)return;
 const owner=ownerUser.id,latest=new Map();
 // The tenant dashboard needs alerts only for rooms in this tenancy. Keep
 // complete histories inside those rooms for the owner's baseline.
 let readings;
 if(user.role==='tenant'&&store.listReadings){
   const tenant=store.get('tenants',user.tenant_id);
   if(!tenant)return;
   const spans=readingSpans(store.listForTenant('contracts',owner,tenant.id),tenant);
   readings=store.listReadings(owner,[...new Set(spans.map(s=>s.roomId))].map(roomId=>({roomId})));
 }else readings=store.list('readings',owner);
 const byRoom=Map.groupBy(readings,reading=>reading.roomId);
 for(const [room,readings] of byRoom){
  for(const reading of readings)if(reading.confirmed&&(!latest.has(room)||latest.get(room).period<reading.period))latest.set(room,reading);
 }
 if(!latest.size)return;
 // Request-local indexes, scoped to one owner. Preserve legacy alerts without a reading id.
 const notices=Map.groupBy(store.list('notifications',owner).filter(n=>n.source==='utility-ai'),n=>n.readingId||null);
 const settings=store.list('settings',owner);
 let recipients;
 function tenantsFor(roomId){
  if(!recipients){
   recipients=new Map();
   const tenants=new Map(store.list('tenants',owner).map(t=>[t.id,t]));
   for(const contract of store.list('contracts',owner)){
    const tenant=tenants.get(contract.tenantId);
    if(!tenant?.userId)continue;
    const rooms=new Set([contract.roomId,...(contract.roomPeriods||[]).map(p=>p.roomId)]);
    for(const room of rooms){
     if(!recipients.has(room))recipients.set(room,new Map());
     const group=recipients.get(room);
     if(!group.has(tenant.id))group.set(tenant.id,{tenant,contracts:[]});
     group.get(tenant.id).contracts.push(contract);
    }
   }
  }
  return recipients.get(roomId)?.values()||[];
 }
 for(const reading of latest.values())syncReadingAlerts(store,ownerUser,reading,{
  readings:byRoom.get(reading.roomId),settings,tenantsFor,notices:[...(notices.get(reading.id)||[]),...(notices.get(null)||[])]
 });
}
