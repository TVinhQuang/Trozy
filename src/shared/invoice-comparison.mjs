import {invoiceLines} from './invoice-lines.mjs';

export function previousPeriod(period) {
  if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(period))return '';
  const [y,m]=period.split('-').map(Number);
  return m===1 ? (y-1)+'-12' : y+'-'+String(m-1).padStart(2,'0');
}

export function billedUsage(row,utility) {
  const name=utility==='electric'?'Điện':'Nước';
  const line=invoiceLines(row).find(item=>item.name===name && !item.serviceId);
  if(!line || (line.unit && line.unit!=='meter') || (row[utility+'Method'] && row[utility+'Method']!=='meter'))return null;
  if(!row.items?.length && (row[utility+'Old']==null || row[utility+'New']==null))return null;
  return Number.isFinite(line.quantity) ? line.quantity : null;
}

// Compare issued snapshots, never today's service rates or a previous occupant.
export function compareInvoice(current, invoices, period=previousPeriod(current.period)) {
  if(current.status!=='issued'||current.settlementId||current.recoveryOf||current.finalInvoice||!period||period===current.period)return null;
  const matches=invoices.filter(row=>row.period===period && row.status==='issued' && !row.settlementId && !row.recoveryOf && !row.finalInvoice &&
    ['propertyId','roomId','tenantId','contractId'].every(key=>(row[key]??null)===(current[key]??null)));
  if(matches.length!==1)return null;
  const previous=matches[0];
  function totals(row){
    const map=new Map();
    for(const item of invoiceLines(row)){
      const key=item.serviceId?'Dịch vụ · '+item.name:item.name;
      map.set(key,(map.get(key)||0)+Number(item.amount||0));
    }
    const rest=row.total-[...map.values()].reduce((a,b)=>a+b,0);
    if(rest)map.set('Chênh lệch khác',rest);
    return map;
  }
  const from=totals(previous),to=totals(current);
  const lines=[...new Set([...to.keys(),...from.keys()])].map(name=>{
    const diff=(to.get(name)||0)-(from.get(name)||0);
    const utility=name==='Điện'?'electric':name==='Nước'?'water':null;
    const before=utility&&billedUsage(previous,utility),after=utility&&billedUsage(current,utility);
    const usage=before!=null&&after!=null&&before!==after?before+' → '+after+(utility==='electric'?' kWh':' m³'):'';
    return {name,diff,usage};
  }).filter(line=>line.diff||line.usage);
  return {previous,delta:current.total-previous.total,lines};
}
