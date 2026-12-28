// Returning a deposit hands back money that was only being held (UC40, UC42). The
// ledger keeps the entry for reconciliation, but it is not an operating expense.
export const isDepositReturn=row=>['deposit_settlement','contract_cancellation'].includes(row.source);
export const operatingEntries=rows=>rows.filter(row=>!isDepositReturn(row));
