import {hashToken} from './model.mjs';
import {fail} from './domain.mjs';

// Return a fingerprint of this tenant's profile, conversations and visible contracts.
// The same query runs on both SQLite and D1 without loading attachment or message bodies.
export const tenantUpdatesQuery = `SELECT collection,id,json_extract(data,'$.updatedAt') AS updatedAt,
  json_array_length(data,'$.messages') AS messageCount
  FROM records WHERE owner_id=? AND (
    (collection='tenants' AND id=?) OR
    (tenant_id=? AND (collection IN ('tickets','issues') OR
      (collection='contracts' AND json_extract(data,'$.status')<>'draft') OR
      (collection='privacyRequests' AND json_extract(data,'$.source')='linked' AND json_extract(data,'$.requestedBy')=?))))
  ORDER BY collection,id`;

export function tenantUpdatesParams(user){
  if(user.role!=='tenant')fail(403,'Chỉ người thuê nhận cập nhật hồ sơ.');
  return [user.landlord_id??null,user.tenant_id??null,user.tenant_id??null,user.id];
}
export function tenantUpdatesResult(user,rows){
  return {revision:hashToken(JSON.stringify([user.id,user.tenant_id,rows]))};
}
