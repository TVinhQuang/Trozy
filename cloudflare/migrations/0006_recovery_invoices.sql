-- Keep ordinary billing unique even when a later recovery refers to the same month.
DROP INDEX IF EXISTS invoice_periodic_bill;
CREATE UNIQUE INDEX invoice_periodic_bill ON records(owner_id,json_extract(data,'$.roomId'),json_extract(data,'$.period'))
  WHERE collection='invoices' AND json_extract(data,'$.status')!='cancelled'
    AND json_extract(data,'$.settlementId') IS NULL AND json_extract(data,'$.recoveryOf') IS NULL
    AND COALESCE(json_extract(data,'$.finalInvoice'),0)=0;
CREATE UNIQUE INDEX IF NOT EXISTS invoice_recovery_key ON records(owner_id,json_extract(data,'$.recoveryKey'))
  WHERE collection='invoices' AND json_extract(data,'$.status')!='cancelled' AND json_extract(data,'$.recoveryKey') IS NOT NULL;
