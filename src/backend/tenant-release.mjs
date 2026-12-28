import {audit} from './domain.mjs';
import {id,now} from './model.mjs';
import {openObligations} from './privacy-requests.mjs';

const RESULT_DAYS=7;
/** Work that still needs the tenant's account after move-out. */
function unfinished(store,tenant){
  const own=collection=>store.list(collection,tenant.ownerId).filter(row=>row.tenantId===tenant.id);
  if(own('contracts').some(contract=>contract.status==='draft')||openObligations(store,tenant.ownerId,tenant.id))return true;
  const requests=own('privacyRequests').filter(row=>row.source==='linked');
  if(requests.some(row=>['pending','reviewed'].includes(row.status)))return true;
  // Leave the outcome of a data request readable in the account for a few days.
  const recent=requests.filter(row=>row.finishedAt&&Date.parse(row.finishedAt)>Date.now()-RESULT_DAYS*86400000);
  return recent.length>0&&own('notifications').some(notice=>notice.recipientUserId===tenant.userId
    &&recent.some(row=>row.id===notice.privacyRequestId)&&!(notice.readBy||[]).includes(tenant.userId));
}
/**
 * Detach accounts whose tenancy here is closed and fully settled. The landlord's
 * records stay; the account keeps only the landlord, property, room and dates.
 * Run `writes` in the same transaction as the record changes.
 */
export function releaseFormerAccounts(store,landlord){
  const released=[];
  for(const tenant of store.list('tenants',landlord.id)){
    if(tenant.status!=='left'||!tenant.userId||unfinished(store,tenant))continue;
    const userId=tenant.userId,property=store.get('properties',tenant.propertyId)?.name||'';
    const linked='EXISTS(SELECT 1 FROM users WHERE id=? AND tenant_id=?)';
    // A returning tenant can reuse this profile. Earlier stays were recorded by the previous release.
    const writes=store.list('contracts',landlord.id).filter(row=>row.tenantId===tenant.id&&row.status==='ended'&&!((row.endedAt||row.endDate)<=tenant.accountReleasedAt)).map(row=>[
      `INSERT INTO tenant_stays(id,user_id,landlord_name,property_name,room_code,start_date,end_date) SELECT ?,?,?,?,?,?,? WHERE ${linked}`,
      [id('stay'),userId,landlord.name,property,store.get('rooms',row.roomId)?.code||'',row.startDate,row.agreedEndDate||row.endDate,userId,tenant.id]]);
    writes.push(
      // The avatar belongs to the person, so it leaves with the account.
      [`UPDATE files SET owner_id=uploader_id,property_id=NULL,tenant_id=NULL,room_id=NULL
        WHERE uploader_id=? AND id=(SELECT avatar_file_id FROM users WHERE id=?) AND ${linked}`,[userId,userId,userId,tenant.id]],
      ['DELETE FROM tenant_link_requests WHERE user_id=? AND tenant_id=?',[userId,tenant.id]],
      ['UPDATE users SET tenant_id=NULL,landlord_id=NULL WHERE id=? AND tenant_id=?',[userId,tenant.id]]);
    for(const chat of store.list('aiHistory',landlord.id).filter(row=>row.userId===userId))store.remove('aiHistory',chat.id);
    const saved=store.put('tenants',{...tenant,userId:null,accountReleasedAt:now()});
    audit(store,landlord,'tenant-release','tenants',saved,'Tách tài khoản sau khi hoàn tất lượt thuê');
    const notice=store.put('notifications',{id:id('not'),ownerId:landlord.id,propertyId:tenant.propertyId,tenantId:tenant.id,
      recipientUserId:userId,source:'account-release',kind:'contract',readBy:[],title:'Đã hoàn tất lượt thuê',
      body:`Lượt thuê tại ${property} đã kết thúc và không còn khoản cần xử lý. Trozy đã tách tài khoản của bạn khỏi hồ sơ tại đây và chỉ giữ tên nơi ở cùng thời gian thuê. Khi đến nơi ở mới, hãy đăng nhập và nhập mã mời của chủ trọ mới.`});
    released.push({userId,notice,writes});
  }
  return released;
}
