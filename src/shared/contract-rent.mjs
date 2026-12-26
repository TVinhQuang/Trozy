/** A price change inside the billing month needs the parties' agreed rent. */
export function periodRent(contract, period) {
  const changes=(contract.addenda||[]).filter(a=>a.rent!==a.previousRent);
  if(changes.some(a=>a.effectiveDate.slice(0,7)===period&&a.effectiveDate.slice(8)!=='01'))return null;
  return changes.filter(a=>a.effectiveDate<=period+'-01').at(-1)?.rent??changes[0]?.previousRent??contract.rent;
}

// A draft can contain a negotiated amount. Compare its original price schedule
// with the one in force for this month, independently of that amount.
export function rentBasis(contract, period) {
  const change=(contract.addenda||[]).filter(a=>a.rent!==a.previousRent && a.effectiveDate.slice(0,7)<=period).at(-1);
  return [contract.id,period,change?.effectiveDate||'',change?.rent??periodRent(contract,period)].join('|');
}

export function draftRentReview(contract, period, draft, rent) {
  if (!contract || !draft || draft.status!=='draft' || draft.finalInvoice || draft.settlementId) return null;
  const basis=rentBasis(contract,period);
  const expected=periodRent(contract,period);
  const changed=draft.rentBasis!=null ? draft.rentBasis!==basis :
    contract.addenda?.some(a=>a.rent!==a.previousRent && a.effectiveDate.slice(0,7)<=period);
  if (!changed || (expected!==null && Number(rent)===expected)) return null;
  if (expected===null && rent!=='' && rent!=null && Number(rent)!==draft.rent) return null;
  return {basis,expected};
}

export function afterCheckout(contract, period) {
  return ['terminating','ended'].includes(contract.status) && !!contract.agreedEndDate &&
    period>contract.agreedEndDate.slice(0,7);
}
