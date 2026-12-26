import fs from 'node:fs';
import {owner,tenant,store,raw,get,post,patch,act,group,finish} from './runlib.mjs';
const out=[];
const test=(keys,pass,detail)=>{out.push({keys,pass:!!pass,level:'HTTP',detail});console.log(keys,!!pass,detail)};
await group('UC70 both recipients',async()=>{
 const ownerId='owner_demo',roomId='room_101',propertyId='property_01',id='qa15-month-9';
 for(const c of ['invoices','readings'])for(const r of store.list(c,ownerId).filter(r=>r.roomId===roomId))store.remove(c,r.id);
 const bills=()=>JSON.stringify(store.list('invoices'));
 const before=bills();
 let e=1000,w=100;
 for (let i=0;i<4;i++){
  const qty=[60,62,62,120][i];
  store.put('readings',{ownerId,roomId,propertyId,id:'qa15-month-'+(i+6),period:'2026-0'+(i+6),electricOld:e,electricNew:e+=qty,waterOld:w,waterNew:w+=4,confirmed:i<3});
 }
 await patch('settings/settings_property_01',{anomalyThreshold:50});
 await act('reading-finalize',{id,confirmAnomaly:true});
 const spike=(await post('extensions/B02',{roomId})).result.alerts.find(r=>r.utility==='electric'&&r.period==='2026-09');
 const notices=store.list('notifications',ownerId).filter(n=>n.readingId===id&&n.sourceKey===spike.id);
 const own=notices.find(r=>r.recipientUserId===ownerId);
 const tenantNote=notices.find(r=>r.recipientUserId==='user_tenant');
 await get('notifications/'+own.id);
 await get('notifications/'+tenantNote.id,tenant);
 await act('notification-read',{id:tenantNote.id},tenant);
 const read=(await get('notifications/'+tenantNote.id,tenant)).readBy.includes('user_tenant');
 const untouched=!(await get('notifications/'+own.id)).readBy?.length;
 test('70.01',spike.baseline===60&&spike.currentUsage===120&&spike.changePercent===100&&notices.length===2&&read&&untouched&&bills()===before,[spike.baseline,spike.currentUsage,spike.changePercent,notices.length,read,untouched,bills()===before]);
});
fs.writeFileSync(new URL('./baseline.json',import.meta.url),JSON.stringify(out));
await finish('baseline-end');
