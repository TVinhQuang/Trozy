-- Read-only. Counts only. A periodic/final pair needs review, not automatic deletion.
WITH bills AS (
  SELECT owner_id, id, data, data->>'status' AS status, data->>'roomId' AS room,
    data->>'period' AS period, data->>'tenantId' AS tenant, data->>'contractId' AS lease,
    coalesce(data->>'finalInvoice',0) AS final,
    (data->>'settlementId' IS NULL AND data->>'recoveryOf' IS NULL) AS rental,
    coalesce(data->>'electricMethod','meter')='meter' AS by_electric,
    coalesce(data->>'waterMethod','meter')='meter' AS by_water
  FROM records WHERE collection='invoices'
), active AS (
  SELECT * FROM bills WHERE rental AND status IN ('draft','issued')
), groups_by_room AS (
  SELECT owner_id, room, period, sum(final=0) AS ordinary_count
  FROM active GROUP BY owner_id, room, period
), meters AS (
  SELECT owner_id, data->>'roomId' AS room, data->>'period' AS period, data,
    lag(data) OVER (PARTITION BY owner_id,data->>'roomId' ORDER BY data->>'period') AS prior
  FROM records WHERE collection='readings' AND data->>'confirmed'=1
), checked AS (
  SELECT a.*, m.data AS reading FROM active a LEFT JOIN meters m USING(owner_id,room,period)
), ledger AS (
  SELECT owner_id, data->>'invoiceId' AS bill,
    sum(coalesce(data->>'appliedAmount',CASE WHEN coalesce(data->>'kind','receipt')='receipt'
        THEN data->>'amount' ELSE 0 END)) AS allocated
  FROM records WHERE collection='payments' GROUP BY owner_id, data->>'invoiceId'
)
SELECT
  (SELECT count(*) FROM bills) AS invoices,
  (SELECT count(*) FROM bills WHERE status='issued') AS issued,
  (SELECT count(*) FROM bills WHERE status='draft') AS drafts,
  (SELECT count(*) FROM bills WHERE status='cancelled') AS cancelled,
  (SELECT count(*) FROM groups_by_room WHERE ordinary_count>1) AS ordinary_duplicates,
  (SELECT count(*) FROM (SELECT owner_id,lease FROM active WHERE final=1 AND lease IS NOT NULL
    GROUP BY owner_id,lease HAVING count(*)>1)) AS final_duplicates,
  (SELECT count(*) FROM active f WHERE f.final=1 AND EXISTS (
    SELECT 1 FROM active o WHERE o.final=0 AND o.owner_id=f.owner_id AND o.room=f.room AND o.period=f.period
      AND o.tenant=f.tenant AND (o.lease IS NULL OR f.lease IS NULL OR f.lease=o.lease))) AS final_pairs,
  (SELECT count(*) FROM checked WHERE by_electric OR by_water) AS metered,
  (SELECT count(*) FROM checked WHERE (by_electric OR by_water) AND reading IS NULL) AS missing_reading,
  (SELECT count(*) FROM checked WHERE by_electric AND reading IS NOT NULL AND (
    data->>'electricOld' IS NOT reading->>'electricOld' OR data->>'electricNew' IS NOT reading->>'electricNew'
    OR reading->>'electricOld' IS NULL OR reading->>'electricNew' IS NULL)) AS electric_mismatch,
  (SELECT count(*) FROM checked WHERE by_water AND reading IS NOT NULL AND (
    data->>'waterOld' IS NOT reading->>'waterOld' OR data->>'waterNew' IS NOT reading->>'waterNew'
    OR reading->>'waterOld' IS NULL OR reading->>'waterNew' IS NULL)) AS water_mismatch,
  (SELECT count(*) FROM meters m WHERE prior IS NOT NULL AND (
    (data->>'electricOld' IS NOT prior->>'electricNew' AND NOT EXISTS (
      SELECT 1 FROM json_each(m.data,'$.meterBreakdown') WHERE value->>'utility'='electric'))
    OR (data->>'waterOld' IS NOT prior->>'waterNew' AND NOT EXISTS (
      SELECT 1 FROM json_each(m.data,'$.meterBreakdown') WHERE value->>'utility'='water')))) AS continuity_review,
  (SELECT count(*) FROM bills b LEFT JOIN ledger l ON l.owner_id=b.owner_id AND l.bill=b.id
    WHERE b.status='issued' AND (b.data->>'paid' IS NOT coalesce(l.allocated,0)
    OR b.data->>'paid'<0 OR b.data->>'paid'>b.data->>'total')) AS paid_mismatch,
  (SELECT count(*) FROM ledger l WHERE allocated<>0 AND NOT EXISTS
    (SELECT 1 FROM bills b WHERE b.owner_id=l.owner_id AND b.id=l.bill AND b.status='issued')) AS unmatched_allocations,
  (SELECT count(*) FROM bills b WHERE status IN ('issued','draft') AND
    (data->>'total' IS NULL OR data->>'total' IS NOT (SELECT sum(value->>'amount') FROM json_each(b.data,'$.items')))) AS total_mismatch;
