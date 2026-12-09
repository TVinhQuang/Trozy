import {fail} from './domain.mjs';

// Reading the status does not open the document or add a document access event.
export async function readContractConfirmation(user, contractId, readOne) {
  if (user.role !== 'landlord') fail(403, 'Chỉ chủ nhà được theo dõi xác nhận này.');
  const row = await readOne(
    `SELECT COALESCE(json_extract(data,'$.version'),1) AS version,
            json_extract(data,'$.acceptedAt') AS acceptedAt
     FROM records WHERE collection='contracts' AND id=? AND owner_id=?`,
    contractId, user.id
  );
  if (!row) fail(404, 'Không tìm thấy hợp đồng.');
  return row;
}
