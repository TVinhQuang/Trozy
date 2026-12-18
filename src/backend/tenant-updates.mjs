import {hashToken} from './model.mjs';
import {fail} from './domain.mjs';

// Return a fingerprint of this tenant's profile, conversations, evidence and billing state.
// The same query runs on both SQLite and D1 without loading attachment or message bodies.
export const tenantUpdatesQuery = `SELECT collection,id,json_extract(data,'$.updatedAt') AS updatedAt,
  json_array_length(data,'$.messages') AS messageCount,
  json_extract(data,'$.status') AS status, json_extract(data,'$.version') AS version,
  json_extract(data,'$.paid') AS paid, json_extract(data,'$.total') AS total
  FROM (
    SELECT collection,id,data FROM records WHERE owner_id=? AND collection='tenants' AND id=?
    UNION ALL
    SELECT collection,id,data FROM records WHERE owner_id=? AND collection='settings' AND property_id=(
      SELECT t.property_id FROM records AS t
      WHERE t.collection='tenants' AND t.id=? AND t.owner_id=? AND json_extract(t.data,'$.status')='active'
    )
    UNION ALL
    SELECT collection,id,data FROM records WHERE owner_id=? AND tenant_id=? AND (
      collection IN ('tickets','issues','payments','credits','deposits','bookings','charges','meterSubmissions') OR
      (collection IN ('contracts','invoices') AND json_extract(data,'$.status')<>'draft') OR
      (collection='privacyRequests' AND json_extract(data,'$.source')='linked' AND json_extract(data,'$.requestedBy')=?))
  )
  ORDER BY collection,id`;

export function tenantUpdatesParams(user){
  if(user.role!=='tenant')fail(403,'Chỉ người thuê nhận cập nhật hồ sơ.');
  const owner=user.landlord_id??null,tenant=user.tenant_id??null;
  return [owner,tenant,owner,tenant,owner,owner,tenant,user.id];
}
export function tenantUpdatesResult(user,rows){
  return {revision:hashToken(JSON.stringify([user.id,user.tenant_id,rows]))};
}
