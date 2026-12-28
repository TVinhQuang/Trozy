import {bankCode} from '../shared/banks.mjs';
import {COLLECTIONS,id,now,today,hashToken} from './model.mjs';
import {privacyAction,publicPrivacyRequest} from './privacy-requests.mjs';
import {acceptsNotice} from '../shared/notification-preferences.mjs';
import {afterCheckout,draftRentReview,periodRent,rentBasis} from '../shared/contract-rent.mjs';
import {roomOpening} from '../shared/meter-opening.mjs';
import {defaultServiceItems,nextBillingPeriod,serviceRateForPeriod,vehicleAppliesInPeriod} from '../shared/service-pricing.mjs';
import {defaultUtilityRates,utilityRatesForPeriod} from '../shared/utility-pricing.mjs';
import {meterConsumption} from '../shared/meter-consumption.mjs';
import {analyzeUtilities} from '../ai/anomalies.mjs';
import {tenantMeterReceipt,ownerMeterSubmission} from './meter-visibility.mjs';

export class HttpError extends Error {constructor(status,message){super(message);this.status=status;}}
export const fail=(status,message)=>{throw new HttpError(status,message);};
const must=(condition,message,status=400)=>{if(!condition)fail(status,message);};
const fields={
  properties:'name address description contact phone floors zones rules archived',
  rooms:'propertyId code zone floor area capacity price status maintenanceDuringStay statusReason amenities description imageFileId imageFileIds',
  tenants:'propertyId roomId name birthDate email phone identityNumber members',
  contracts:'propertyId roomId tenantId startDate endDate rent deposit terms status version',
  readings:'propertyId roomId period electricOld electricNew waterOld waterNew confirmed photoFileId electricPhotoFileId waterPhotoFileId meterBreakdown',
  meters:'propertyId roomId utility code initialReading installedAt finalReading removedAt status replacedBy',
  services:'propertyId name rate unit active roomIds contractIds effectiveFrom rateHistory discontinuedAt',
  charges:'propertyId roomId tenantId period type amount reason notes evidenceFileId',
  invoices:'propertyId roomId tenantId period dueDate rent electricOld electricNew waterOld waterNew electricRate waterRate serviceFee serviceItems adjustment note status',
  transactions:'propertyId type category amount date description roomId fileId',
  issues:'propertyId roomId tenantId title category priority description estimatedDate photoFileId assetId',
  assets:'propertyId roomId name code assetType status purchaseDate warrantyDate price note imageFileId',
  handovers:'propertyId roomId tenantId contractId type date electricReading waterReading condition assets note photoFileId',
  notifications:'propertyId roomId roomIds tenantId title body kind fileId',
  tickets:'propertyId roomId tenantId title category body fileId invoiceId',
  documents:'propertyId roomId tenantId contractId name category version content fileId visibility isTemplate',
  vehicles:'propertyId roomId tenantId plate type parkingSpot fee status',
  amenities:'propertyId name description capacity maxMinutes openFrom openUntil active',
  bookings:'propertyId amenityId tenantId date startTime endTime',
  settings:'propertyId electricRate waterRate billingDay bankName bankAccount bankOwner bankBin invoiceNote contractTerms notificationDays anomalyThreshold electricMethod waterMethod electricPersonRate waterPersonRate electricFixedFee waterFixedFee effectiveFrom rateHistory'
};
const required={properties:'name address',rooms:'propertyId code area capacity price',tenants:'propertyId roomId name',contracts:'propertyId roomId tenantId startDate endDate rent deposit',readings:'propertyId roomId period electricOld electricNew waterOld waterNew',meters:'propertyId roomId utility code initialReading',services:'propertyId name rate unit',charges:'propertyId roomId tenantId period type amount reason',invoices:'roomId period',transactions:'propertyId type category amount date',issues:'roomId title category description',assets:'propertyId roomId name code',handovers:'roomId tenantId contractId type date condition',notifications:'propertyId title body',tickets:'roomId title body',documents:'propertyId name category visibility',vehicles:'roomId tenantId plate type',amenities:'propertyId name capacity',bookings:'amenityId date startTime endTime',settings:'propertyId electricRate waterRate billingDay'};
const defaults={properties:{floors:1,rules:'',archived:false},rooms:{floor:1,status:'vacant',amenities:'',description:''},tenants:{status:'pending',members:''},contracts:{status:'draft',version:1,terms:''},readings:{confirmed:false,history:[],meterBreakdown:[]},meters:{initialReading:0,status:'active'},services:{active:true,unit:'room',roomIds:[],contractIds:[],rateHistory:[]},charges:{type:'charge',status:'pending'},invoices:{status:'draft',adjustment:0,serviceFee:0,note:''},transactions:{type:'expense',description:'',version:1},issues:{status:'new',priority:'normal',cost:0},assets:{status:'good',price:0,note:''},handovers:{status:'draft',electricReading:0,waterReading:0,assets:'',note:''},depositSettlements:{status:'pending_tenant'},notifications:{kind:'general',readBy:[]},tickets:{status:'open',messages:[],category:'Khác'},documents:{version:1,visibility:'landlord',content:''},vehicles:{status:'active',fee:0,parkingSpot:''},amenities:{active:true,capacity:1,maxMinutes:0},bookings:{status:'confirmed'},settings:{...defaultUtilityRates,billingDay:5,notificationDays:3,anomalyThreshold:50,effectiveFrom:'0001-01-01',rateHistory:[],bankName:'',bankAccount:'',bankOwner:'',bankBin:'',invoiceNote:''}};
const numeric=new Set('floor floors area capacity maxMinutes price rent deposit electricOld electricNew waterOld waterNew rate amount cost electricReading waterReading fee version electricRate waterRate billingDay notificationDays anomalyThreshold serviceFee adjustment electricPersonRate waterPersonRate electricFixedFee waterFixedFee finalReading initialReading'.split(' '));
const booleans=new Set(['active','archived','confirmed','isTemplate','maintenanceDuringStay']);
const enumFields={
  rooms:{status:['vacant','occupied','maintenance','handover','archived']},tenants:{status:['pending','active','left']},contracts:{status:['draft','scheduled','active','terminating','ended','cancelled']},meters:{utility:['electric','water'],status:['active','replaced']},services:{unit:['room','person','month','usage','vehicle']},charges:{type:['charge','deduction']},invoices:{status:['draft','issued','cancelled']},transactions:{type:['income','expense']},issues:{priority:['low','normal','urgent']},assets:{status:['good','repair','broken','retired']},handovers:{type:['move_in','move_out']},notifications:{kind:['general','invoice','contract','maintenance']},documents:{category:['contract','receipt','rules','other'],visibility:['all','tenant','landlord']},settings:{electricMethod:['meter','person','fixed'],waterMethod:['meter','person','fixed']},vehicles:{status:['pending','active','inactive']}
};
const tenantCreate=new Set(['issues','tickets','vehicles','bookings']);
const tenantUpdate=new Set(['vehicles']);
const clockTime=/^([01]\d|2[0-3]):[0-5]\d$/;
const immutable=new Set(['privacyRequests','payments','credits','deposits','depositSettlements','audits','meterSubmissions']);
export function creditAccounts(store,owner,payments=store.list('payments',owner)){
  const accounts=[];
  const adjustments=new Map();
  for(const entry of payments){
    if(entry.creditSourceId)adjustments.set(entry.creditSourceId,(adjustments.get(entry.creditSourceId)??0)+(entry.creditAmount||0));
  }
  for(const receipt of payments){
    if(!['receipt','invoice_credit'].includes(receipt.kind||'receipt')||!(receipt.creditAmount>0))continue;
    const balance=receipt.creditAmount+(adjustments.get(receipt.id)??0);
    accounts.push({id:receipt.id,ownerId:receipt.ownerId,propertyId:receipt.propertyId,roomId:receipt.roomId,tenantId:receipt.tenantId,invoiceId:receipt.invoiceId,amount:receipt.creditAmount,balance,createdAt:receipt.createdAt,date:receipt.date});
  }
  return accounts;
}
const appliedAmount=payment=>payment.appliedAmount??((payment.kind||'receipt')==='receipt'?payment.amount:0);
function invoiceInput(existing,input){
  must(!existing.recoveryOf,'Phiếu truy thu được xử lý riêng. Nếu chưa thu tiền, hãy hủy và ghi rõ lý do.',409);
  must(input.finalInvoice===undefined||input.finalInvoice===!!existing.finalInvoice,
    'Không thể đổi loại hóa đơn. Hãy mở đúng chứng từ hoặc lập nháp mới.',409);
  const merged={...existing,...input,id:existing.id};
  if(existing.finalInvoice){
    must(merged.contractId===existing.contractId&&merged.tenantId===existing.tenantId&&merged.roomId===existing.roomId,
      'Không thể tách hóa đơn cuối khỏi lượt thuê.',409);
    if((existing.period!==merged.period||existing.finalPeriodReason!==merged.finalPeriodReason)
       && !Object.hasOwn(input,'remainingChargesConfirmed'))merged.remainingChargesConfirmed=false;
    // Drafts store the payable difference. Reopen with the agreed totals to deduct exactly once.
    if(input.rent===undefined&&existing.agreedPeriodRent!=null)merged.rent=existing.agreedPeriodRent;
    if(input.serviceItems===undefined&&existing.finalServiceBasis)merged.serviceItems=existing.finalServiceBasis;
  }
  if(Object.hasOwn(input,'serviceFee')&&!Object.hasOwn(input,'serviceItems'))delete merged.serviceItems;
  return merged;
}
function checkPaymentIdentity(store,invoice){
  const allocated=store.list('payments',invoice.ownerId).filter(payment=>payment.invoiceId===invoice.id).reduce((sum,payment)=>sum+appliedAmount(payment),0);
  must(Number.isSafeInteger(invoice.paid)&&invoice.paid>=0&&invoice.paid<=invoice.total&&allocated===invoice.paid,'Sổ thanh toán và hóa đơn không khớp. Vui lòng kiểm tra dữ liệu trước khi tiếp tục.',409);
}
// Reducing what was paid on these bills would reopen debt after both sides settled.
// Recovery bills are issued after closing and keep their own balance.
function isSettledBill(store,user,invoice){
  if(invoice.recoveryOf)return false;
  const lease=invoice.contractId?store.get('contracts',invoice.contractId):
    store.list('contracts',user.id).find(c=>c.tenantId===invoice.tenantId&&c.roomId===invoice.roomId&&
      c.startDate?.slice(0,7)<=invoice.period&&invoice.period<=(c.agreedEndDate||c.endDate)?.slice(0,7));
  return !!lease&&(lease.status==='ended'||store.list('depositSettlements',user.id)
    .some(s=>s.contractId===lease.id&&s.status==='refunded'));
}
function assertCredits(store,owner){
  must(creditAccounts(store,owner).every(credit=>Number.isSafeInteger(credit.balance)&&credit.balance>=0&&credit.balance<=credit.amount),'Sổ tiền trả dư không hợp lệ.',409);
}
export function ownerId(user){return user.role==='landlord'?user.id:user.landlord_id;}
export function tenantFor(store,user){return user.tenant_id?store.get('tenants',user.tenant_id):null;}
export function readingSpans(contracts,tenant){
  return contracts.filter(c=>['active','terminating','ended'].includes(c.status)).flatMap(c=>{
    const end=[c.endDate,c.endedAt?.slice(0,10),tenant.moveOutDate].filter(Boolean).sort()[0];
    return [{roomId:c.roomId,from:c.currentRoomFrom||c.startDate,until:end},...(c.roomPeriods||[])];
  }).filter(p=>p.roomId&&p.from&&p.until).map(p=>({roomId:p.roomId,from:p.from.slice(0,7),until:p.until.slice(0,7)}));
}
function tenancyScope(store,user,allContracts){
  const tenant=tenantFor(store,user);
  if(!tenant)return {};
  const contracts=(allContracts??store.list('contracts',ownerId(user))).filter(contract=>contract.tenantId===tenant.id);
  const isCurrent=contract=>contract.roomId===tenant.roomId&&(contract.status==='active'||contract.status==='terminating'||contract.status==='ended'&&store.get('rooms',tenant.roomId)?.status==='handover');
  return {tenant,contracts,spans:readingSpans(contracts,tenant),isCurrent,current:tenant.status==='active'&&contracts.some(isCurrent)};
}

export function visible(store,user,collection,row){
  return visibleInScope(store,user,collection,row);
}
function visibleInScope(store,user,collection,row,scope){
  if(!row||row.ownerId!==ownerId(user))return false;
  if(collection==='privacyRequests')return user.role==='landlord'||row.source==='linked'&&row.requestedBy===user.id&&row.tenantId===user.tenant_id;
  if(collection==='notifications'){
    if(row.source==='utility-ai'&&!row.recipientUserId&&user.role!=='landlord')return false;
    if(row.recipientUserId&&row.recipientUserId!==user.id)return false;
    if(!acceptsNotice(JSON.parse(user.notification_preferences||'{}'),row,'app')&&row.createdBy!==user.id)return false;
  }
  if(user.role==='landlord')return true;
  const {tenant,contracts,isCurrent,current}=scope??tenancyScope(store,user);
  if(!tenant)return false;
  const property=row.propertyId===tenant.propertyId,own=row.tenantId===tenant.id,room=row.roomId===tenant.roomId;
  switch(collection){
    case 'properties':return current&&row.id===tenant.propertyId;
    case 'rooms':return current&&row.id===tenant.roomId;
    case 'tenants':return row.id===tenant.id;
    case 'invoices':return own&&row.status!=='draft';
    case 'contracts':return own&&row.status!=='draft';
    case 'readings':return row.confirmed===true&&(scope?.spans??readingSpans(contracts,tenant))
      .some(span=>span.roomId===row.roomId&&row.period>=span.from&&row.period<=span.until);
    case 'meters':case 'meterSubmissions':return collection==='meterSubmissions'&&own;
    case 'assets':return current&&property&&room;
    case 'services':return current&&property&&(!row.roomIds?.length||row.roomIds.includes(tenant.roomId))&&(!row.contractIds?.length||contracts.some(contract=>isCurrent(contract)&&row.contractIds.includes(contract.id)));
    case 'charges':return own&&property;
    case 'depositSettlements':return own&&property;
    case 'amenities':case 'settings':return current&&property;
    case 'notifications':
      if(row.source==='utility-ai')return own&&row.recipientUserId===user.id;
      return property&&(own||current&&!row.tenantId&&(row.roomIds?.length?row.roomIds.includes(tenant.roomId):!row.roomId||room));
    case 'documents':return row.visibility!=='landlord'&&(own||property&&current&&!row.tenantId&&(!row.roomId||room)||!row.tenantId&&(tenant.occupancyHistory||[]).some(h=>h.documentIds?.includes(row.id)&&row.roomId===h.fromRoomId));
    case 'transactions':case 'audits':return false;
    default:return own;
  }
}
export function roomMembers(tenant){
  if(Array.isArray(tenant.memberProfiles))return tenant.memberProfiles;
  return String(tenant.members||'').split(/[,;\n]/).map(name=>name.trim()).filter(Boolean).map((name,i)=>({id:tenant.id+'-member-'+i,name}));
}
const maskedId=value=>value?'••••'+value.slice(-4):'';
export function publicTenant(row,role){
  return {...row,identityNumber:maskedId(row.identityNumber),memberProfiles:roomMembers(row).map(m=>role==='tenant'?{id:m.id,name:m.name,status:m.status||row.status}:{...m,identityNumber:maskedId(m.identityNumber)})};
}
function normalizeHousehold(store,user,row,input,existing){
  const known=existing?roomMembers(existing):[],others=store.list('tenants',user.id).filter(t=>t.id!==row.id).flatMap(t=>[t,...roomMembers(t)]);
  function validateIdentity(person,previous){
    const val=person.identityNumber||'';
    if(val===maskedId(previous?.identityNumber)&&previous?.identityNumber)person.identityNumber=previous.identityNumber;
    else if(val)must(/^\d{12}$/.test(val),'Số CCCD cần có 12 chữ số.');
    if(person.birthDate)date(person.birthDate,'Ngày sinh');
    if(person.phone)text(person.phone,'Số điện thoại',1,30);
    if(person.email)must(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(person.email),'Email không hợp lệ.');
    const duplicate=others.find(p=>person.identityNumber&&p.identityNumber===person.identityNumber);
    must(!duplicate,'Số CCCD đã thuộc hồ sơ '+(duplicate?.name||'')+'. Chọn hồ sơ hiện có hoặc sửa CCCD.',409);
    const phone=person.phone?.replace(/[\s.()-]/g,'');
    const shared=phone&&others.find(p=>p.phone?.replace(/[\s.()-]/g,'')===phone);
    if(shared&&person.phone!==previous?.phone)must(input.confirmSeparate===true,'Số điện thoại trùng hồ sơ '+shared.name+'. Nếu là hai người khác nhau, xác nhận tạo hồ sơ riêng.',409);
    others.push(person);
  }
  if(existing)must(row.roomId===existing.roomId||!existing.roomId,'Dùng nghiệp vụ lưu trú khi chuyển phòng.',409);
  validateIdentity(row,existing);
  let entries=input.memberProfiles;
  if(entries===undefined&&Object.hasOwn(input,'members')&&row.members!==existing?.members){
    entries=String(row.members||'').split(/[,;\n]/).map(x=>x.trim()).filter(Boolean).map(name=>known.find(m=>m.name===name)||{name});
  }
  if(entries===undefined)entries=known;
  must(Array.isArray(entries),'Danh sách thành viên không hợp lệ.');
  const used=new Set();
  row.memberProfiles=entries.map(entry=>{
    must(entry&&typeof entry==='object','Thiếu hồ sơ thành viên.');
    const prior=entry.id&&known.find(m=>m.id===entry.id);
    must(!entry.id||prior&&!used.has(prior.id),'Mã thành viên không thuộc hồ sơ này hoặc bị lặp.');
    const member={...prior,id:prior?.id||id('member'),status:prior?(prior.status||existing?.status||'pending'):'pending',name:text(entry.name,'Họ tên thành viên',2,150)};
    used.add(member.id);
    for(const key of ['birthDate','identityNumber','phone','email']){
      const v=entry[key]??prior?.[key]??'';
      must(typeof v==='string','Thông tin thành viên không hợp lệ.');member[key]=v.trim();
    }
    validateIdentity(member,prior);return member;
  });
  must(known.every(m=>used.has(m.id)||m.status==='pending'||(!m.status&&existing?.status==='pending')),'Ghi nhận chuyển ra ở mục lưu trú để giữ lịch sử thành viên.',409);
  row.members=row.memberProfiles.filter(m=>m.status!=='left'&&m.status!=='pending').map(m=>m.name).join('\n');
}
// Prefilter only collections whose access rule always requires the tenant ID.
// Other stores can use their ordinary list; visibleInScope still checks every row.
const individualRecords=new Set(['contracts','invoices','tickets','issues','deposits','charges','depositSettlements','meterSubmissions','payments','vehicles','bookings']);
function listCandidates(store,user,collection){
  const owner=ownerId(user);
  if(user.role==='tenant'&&user.tenant_id&&store.listForTenant&&individualRecords.has(collection)){
    return store.listForTenant(collection,owner,user.tenant_id);
  }
  return store.list(collection,owner);
}
// Stored collections a landlord needs to show one collection through dataFor.
export const dataSources=collection=>['tenants','credits'].includes(collection)?[collection,'payments']:[collection];
/** `only` returns just those collections. The activity log grows fastest, so it is
 * an empty list unless the caller asks for it. */
export function dataFor(store,user,{invoiceSummaries=false,only,audits=false}={}){
  if(user.role==='tenant'&&!user.landlord_id)return Object.fromEntries(COLLECTIONS.map(key=>[key,[]]));
  const owner=ownerId(user),needs=name=>!only||only.some(collection=>dataSources(collection).includes(name));
  const payments=needs('payments')?listCandidates(store,user,'payments'):[],credits=creditAccounts(store,owner,payments);
  // Reuse only for this synchronous read. Changes of room or tenant take
  // effect on the next request, including the end-of-contract handover.
  const contracts=user.role==='tenant'||needs('contracts')?listCandidates(store,user,'contracts'):[];
  const scope=user.role==='tenant'?tenancyScope(store,user,contracts):undefined;
  const balances=new Map();
  for(const credit of credits)balances.set(credit.tenantId,(balances.get(credit.tenantId)??0)+credit.balance);
  function rows(collection){
    if(collection==='payments')return payments;
    if(collection==='credits')return credits;
    if(collection==='audits'&&!audits&&!only)return [];
    if(user.role==='tenant'&&['audits','transactions','meters'].includes(collection))return [];
    if(collection==='readings'&&scope?.tenant&&store.listReadings)return store.listReadings(owner,scope.spans);
    if(collection==='contracts')return contracts;
    if(scope?.tenant){
      if(collection==='tenants')return [scope.tenant];
      if(collection==='rooms')return scope.current?[store.get('rooms',scope.tenant.roomId)].filter(Boolean):[];
    }
    return listCandidates(store,user,collection);
  }
  return Object.fromEntries((only??COLLECTIONS).map(collection=>[collection,rows(collection).filter(row=>visibleInScope(store,user,collection,row,scope)).map(row=>{
    // The owner list does not need historical line items, adjustments or notes.
    // Keep drafts editable and tenant cost breakdowns complete.
    if(invoiceSummaries&&user.role==='landlord'&&collection==='invoices'&&row.status==='issued'){
      const {id,propertyId,roomId,tenantId,contractId,settlementId,finalInvoice,roomCode,recoveryOf,period,dueDate,issuedAt,createdAt,status,version,total,paid}=row;
      return {summary:true,id,propertyId,roomId,tenantId,contractId,settlementId,finalInvoice,roomCode,recoveryOf,period,dueDate,issuedAt,createdAt,status,version,total,paid};
    }
    const result={...row};delete result.ownerId;
    if(collection==='privacyRequests')return publicPrivacyRequest(result,user.role);
    if(collection==='contracts'&&row.addenda?.length){
      const active=row.addenda.filter(a=>a.effectiveDate<=today()).at(-1),original=row.addenda[0];
      result.currentRent=active?.rent??original.previousRent;result.currentTerms=active?.terms??original.previousTerms;
    }
    if(collection==='tenants'){
      result.creditBalance=balances.get(row.id)??0;
      Object.assign(result,publicTenant(row,user.role));delete result.ownerId;
      if(user.role==='tenant'){
        delete result.inviteCode;delete result.inviteExpiresAt;
        const property=row.propertyId&&store.get('properties',row.propertyId),room=row.roomId&&store.get('rooms',row.roomId);
        if(property?.ownerId===row.ownerId)result.residencePropertyName=property.name;
        if(room?.ownerId===row.ownerId&&room.propertyId===row.propertyId)result.residenceRoomCode=room.code;
      }
    }
    if(user.role==='tenant'&&collection==='notifications'){result.readBy=(result.readBy||[]).filter(value=>value===user.id);if(result.readAtBy)result.readAtBy=Object.fromEntries(Object.entries(result.readAtBy).filter(([key])=>key===user.id));}
    if(user.role==='tenant'&&collection==='settings'){delete result.bankHistory;delete result.contractTerms;}
    if(user.role==='tenant'&&collection==='payments')delete result.corrections;
    if(user.role==='tenant'&&collection==='documents')delete result.versions;
    if(collection==='meterSubmissions')return user.role==='tenant'?tenantMeterReceipt(row):ownerMeterSubmission(row);
    return result;
  })]));
}
/** The activity log is read by property or by record, never as one long list. */
export const matchingAudits=(rows,params)=>rows.filter(row=>['propertyId','collection','recordId'].every(name=>!params.get(name)||row[name]===params.get(name)));
export function getRecord(store,user,collection,key){must(typeof key==='string'&&key.trim(),'Thiếu mã bản ghi.');const row=store.get(collection,key);must(visible(store,user,collection,row),'Không tìm thấy dữ liệu hoặc bạn không có quyền truy cập.',404);return row;}
export function audit(store,user,action,collection,row,detail=''){
  const auditOwner=collection==='users'&&row?.id===user.id ? ownerId(user)??user.id : ownerId(user);
  store.put('audits',{id:id('audit'),ownerId:auditOwner,propertyId:row?.propertyId||(collection==='properties'?row?.id:undefined),actorId:user.id,actorName:user.name,action,collection,recordId:row?.id,detail,changes:store.changeFields(collection,row?.id)});
}
/** A notice about something the tenant did. Only the landlord receives it. */
function notifyLandlord(store,user,row,title,body,kind,links={}){
  const owner=ownerId(user);
  store.put('notifications',{id:id('not'),ownerId:owner,propertyId:row.propertyId,roomId:row.roomId,recipientUserId:owner,actorId:user.id,title,body,kind,readBy:[],...links});
}
/** The tenant sends photos only, so a refused set needs a new photo from them. */
export function askForNewMeterPhoto(store,row,reason){
  if(row.source==='owner'||!row.tenantId)return;
  store.put('notifications',{id:id('not'),ownerId:row.ownerId,propertyId:row.propertyId,roomId:row.roomId,tenantId:row.tenantId,kind:'general',readBy:[],
    meterSubmissionId:row.id,title:`Cần chụp lại ảnh công tơ ${row.utility==='electric'?'điện':'nước'} kỳ ${row.period}`,body:reason+'\nHãy gửi ảnh mới trong mục Điện & nước.'});
}
/** The tenant sees the value only after the period is closed, so this never states it. */
export function confirmMeterPhoto(store,row,closed){
  if(row.source==='owner'||!row.tenantId)return;
  store.put('notifications',{id:id('not'),ownerId:row.ownerId,propertyId:row.propertyId,roomId:row.roomId,tenantId:row.tenantId,kind:'general',readBy:[],
    meterSubmissionId:row.id,title:`Đã xác minh ảnh công tơ ${row.utility==='electric'?'điện':'nước'} kỳ ${row.period}`,
    body:closed?'Kỳ này đã chốt. Bạn xem được chỉ số trong mục Điện & nước.':'Chủ trọ đã đối chiếu ảnh bạn gửi. Chỉ số hiện ra khi cả kỳ được chốt.'});
}
/** Parking is agreed by both sides: whoever changes it, the other one is told. */
function notifyVehicleChange(store,user,before,row){
  const place='Phòng '+roomCode(store,row.roomId)+' · Xe '+row.plate,waiting=before?.status==='pending';
  const stopped=waiting?row.status==='inactive':!!row.discontinuedFrom&&!before?.discontinuedFrom;
  if(user.role==='tenant'){
    if(row.status==='pending'&&!waiting)notifyLandlord(store,user,row,'Đăng ký xe chờ xác nhận',place,'general');
    else if(stopped)notifyLandlord(store,user,row,waiting?'Người thuê đã hủy đăng ký xe':'Người thuê ngừng gửi xe',place+(waiting?'':' · từ kỳ '+row.discontinuedFrom),'general');
  }else if(before){
    if(waiting&&row.status==='active')notify(store,user,row,'Chủ trọ đã xác nhận đăng ký xe',place+(row.fee?' · '+row.fee.toLocaleString('vi-VN')+' ₫/tháng':''));
    else if(stopped)notify(store,user,row,waiting?'Đăng ký xe không được chấp nhận':'Chủ trọ đã ngừng gửi xe',place+(waiting?'':' · từ kỳ '+row.discontinuedFrom));
  }
}
function notifyTicketParty(store,user,ticket,body){
  const recipient=user.role==='tenant'?ticket.ownerId:store.get('tenants',ticket.tenantId)?.userId;
  if(!recipient)return;
  store.put('notifications',{id:id('not'),ownerId:ticket.ownerId,propertyId:ticket.propertyId,roomId:ticket.roomId,
    tenantId:ticket.tenantId,recipientUserId:recipient,actorId:user.id,ticketId:ticket.id,kind:'support',title:ticket.title,body,readBy:[]});
}
function reference(store,user,collection,key){must(typeof key==='string'&&key,'Thiếu dữ liệu liên kết.');const row=store.get(collection,key);must(row&&row.ownerId===ownerId(user),'Dữ liệu liên kết không hợp lệ hoặc không thuộc quyền quản lý.',403);return row;}
function number(value,label,{min=0,integer=true}={}){const n=typeof value==='number'||(typeof value==='string'&&value.trim()!=='')?Number(value):NaN;must(Number.isFinite(n)&&(!integer||Number.isSafeInteger(n))&&n>=min&&n<=1e12,`${label} phải là ${integer?'số nguyên':'số'} hợp lệ${min>=0?' không âm':''}.`);return n;}
function date(value,label){must(typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&!Number.isNaN(Date.parse(value))&&new Date(value).toISOString().slice(0,10)===value,`${label} không hợp lệ.`);return value;}
function period(value){must(typeof value==='string'&&/^\d{4}-(0[1-9]|1[0-2])$/.test(value),'Kỳ hóa đơn phải có định dạng YYYY-MM.');return value;}
function text(value,label,min=1,max=1000){must(typeof value==='string'&&value.trim().length>=min&&value.trim().length<=max,`${label} cần từ ${min} đến ${max} ký tự.`);return value.trim();}
function checkFile(store,user,key,scope={},purpose='attachment'){
  if(!key)return;const row=store.fileInfo(key);
  must(row&&row.owner_id===ownerId(user)&&(user.role==='landlord'||row.uploader_id===user.id),'Tệp đính kèm không hợp lệ hoặc không thuộc quyền của bạn.',403);
  if(row.purpose!=null)must(row.purpose===purpose,'Mục đích của tệp không phù hợp.');
  if(row.room_id&&scope.roomId)must(row.room_id===scope.roomId,'Tệp đính kèm thuộc phòng khác.',403);
  if(row.property_id&&scope.propertyId)must(row.property_id===scope.propertyId,'Tệp đính kèm thuộc cơ sở khác.',403);
  if(row.tenant_id)must(row.tenant_id===scope.tenantId,'Tệp đính kèm riêng không thể chia sẻ sang hồ sơ khác.',403);
}
function checkMoveIn(store,contract,row){
  must(contract.status!=='cancelled','Hợp đồng đã hủy, không lập biên bản nhận phòng.',409);
  const start=contract.currentRoomFrom||contract.startDate;
  must(contract.roomId===row.roomId&&contract.tenantId===row.tenantId&&row.date>=start&&row.date<=contract.endDate,
    'Biên bản nhận phòng phải thuộc đúng phòng và thời gian thuê.',409);
  const opening=contract.openingReadings;
  const alreadyAccepted=store.list('handovers',contract.ownerId).some(h=>h.id!==row.id&&h.contractId===contract.id&&
    h.roomId===row.roomId&&h.type==='move_in'&&h.status==='confirmed'&&h.tenantAcceptedAt&&h.date>=start);
  must(!alreadyAccepted&&(!opening||opening.date<start||opening.handoverId===row.id),
    'Lượt thuê đã có biên bản nhận phòng được hai bên xác nhận. Hãy xem lại biên bản đã lưu.',409);
  const month=row.date.slice(0,7);
  const inRoom=entry=>entry.roomId===row.roomId&&entry.period>=month;
  const readings=store.list('readings',contract.ownerId).filter(r=>r.confirmed&&inRoom(r));
  const bills=store.list('invoices',contract.ownerId).filter(i=>inRoom(i)&&i.status!=='cancelled'&&
    !i.settlementId&&(i.electricMethod==='meter'||i.waterMethod==='meter'));
  const entries=[...readings,...bills];
  const first=entries.reduce((earliest,r)=>r.period<earliest?r.period:earliest,'9999-12');
  // In a replacement month, the invoice only carries the new meter's indices.
  // Use the verified first segment of the old meter to compare the handover.
  const segments=readings.find(r=>r.period===first)?.meterBreakdown;
  for(const entry of entries){
    if(entry.period!==first)continue;
    for(const key of ['electric','water']){
      if(entry[key+'Method'] && entry[key+'Method']!=='meter')continue;
      const old=segments?.find(s=>s.utility===key)?.oldOpening??entry[key+'Old'];
      must(old===row[key+'Reading'],'Chỉ số nhận phòng không khớp với kỳ '+entry.period+' đã chốt hoặc lập hóa đơn. Hãy đối chiếu lại biên bản.',409);
    }
  }
}
function ensureMutablePeriod(store,owner,roomId,billPeriod){
  const later=store.list('readings',owner).find(r=>r.roomId===roomId&&r.period>billPeriod&&r.confirmed);
  if(later)fail(409,`Kỳ ${later.period} đã chốt. Không thể thay đổi chỉ số kỳ ${billPeriod}. Hãy đối chiếu kỳ sau trước.`);
}
function priorReading(store,owner,roomId,billPeriod){
  const previous=store.list('readings',owner).filter(r=>r.roomId===roomId&&r.period<billPeriod&&r.confirmed).sort((a,b)=>b.period.localeCompare(a.period))[0];
  const contracts=store.list('contracts',owner).filter(c=>c.roomId===roomId&&c.openingReadings);
  const opening=contracts.length&&roomOpening(contracts,store.list('handovers',owner),roomId,billPeriod);
  return opening&&(!previous||opening.date.slice(0,7)>previous.period)?{period:opening.date.slice(0,7),electricNew:opening.electric,waterNew:opening.water}:previous;
}
// Older drafts and initial proposals have revision zero. Never accept an
// unversioned confirmation after somebody has changed the reviewed content.
function checkReviewVersion(row,input,label){
  must((input.expectedVersion??0)===(row.reviewVersion??0),
    label+' đã thay đổi. Hãy tải lại và kiểm tra số liệu mới trước khi xác nhận.',409);
}
function requireReviewedMeters(store,row){
  const settings=store.list('settings',row.ownerId).find(s=>s.propertyId===row.propertyId);
  const rates=utilityRatesForPeriod(settings,row.period);
  const pending=store.list('meterSubmissions',row.ownerId).filter(s=>s.roomId===row.roomId&&
    s.period===row.period&&['processing','pending'].includes(s.status));
  for(const [key,label] of [['electric','điện'],['water','nước']]){
    if(rates[key+'Method']!=='meter')continue;
    must(!pending.some(s=>s.utility===key),'Ảnh '+label+' đang chờ. Hãy xác minh ảnh hoặc yêu cầu chụp lại trước khi chốt kỳ.',409);
    must(!row.reviewedUtilities||row.reviewedUtilities.includes(key)||row.manualUtilities?.includes(key),
      'Chưa xác minh chỉ số '+label+'. Hãy duyệt ảnh hoặc sửa nháp để nhập số cuối kỳ, kể cả khi không sử dụng.',409);
  }
}
function normalize(store,user,collection,input,existing){
  must(fields[collection],'Không thể thay đổi trực tiếp loại dữ liệu này.',403);
  let row={...(defaults[collection]||{}),...existing};
  for(const key of fields[collection].split(' '))if(Object.hasOwn(input,key)){
    if(key==='serviceItems'){must(Array.isArray(input[key])&&input[key].length<=100,'Danh sách dịch vụ không hợp lệ.');row[key]=structuredClone(input[key]);}
    else if(key==='imageFileIds'){must(Array.isArray(input[key])&&input[key].length<=6&&input[key].every(value=>typeof value==='string'),'Thư viện phòng tối đa 6 ảnh.');row[key]=[...new Set(input[key])];row.imageFileId=row[key][0]||'';}
    else if(key==='roomIds'||key==='contractIds'){must(Array.isArray(input[key])&&input[key].length<=200&&input[key].every(value=>typeof value==='string'),'Danh sách liên kết không hợp lệ.');row[key]=[...new Set(input[key])];}
    else if(['rateHistory','meterBreakdown'].includes(key)){must(Array.isArray(input[key])&&input[key].length<=100,'Danh sách lịch sử không hợp lệ.');row[key]=structuredClone(input[key]);}
    else if(numeric.has(key))row[key]=number(input[key],key,{min:['adjustment','serviceFee'].includes(key)?-1e12:0,integer:key!=='area'});
    else if(booleans.has(key))row[key]=input[key]===true||input[key]==='true'||input[key]===1;
    else {must(typeof input[key]==='string'||input[key]===null,`Trường ${key} phải là văn bản.`);row[key]=input[key]===null?'':input[key].trim();must(row[key].length<=20000,`Trường ${key} quá dài.`);}
  }
  row.id=existing?.id||id(collection.slice(0,3));row.ownerId=ownerId(user);
  if(user.role==='tenant'){
    const tenant=tenantFor(store,user);must(tenant&&tenant.status==='active','Tài khoản chưa được liên kết với lượt thuê đang hoạt động.',403);
    row.propertyId=tenant.propertyId;row.roomId=tenant.roomId;row.tenantId=tenant.id;
    if(collection==='vehicles'){row.fee=existing?.fee||0;row.parkingSpot=existing?.parkingSpot||'';row.status=existing?.status||'pending';if(existing&&row.plate!==existing.plate)row.status='pending';}
  }
  for(const key of (required[collection]||'').split(' ').filter(Boolean))must(row[key]!==undefined&&row[key]!==null&&row[key]!=='',`Vui lòng nhập ${key}.`);
  if(collection!=='properties'){
    if(row.roomId){const room=reference(store,user,'rooms',row.roomId);must(!row.propertyId||room.propertyId===row.propertyId,'Phòng không thuộc cơ sở đã chọn.');row.propertyId=room.propertyId;}
    if(row.tenantId){
      let tenant=store.get('tenants',row.tenantId);
      if(!tenant&&collection==='contracts')tenant=store.list('tenants',user.id).find(t=>roomMembers(t).some(m=>m.id===row.tenantId));
      must(tenant&&tenant.ownerId===ownerId(user),'Người thuê không thuộc quyền quản lý.',403);
      must(collection==='contracts'||!row.propertyId||tenant.propertyId===row.propertyId,'Người thuê không thuộc cơ sở đã chọn.');if(row.roomId&&collection!=='contracts')must(tenant.roomId===row.roomId||existing?.roomId===row.roomId,'Người thuê không thuộc phòng đã chọn.');row.propertyId=row.propertyId||tenant.propertyId;}
    if(row.propertyId){const property=reference(store,user,'properties',row.propertyId);must(!property.archived||existing,'Cơ sở đã lưu trữ không nhận dữ liệu mới.');}
    if(row.roomIds?.length)for(const roomId of row.roomIds){const room=reference(store,user,'rooms',roomId);must(room.propertyId===row.propertyId,'Các phòng nhận thông báo phải thuộc cùng cơ sở.');if(row.tenantId)must(reference(store,user,'tenants',row.tenantId).roomId===roomId||row.roomIds.includes(reference(store,user,'tenants',row.tenantId).roomId),'Người thuê không thuộc phạm vi thông báo.');}
  }
  for(const [key,values]of Object.entries(enumFields[collection]||{}))must(values.includes(row[key]),`Giá trị ${key} không hợp lệ.`);
  for(const key of ['startDate','endDate','moveInDate','moveOutDate','dueDate','date','purchaseDate','warrantyDate','estimatedDate','installedAt','removedAt','effectiveFrom'])if(row[key])date(row[key],key);
  if(row.period)period(row.period);
  for(const key of ['fileId','photoFileId','imageFileId','electricPhotoFileId','waterPhotoFileId','evidenceFileId']){
    if(collection==='readings'&&existing?.[key]===row[key]&&existing?.roomId===row.roomId&&existing?.propertyId===row.propertyId)continue;
    checkFile(store,user,row[key],row,collection==='readings'?'meter':'attachment');
  }
  for(const key of ['electricPhotoFileId','waterPhotoFileId'])if(row[key]&&existing?.[key]!==row[key])must(store.fileInfo(row[key])?.type.startsWith('image/'),'Minh chứng công tơ phải là tệp ảnh.');
  for(const fileId of row.imageFileIds||[]){checkFile(store,user,fileId,row);must(store.fileInfo(fileId)?.type.startsWith('image/'),'Thư viện phòng chỉ nhận tệp ảnh.');}
  switch(collection){
    case 'properties':{
      text(row.name,'Tên cơ sở',2,150);text(row.address,'Địa chỉ',3,500);
      const key=row.name.normalize('NFC').toLocaleLowerCase('vi');
      must(!store.list('properties',user.id).some(p=>p.id!==row.id&&p.name.normalize('NFC').toLocaleLowerCase('vi')===key),'Tên cơ sở đã tồn tại trong tài khoản.',409);
      const zones=[...new Set((row.zones||'').split(/\r?\n/).map(v=>v.trim()).filter(Boolean))];
      if(existing&&row.zones!==existing.zones)must(!store.list('rooms',user.id).some(r=>r.propertyId===row.id&&r.zone&&!zones.includes(r.zone)),'Cần cập nhật các phòng đang dùng khu hoặc dãy này.',409);
      row.zones=zones.join('\n');
      if(row.rules&&(!existing||existing.rules!==row.rules)||existing?.rules&&!row.rules)row.ruleVersions=[...(existing?.ruleVersions||[]),...(existing?.rules&&!existing.ruleVersions?.length?[{version:1,content:existing.rules,at:existing.updatedAt}]:[]),{version:(existing?.ruleVersions?.at(-1)?.version||(existing?.rules?1:0))+1,content:row.rules||'',at:now(),actorId:user.id}];
      break;
    }
    case 'rooms':{
      if(existing?.status==='occupied'&&input.status==='maintenance'){
        row.status='occupied';row.maintenanceDuringStay=true;
      }
      if(row.status!=='occupied'&&row.status!=='handover')row.maintenanceDuringStay=false;
      if(existing){
        const changed=row.status!==existing.status||!!row.maintenanceDuringStay!==!!existing.maintenanceDuringStay;
        row.statusReason=changed?text(input.statusReason||'','Lý do đổi trạng thái',0,500):existing.statusReason;
        if(row.status==='archived'&&existing.status!=='archived')
          must(!store.list('contracts',row.ownerId).some(c=>c.roomId===row.id&&c.status==='scheduled'),'Phòng có hợp đồng đã xác nhận chờ hiệu lực. Hãy xử lý hợp đồng đó trước khi ngừng sử dụng phòng.',409);
      }
      if(row.zone)must((store.get('properties',row.propertyId)?.zones||'').split('\n').includes(row.zone),'Khu/dãy không thuộc cơ sở đã chọn.');
      must(/^[\p{L}\p{N}_-]{1,20}$/u.test(row.code),'Mã phòng gồm 1–20 chữ, số, dấu gạch, không có khoảng trắng.');must(row.area>0&&row.capacity>=1&&row.capacity<=30,'Diện tích phải lớn hơn 0; sức chứa từ 1 đến 30.');
      const duplicate=store.list('rooms',row.ownerId).find(r=>r.propertyId===row.propertyId&&r.code.toLowerCase()===row.code.toLowerCase()&&r.id!==row.id);must(!duplicate,'Mã phòng đã tồn tại trong cơ sở này.',409);
      if(existing){must(existing.propertyId===row.propertyId,'Không thể chuyển phòng sang cơ sở khác.');if(['occupied','handover'].includes(existing.status))must(row.status===existing.status,'Hãy hoàn tất hợp đồng và bàn giao trước khi thay đổi trạng thái phòng.');else must(['vacant','maintenance','archived'].includes(row.status),'Trạng thái đang thuê được cập nhật từ hợp đồng.');}
      else must(['vacant','maintenance'].includes(row.status),'Phòng mới chỉ có thể ở trạng thái trống hoặc bảo trì.');break;
    }
    case 'tenants':{
      text(row.name,'Tên người thuê',2,150);
      normalizeHousehold(store,user,row,input,existing);break;
    }
    case 'contracts':
      if(existing)must(existing.status==='draft','Chỉ sửa trực tiếp bản nháp. Hợp đồng đã xác nhận dùng phụ lục.',409);
      if(!existing&&!Object.hasOwn(input,'terms'))row.terms=store.list('settings',row.ownerId).find(s=>s.propertyId===row.propertyId)?.contractTerms||'';
      must(row.startDate<=row.endDate,'Ngày kết thúc phải sau ngày bắt đầu.');
      if(existing)must(row.status===existing.status,'Dùng thao tác hợp đồng để thay đổi trạng thái.');else must(row.status==='draft','Hợp đồng mới phải ở trạng thái nháp.');
      break;
    case 'meters':{
      must(['electric','water'].includes(row.utility),'Loại công tơ không hợp lệ.');text(row.code,'Mã công tơ',2,80);must(row.initialReading>=0,'Chỉ số ban đầu không được âm.');must(['active','replaced'].includes(row.status),'Trạng thái công tơ không hợp lệ.');if(row.status==='active')must(!store.list('meters',row.ownerId).some(item=>item.id!==row.id&&item.roomId===row.roomId&&item.utility===row.utility&&item.status==='active'),'Phòng đã có công tơ đang hoạt động cho loại dịch vụ này.',409);break;
    }
    case 'services':{
      text(row.name,'Tên dịch vụ',2,120);must(row.rate>=0,'Đơn giá dịch vụ không được âm.');if(row.effectiveFrom)date(row.effectiveFrom,'Ngày áp dụng đơn giá');
      for(const roomId of row.roomIds||[]){const linked=reference(store,user,'rooms',roomId);must(linked.propertyId===row.propertyId,'Phòng áp dụng dịch vụ phải thuộc cùng cơ sở.');}
      for(const contractId of row.contractIds||[]){const linked=reference(store,user,'contracts',contractId);must(linked.propertyId===row.propertyId,'Hợp đồng áp dụng dịch vụ phải thuộc cùng cơ sở.');}
      break;
    }
    case 'charges':{
      const room=reference(store,user,'rooms',row.roomId);must(room.propertyId===row.propertyId,'Phòng không thuộc cơ sở.');const tenant=reference(store,user,'tenants',row.tenantId);must(tenant.roomId===row.roomId,'Người thuê không thuộc phòng đã chọn.');must(['charge','deduction'].includes(row.type),'Loại khoản thu/giảm trừ không hợp lệ.');must(row.amount>0,'Số tiền phải lớn hơn 0.');text(row.reason,'Lý do khoản thu/giảm trừ',3,1000);if(row.invoiceId)must(reference(store,user,'invoices',row.invoiceId).roomId===row.roomId,'Hóa đơn không thuộc phòng.');break;
    }
    case 'readings':{
      if(existing){
        ensureMutablePeriod(store,existing.ownerId,existing.roomId,existing.period);
        must(!existing.confirmed,'Kỳ chỉ số đã chốt. Hãy mở khóa và ghi lý do trước khi sửa.',409);
      }
      if(!existing||existing.roomId!==row.roomId||existing.period!==row.period)
        ensureMutablePeriod(store,row.ownerId,row.roomId,row.period);
      must(Array.isArray(row.meterBreakdown||[])&&(row.meterBreakdown||[]).length<=20,'Lịch sử thay công tơ không hợp lệ.');
      if(existing)must(!store.list('invoices',row.ownerId).some(i=>!i.recoveryOf&&i.roomId===row.roomId&&i.period===row.period&&i.status==='issued'),'Chỉ số đã dùng trong hóa đơn phát hành; hãy hủy hóa đơn theo quy trình điều chỉnh trước.',409);
      const previous=priorReading(store,row.ownerId,row.roomId,row.period);
      const replaced=store.list('meters',row.ownerId).filter(m=>m.roomId===row.roomId&&m.status==='replaced'&&String(m.removedAt||'').slice(0,7)===row.period&&m.finalReading!==undefined).sort((a,b)=>String(a.removedAt).localeCompare(String(b.removedAt)));
      const computedSegments=replaced.map(oldMeter=>{const replacement=store.get('meters',oldMeter.replacedBy);const utility=oldMeter.utility,key=utility==='electric'?'electricNew':'waterNew';const followsSamePeriodMeter=replaced.some(candidate=>candidate.id===oldMeter.replacesId);const oldOpening=followsSamePeriodMeter?oldMeter.initialReading:(previous?.[key]??oldMeter.initialReading);return {utility,oldMeterId:oldMeter.id,newMeterId:replacement?.id||'',oldOpening:Number(oldOpening),oldClosing:Number(oldMeter.finalReading),newOpening:Number(replacement?.initialReading??0),effectiveDate:oldMeter.removedAt};});
      row.meterBreakdown=computedSegments.length?computedSegments:(existing?.meterBreakdown||[]);
      must(validMeterIntervals(row),'Chỉ số mới không được nhỏ hơn chỉ số đầu của công tơ hiện tại.');
      if(previous){for(const utility of ['electric','water']){const chain=computedSegments.filter(segment=>segment.utility===utility);const oldValue=row[`${utility}Old`], expected=chain.length?Number(chain.at(-1).newOpening):Number(previous[`${utility}New`]);must(oldValue===expected,chain.length?`Chỉ số đầu kỳ ${utility==='electric'?'điện':'nước'} phải khớp chỉ số ban đầu của công tơ hiện tại.`:'Chỉ số cũ phải khớp chỉ số chốt kỳ trước.');}}
      if(existing&&input.expectedVersion!==undefined)checkReviewVersion(existing,input,'Bản nháp chỉ số');
      row.reviewVersion=existing?(existing.reviewVersion??0)+1:0;
      if(existing?.reviewedUtilities){
        const manual=new Set(existing.manualUtilities||[]);
        for(const key of ['electric','water']){
          if(!existing.reviewedUtilities.includes(key)&&Object.hasOwn(input,key+'New')&&
             input[key+'New']!==''&&input[key+'New']!=null)manual.add(key);
        }
        row.manualUtilities=[...manual].sort();
      }
      if(row.confirmed)requireReviewedMeters(store,row);
      must(!store.list('readings',row.ownerId).some(r=>r.id!==row.id&&r.roomId===row.roomId&&r.period===row.period),'Phòng đã có chỉ số trong kỳ này.',409);break;
    }
    case 'invoices':must(!existing||existing.status==='draft','Hóa đơn đã phát hành không thể sửa trực tiếp.');must(row.status==='draft','Dùng thao tác phát hành/hủy hóa đơn.');break;
    case 'transactions':must(!existing?.source,'Bản ghi tự động từ nghiệp vụ không thể sửa trực tiếp.');must(row.amount>0,'Số tiền phải lớn hơn 0.');break;
    case 'tickets':{if(row.invoiceId){const invoice=reference(store,user,'invoices',row.invoiceId);must(invoice.status==='issued'&&invoice.tenantId===row.tenantId&&invoice.roomId===row.roomId,'Yêu cầu rà soát chỉ được liên kết với hóa đơn đã phát hành của người thuê.');}break;}
    case 'issues':text(row.title,'Tiêu đề',3,150);text(row.description,'Mô tả sự cố',10,5000);must(!existing||existing.status==='new','Yêu cầu đang xử lý cần cập nhật bằng luồng trạng thái.');if(row.assetId){const asset=reference(store,user,'assets',row.assetId);must(asset.roomId===row.roomId,'Thiết bị không thuộc phòng báo sự cố.');}break;
    case 'assets':must(!store.list('assets',row.ownerId).some(a=>a.id!==row.id&&a.propertyId===row.propertyId&&a.code.toLowerCase()===row.code.toLowerCase()),'Mã tài sản đã tồn tại.',409);break;
    case 'handovers':{
      const contract=reference(store,user,'contracts',row.contractId);must(contract.roomId===row.roomId&&contract.tenantId===row.tenantId,'Hợp đồng không khớp phòng/người thuê.');must(!existing||existing.status==='draft','Biên bản đã xác nhận không thể sửa.');
      if(row.type==='move_in')checkMoveIn(store,contract,row);
      break;
    }
    case 'documents':
      if(existing?.contractId&&['active','terminating'].includes(store.get('contracts',existing.contractId)?.status))must(row.contractId===existing.contractId,'Tài liệu đang gắn với hợp đồng hiệu lực.',409);
      if(row.contractId){
        const contract=reference(store,user,'contracts',row.contractId);
        must(contract.propertyId===row.propertyId&&(!row.roomId||contract.roomId===row.roomId)&&(!row.tenantId||contract.tenantId===row.tenantId),'Tài liệu và hợp đồng không cùng phạm vi.');
        row.roomId=contract.roomId;row.tenantId=contract.tenantId;
      }
      if(row.visibility==='tenant')must(row.tenantId||row.roomId,'Tài liệu riêng cần chọn phòng hoặc người thuê.');
      if(existing){row.version=(existing.version||1)+1;row.versions=[...(existing.versions||[]),{version:existing.version,content:existing.content,fileId:existing.fileId,isTemplate:existing.isTemplate,updatedAt:existing.updatedAt}];}break;
    case 'vehicles':{
      const month=today().slice(0,7);
      if(row.status==='active'&&existing?.status!=='active')row.billingFrom=month;
      if(existing?.status==='active'&&row.status==='inactive'){
        row.discontinuedFrom=existing.discontinuedFrom||nextBillingPeriod(today());
        row.status='active';
      }
      const registered=v=>(v.status==='pending'||vehicleAppliesInPeriod(v,month))&&store.get('tenants',v.tenantId)?.status!=='left';
      const plateKey=v=>v.plate.replaceAll(/\W/g,'').toLowerCase();
      must(!registered(row)||!store.list('vehicles',row.ownerId).some(v=>v.id!==row.id&&registered(v)&&plateKey(v)===plateKey(row)),'Biển số xe đã được đăng ký.',409);
      break;
    }
    case 'amenities':must((row.maxMinutes??0)<=1440,'Thời lượng tối đa không vượt 1440 phút.');must(row.capacity>=1&&row.capacity<=100,'Sức chứa tiện ích từ 1 đến 100.');
      if(row.openFrom||row.openUntil)must(clockTime.test(row.openFrom||'')&&clockTime.test(row.openUntil||'')&&row.openFrom<row.openUntil,'Giờ mở cửa cần đủ giờ bắt đầu và kết thúc theo dạng 08:30.');
      break;
    case 'bookings':{
      const amenity=reference(store,user,'amenities',row.amenityId);must(amenity.active,'Tiện ích tạm ngừng nhận đăng ký.');must(!row.propertyId||row.propertyId===amenity.propertyId,'Tiện ích không thuộc cơ sở.');row.propertyId=amenity.propertyId;
      if(user.role==='landlord')must(row.tenantId,'Vui lòng chọn người thuê đăng ký tiện ích.');
      must(clockTime.test(row.startTime)&&clockTime.test(row.endTime)&&row.startTime<row.endTime,'Khoảng thời gian đăng ký không hợp lệ.');
      const inHours=(start,end)=>!amenity.openFrom||start>=amenity.openFrom&&end<=amenity.openUntil;
      must(inHours(row.startTime,row.endTime),`Tiện ích mở cửa từ ${amenity.openFrom} đến ${amenity.openUntil}.`);
      if(user.role==='tenant'){
        const day=today();
        const time=new Date().toLocaleTimeString('en-GB',{timeZone:'Asia/Ho_Chi_Minh',hour:'2-digit',minute:'2-digit'});
        must(row.date>day||row.date===day&&row.startTime>=time,'Vui lòng chọn ngày và giờ chưa qua.');
      }
      const bookings=store.list('bookings',row.ownerId).filter(b=>b.id!==row.id&&b.amenityId===row.amenityId&&b.date===row.date&&b.status==='confirmed');
      must(!bookings.some(b=>b.tenantId===row.tenantId&&b.startTime===row.startTime&&b.endTime===row.endTime),
        'Người thuê đã có lịch cho tiện ích này trong cùng khung giờ. Hãy kiểm tra lịch đã đặt.',409);
      const minutes=t=>Number(t.slice(0,2))*60+Number(t.slice(3));
      const hhmm=m=>String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');
      const duration=minutes(row.endTime)-minutes(row.startTime);
      must(!amenity.maxMinutes||duration<=amenity.maxMinutes,`Mỗi lượt tối đa ${amenity.maxMinutes} phút.`);
      function available(start,end){
        const overlap=bookings.filter(b=>b.startTime<end&&b.endTime>start);
        if(overlap.some(b=>b.tenantId===row.tenantId))return false;
        return [start,...overlap.map(b=>b.startTime).filter(t=>t>=start)].every(t=>overlap.filter(b=>b.startTime<=t&&b.endTime>t).length<amenity.capacity);
      }
      if(!available(row.startTime,row.endTime)){
        const starts=[...new Set([row.endTime,...bookings.map(b=>b.endTime)])].filter(t=>t>row.startTime).sort();
        const next=starts.find(t=>minutes(t)+duration<1440&&inHours(t,hhmm(minutes(t)+duration))&&available(t,hhmm(minutes(t)+duration)));
        const suggestion=next?' Khung giờ còn trống: '+next+'–'+hhmm(minutes(next)+duration)+'.':' Vui lòng chọn ngày khác.';
        const own=bookings.some(b=>b.tenantId===row.tenantId&&b.startTime<row.endTime&&b.endTime>row.startTime);
        must(false,(own?'Người thuê đã có lịch trùng giờ cho tiện ích này.':'Tiện ích đã đủ lượt đăng ký trong thời gian này.')+suggestion,409);
      }
      break;
    }
    case 'settings':
      if (['bankName','bankBin','bankAccount','bankOwner'].some(key=>Object.hasOwn(input,key))) {
        if (!row.bankName && !row.bankAccount && !row.bankOwner && !input.bankBin) row.bankBin='';
        else {
          const bin=bankCode(row.bankName);
          must(bin,'Vui lòng chọn ngân hàng nhận tiền trong danh sách.');
          if(Object.hasOwn(input,'bankBin'))must(input.bankBin===bin,'Mã BIN không khớp ngân hàng nhận tiền.');
          row.bankBin=bin;
          row.bankAccount=(row.bankAccount||'').replace(/\s/g,'');
          must(/^[a-zA-Z0-9]{1,19}$/.test(row.bankAccount),'Số tài khoản chỉ gồm chữ và số, tối đa 19 ký tự.');
          row.bankOwner=text(row.bankOwner,'Tên chủ tài khoản',1,120);
        }
      }
      must(row.billingDay>=1&&row.billingDay<=28,'Ngày thu tiền từ 1 đến 28.');must(row.notificationDays<=30,'Số ngày nhắc trước tối đa 30.');if(!row.effectiveFrom)row.effectiveFrom='0001-01-01';if(!Array.isArray(row.rateHistory))row.rateHistory=[];break;
  }
  return row;
}
// A request ID handles retries. A second form has a different ID, so also
// compare the effective business values against saved (including legacy) rows.
const normalized = value => String(value??'').normalize('NFC').trim().toLowerCase().replace(/\s+/g,' ');
const bankReference = value => normalized(value).replace(/\s/g,'');
function paymentReference(store,owner,reference){
  const ref=String(reference||'').trim();
  must(ref.length<=200,'Mã tham chiếu dài quá 200 ký tự.');
  if(ref){
    const rows=store.referencedPayments?.(owner)??store.list('payments',owner);
    must(!rows.some(p=>p.method==='transfer'&&bankReference(p.reference)===bankReference(ref)),
      'Mã tham chiếu chuyển khoản đã được ghi nhận. Hãy đối chiếu biên nhận thay vì ghi thêm.',409);
  }
  return ref;
}
function checkFinancialDuplicate(store,user,collection,row,input){
  const amount=row.operationAmount??row.amount;
  const candidates=store.byAmount?.(collection,user.id,amount)??store.list(collection,user.id);
  const same=(a,b)=>normalized(a)===normalized(b);
  const matches=candidates.filter(other=>{
    if(other.id===row.id||other.ownerId!==user.id||(other.operationAmount??other.amount)!==amount)return false;
    if(collection==='charges'){
      return other.tenantId===row.tenantId&&other.roomId===row.roomId&&other.period===row.period&&
        other.type===row.type&&same(other.reason,row.reason);
    }
    if(other.date!==row.date)return false;
    if(collection==='transactions'){
      return other.propertyId===row.propertyId&&other.type===row.type&&same(other.roomId,row.roomId)&&
        (other.source||same(other.category,row.category));
    }
    if(collection==='deposits')return other.contractId===row.contractId&&other.type===row.type;
    if((other.kind||'receipt')!==row.kind)return false;
    return row.invoiceId ? other.invoiceId===row.invoiceId :
      !other.invoiceId&&other.tenantId===row.tenantId&&other.refundSource==='credit';
  });
  if(!matches.length){
    must(!input.duplicateToken,'Giao dịch đối chiếu đã thay đổi. Vui lòng kiểm tra lại.',409);
    return;
  }
  const intent=Object.keys(input).filter(k=>k!=='duplicateToken').sort().map(k=>[k,input[k]]);
  const ids=matches.map(r=>[r.id,r.updatedAt,r.version]).sort(([a],[b])=>a.localeCompare(b));
  const token=hashToken(JSON.stringify([user.id,collection,amount,row.period??row.date,intent,ids]));
  if(input.duplicateToken===token)return;
  const last=matches.at(-1);
  const label=collection==='charges'?'Khoản phí':collection==='transactions'?'Bút toán':collection==='deposits'?'Giao dịch cọc':
    row.kind==='refund'?'Khoản hoàn tiền':row.kind==='credit_apply'?'Khoản phân bổ':'Khoản thu';
  const warning=new HttpError(409,label+' '+amount.toLocaleString('vi-VN')+' ₫ đã có trong '+(row.period?'kỳ '+row.period:'ngày '+row.date)+'. Kiểm tra mã '+last.id+' trước khi ghi thêm.');
  warning.duplicateToken=token;
  throw warning;
}

// Saved in the same local transaction / D1 batch as the business records.
// Keep only references and a digest. Recheck visibility on every replay.
function writeOnce(store,user,operation,input,collection,write){
  if(input.requestId===undefined)return write();
  const key=text(input.requestId,'Mã thao tác',5,128);
  const owner=ownerId(user);
  const id=hashToken(JSON.stringify([owner,user.id,operation,key]));
  const digest=hashToken(JSON.stringify(Object.keys(input).filter(k=>k!=='duplicateToken').sort().map(k=>[k,input[k]])));
  const receipt=store.get('writeReceipts',id);
  if(receipt){
    must(receipt.digest===digest,'Thao tác này đã được lưu với nội dung khác. Vui lòng tải lại để đối chiếu trước khi tạo mới.',409);
    if(collection)return getRecord(store,user,collection,receipt.recordId);
    const entries=receipt.entryIds.map(key=>getRecord(store,user,'payments',key));
    const invoice=receipt.invoiceId?getRecord(store,user,'invoices',receipt.invoiceId):undefined;
    return {invoice,entries,amount:entries.reduce((sum,row)=>sum+row.amount,0)};
  }
  const result=write();
  const refs=collection?{recordId:result.id}:{entryIds:result.entries.map(row=>row.id),invoiceId:result.invoice?.id};
  store.put('writeReceipts',{id,ownerId:owner,digest,...refs});
  return result;
}

export function createRecord(store,user,collection,input){
  const write=()=>insertRecord(store,user,collection,input);
  if(['bookings','transactions','charges'].includes(collection))return writeOnce(store,user,collection,input,collection,write);
  return write();
}
function insertRecord(store,user,collection,input){
  must(COLLECTIONS.includes(collection),'Không tìm thấy loại dữ liệu.',404);
  must(!immutable.has(collection),'Dùng thao tác nghiệp vụ để tạo bản ghi này.',403);
  must(user.role==='landlord'||tenantCreate.has(collection),'Bạn không có quyền tạo dữ liệu này.',403);
  if(collection==='tickets')must(user.role==='tenant','Chỉ người thuê được tạo yêu cầu hỗ trợ. Chủ trọ tiếp nhận và phản hồi yêu cầu đã gửi.',403);
  if(collection==='handovers'&&input.type==='move_out'){
    const contract=reference(store,user,'contracts',input.contractId);
    if(contract.moveOutId){
      const existing=getRecord(store,user,'handovers',contract.moveOutId);
      must(existing.status==='draft','Biên bản trả phòng đã được xác nhận.',409);
      return updateRecord(store,user,'handovers',existing.id,input);
    }
  }
  const row=normalize(store,user,collection,input);
  if(collection==='handovers')row.assetSnapshot=handoverAssets(store,row.ownerId,row.roomId);
  if(collection==='issues'){
    must(user.role==='tenant','Chỉ người thuê được gửi phiếu sửa chữa.',403);
    const tenant=reference(store,user,'tenants',row.tenantId);
    must(store.list('contracts',row.ownerId).some(c=>c.roomId===row.roomId&&c.tenantId===tenant.id&&c.status==='active'),'Báo sự cố yêu cầu hợp đồng đang hiệu lực.');
    row.submittedCategory=row.category;row.submittedPriority=row.priority;row.submittedBy=user.id;
    if(input.submissionId){
      row.submissionId=text(input.submissionId,'Mã lần gửi',1,128);
      const prior=store.list('issues',row.ownerId).find(i=>i.submittedBy===user.id&&i.submissionId===row.submissionId);
      if(prior){
        const same=['tenantId','propertyId','roomId','title','description','submittedCategory','submittedPriority','assetId','photoFileId','estimatedDate']
          .every(key=>(prior[key]??'')===(row[key]??''));
        must(same,'Phiếu trước đã được lưu. Thay đổi vừa nhập chưa được gửi. Hãy mở phiếu đã lưu để kiểm tra trước khi gửi thêm thông tin.',409);
        return prior;
      }
    }
  }
  if(collection==='tickets' && input.submissionId!==undefined){
    row.submissionId=text(input.submissionId,'Mã lần gửi',1,128);
    row.submittedBy=user.id;
    const prior=store.list('tickets',row.ownerId).find(t=>t.submittedBy===user.id && t.submissionId===row.submissionId);
    if(prior){
      const same=['tenantId','propertyId','roomId','title','body','category','fileId','invoiceId','contractId','requestedDate']
        .every(key=>(prior[key]??'')===(row[key]??''));
      must(same,'Lần gửi này đã được lưu với nội dung khác. Kiểm tra danh sách trước khi tạo phiếu mới.',409);
      return prior;
    }
  }
  if(collection==='tickets'&&['renew','move_out'].includes(row.category)){
    const contract=store.list('contracts',row.ownerId).find(c=>c.tenantId===row.tenantId&&c.roomId===row.roomId&&c.status==='active'&&(!input.contractId||input.contractId===c.id));
    must(contract,'Cần hợp đồng đang hiệu lực để gửi đề nghị.');
    if(input.requestedDate){row.requestedDate=date(input.requestedDate,'Ngày đề nghị');must(row.requestedDate>=today()&&(row.category!=='renew'||row.requestedDate>contract.endDate),'Ngày đề nghị không phù hợp với thời hạn hợp đồng.');}
    row.contractId=contract.id;
    const pending=store.list('tickets',row.ownerId).find(t=>t.tenantId===row.tenantId&&t.roomId===row.roomId&&(!t.contractId||t.contractId===contract.id)&&['renew','move_out'].includes(t.category)&&['open','progress'].includes(t.status));
    if(pending)return pending;
  }
  if(collection==='tickets')row.messages=[{id:id('msg'),authorId:user.id,authorName:user.name,body:row.body,createdAt:now(),...(row.fileId?{fileId:row.fileId}:{})}];
  if(collection==='notifications')row.createdBy=user.id;
  if(collection==='readings'){row.recorderId=user.id;row.recordedAt=now();if(row.confirmed)row.finalizedAt=now();row.history=row.history||[];}
  if(collection==='services'){row.effectiveFrom=row.effectiveFrom||'0001-01-01';row.rateHistory=row.rateHistory||[];}
  if(collection==='invoices')Object.assign(row,calculateInvoice(store,user,{...input,id:undefined}),{status:'draft',paid:0,version:1});
  if(['charges','transactions'].includes(collection))checkFinancialDuplicate(store,user,collection,row,input);
  const saved=store.put(collection,row);if(collection==='invoices')assignInvoiceCharges(store,saved);audit(store,user,'create',collection,saved);
  if(collection==='charges')refreshLinkedDraftCharge(store,saved);
  if(collection==='readings'&&saved.confirmed)syncReadingAlerts(store,user,saved);
  if(collection==='bookings')notify(store,user,saved,'Đã xác nhận đăng ký tiện ích',store.get('amenities',saved.amenityId).name+' · '+saved.date+' '+saved.startTime+' – '+saved.endTime,'general');
  if(collection==='vehicles')notifyVehicleChange(store,user,null,saved);
  if(collection==='tickets'){
    if(saved.contractId)notifyLandlord(store,user,saved,'Đề nghị hợp đồng mới',saved.title,'contract',{ticketId:saved.id});
    else notifyLandlord(store,user,saved,saved.invoiceId?'Yêu cầu rà soát hóa đơn mới':'Yêu cầu hỗ trợ mới','Phòng '+roomCode(store,saved.roomId)+' · '+saved.title,'support',{ticketId:saved.id});
  }
  if(collection==='issues'){
    store.put('notifications',{id:'issue_notice_'+saved.id,ownerId:saved.ownerId,propertyId:saved.propertyId,roomId:saved.roomId,recipientUserId:saved.ownerId,issueId:saved.id,title:'Phiếu sửa chữa mới',body:saved.title,kind:'maintenance',readBy:[]});
  }
  if(collection==='properties')store.put('settings',{id:id('set'),ownerId:user.id,propertyId:saved.id,...defaults.settings});
  return saved;
}
function checkTransactionVersion(row,input){
  // Older clients only know the original version. They may never overwrite a revision.
  must((input.expectedVersion??input.version??1)===(row.version??1),'Bút toán đã thay đổi. Đóng biểu mẫu, tải lại và kiểm tra số tiền trước khi tiếp tục.',409);
}

export function updateRecord(store,user,collection,key,input){
  const existing=getRecord(store,user,collection,key);
  if(collection==='invoices'&&existing.finalInvoice)must(input.finalInvoice!==false&&(!input.roomId||input.roomId===existing.roomId)&&(!input.tenantId||input.tenantId===existing.tenantId),'Không thể tách hóa đơn cuối khỏi lượt thuê.',409);
  if(collection==='invoices'&&existing.settlementId)fail(409,'Hóa đơn phụ được lập theo bảng phân bổ trong hồ sơ quyết toán.');
  must(!immutable.has(collection),'Không thể sửa bản ghi nghiệp vụ đã ghi nhận.',403);
  must(user.role==='landlord'||tenantUpdate.has(collection),'Bạn không có quyền chỉnh sửa dữ liệu này.',403);
  if(collection==='transactions')checkTransactionVersion(existing,input);
  const row=normalize(store,user,collection,input,existing);
  if(['charges','transactions'].includes(collection)&&['amount','roomId','period','date','type','reason','category','propertyId','tenantId'].some(key=>row[key]!==existing[key]))
    checkFinancialDuplicate(store,user,collection,row,input);
  if(collection==='transactions')row.version=(existing.version??1)+1;
  if(collection==='charges')must(!existing.invoiceId,'Điều chỉnh khoản đã lập hóa đơn qua nghiệp vụ hóa đơn.',409);
  if(collection==='contracts'&&existing.status==='draft')row.draftHistory=[...(existing.draftHistory||[]),contractSnapshot(store,existing)];
  if(collection==='services'&&Number(row.rate)!==Number(existing.rate)){const effectiveFrom=input.effectiveFrom||today();date(effectiveFrom,'Ngày áp dụng đơn giá');row.rateHistory=[...(existing.rateHistory||[]),{effectiveFrom:existing.effectiveFrom||'0001-01-01',rate:existing.rate,changedAt:now()}].sort((a,b)=>String(a.effectiveFrom).localeCompare(String(b.effectiveFrom)));row.effectiveFrom=effectiveFrom;}
  if(collection==='settings'&&['bankName','bankBin','bankAccount','bankOwner'].some(k=>row[k]!==existing[k])){
    row.bankHistory=[...(existing.bankHistory||[]),{bankName:existing.bankName,bankBin:existing.bankBin,bankAccount:existing.bankAccount,bankOwner:existing.bankOwner,supersededAt:now(),actorId:user.id}];
  }
  if(collection==='settings'&&Object.keys(defaultUtilityRates).some(key=>Object.hasOwn(input,key)&&row[key] !== (existing[key] ?? defaultUtilityRates[key]))){const effectiveFrom=input.effectiveFrom||today();date(effectiveFrom,'Ngày áp dụng đơn giá');const rateFields=Object.keys(defaultUtilityRates);const prior=Object.fromEntries(rateFields.map(key=>[key,existing[key]??defaults.settings[key]]));row.rateHistory=[...(existing.rateHistory||[]),{effectiveFrom:existing.effectiveFrom||'0001-01-01',...prior}].sort((a,b)=>String(a.effectiveFrom).localeCompare(String(b.effectiveFrom)));row.effectiveFrom=effectiveFrom;}
  if(collection==='handovers'&&existing.inspectionPending&&row.condition?.trim())row.inspectionPending=false;
  if(collection==='invoices')Object.assign(row,calculateInvoice(store,user,invoiceInput(existing,input)),{status:'draft',paid:0});
  if(collection==='properties'&&row.archived&&!existing.archived){
    const contracts=store.list('contracts',user.id).filter(c=>c.propertyId===key&&['active','terminating','scheduled'].includes(c.status));
    if(contracts.length)must(false,'Cần kết thúc các hợp đồng trước khi lưu trữ cơ sở. '+contracts.map(c=>c.id+' (phòng '+(store.get('rooms',c.roomId)?.code||c.roomId)+')').join(', '));
  }
  const saved=store.put(collection,row);if(collection==='invoices')assignInvoiceCharges(store,saved);
  audit(store,user,'update',collection,saved,collection==='rooms'&&saved.statusReason!==existing.statusReason?saved.statusReason:'');
  if(collection==='charges')refreshLinkedDraftCharge(store,saved);
  if(collection==='vehicles')notifyVehicleChange(store,user,existing,saved);
  if(collection==='readings'&&(existing.confirmed||saved.confirmed))syncReadingAlerts(store,user,saved);
  return saved;
}
export function deleteRecord(store,user,collection,key,input={}){
  const row=getRecord(store,user,collection,key);must(user.role==='landlord'||collection==='vehicles','Bạn không có quyền xóa dữ liệu này.',403);
  if(collection==='transactions')checkTransactionVersion(row,input);
  if(collection==='vehicles'){
    if(!row.discontinuedFrom&&row.status!=='inactive'){
      const changes=row.status==='pending'?{status:'inactive'}:{discontinuedFrom:nextBillingPeriod(today())};
      const saved=store.put('vehicles',{...row,...changes});
      audit(store,user,'vehicle-discontinue',collection,saved);notifyVehicleChange(store,user,row,saved);
    }
    return {ok:true};
  }
  must(!['privacyRequests','contracts','invoices','payments','deposits','depositSettlements','readings','meterSubmissions','audits','settings','handovers'].includes(collection),'Bản ghi có lịch sử nghiệp vụ cần được giữ lại.',403);
  if(collection==='documents'&&row.contractId)must(!['active','terminating'].includes(store.get('contracts',row.contractId)?.status),'Tài liệu đang gắn với hợp đồng hiệu lực.',409);
  if(collection==='charges')must(!row.invoiceId,'Khoản phí đã được lập hóa đơn.',409);
  must(!row.source,'Bản ghi tự động không thể xóa trực tiếp.',403);
  if(collection==='properties'){
    must(!store.list('rooms',user.id).some(r=>r.propertyId===key),'Cơ sở có phòng; hãy dùng thao tác lưu trữ.');
    const linked=COLLECTIONS.filter(name=>!['properties','settings','audits'].includes(name)).some(name=>store.list(name,user.id).some(record=>record.propertyId===key));
    const file=store.hasPropertyFile(user.id,key);
    must(!linked&&!file,'Cơ sở có dữ liệu hoặc lịch sử liên quan; hãy dùng thao tác lưu trữ.');
    // A new empty property creates only settings and audit metadata. Remove its
    // configuration with the property, while retaining the audit trail.
    for(const setting of store.list('settings',user.id).filter(record=>record.propertyId===key))store.remove('settings',setting.id);
  }
  if(collection==='rooms'){must(!store.list('contracts',user.id).some(r=>r.roomId===key),'Phòng có lịch sử hợp đồng; hãy chuyển sang ngừng sử dụng.');}
  if(collection==='tenants'){must(!row.userId&&!store.list('contracts',user.id).some(r=>r.tenantId===key),'Người thuê có tài khoản/hợp đồng; hãy giữ hồ sơ và cập nhật trạng thái.');}
  if(collection==='amenities')must(!store.list('bookings',ownerId(user)).some(b=>b.amenityId===key&&b.status==='confirmed'),'Tiện ích đang có lịch đăng ký; hãy tạm ngừng sử dụng.');
  if(collection==='charges')refreshLinkedDraftCharge(store,row,true);
  store.remove(collection,key);audit(store,user,'delete',collection,row);return {ok:true};
}
const roomCode=(store,roomId)=>roomId&&store.get('rooms',roomId)?.code||'đã lưu trữ';
function notify(store,user,row,title,body,kind='general'){
  return store.put('notifications',{id:id('not'),ownerId:ownerId(user),propertyId:row.propertyId,roomId:row.roomId,tenantId:row.tenantId,actorId:user.id,title,body,kind,readBy:[]});
}
export function syncReadingAlerts(store,user,reading,batch){
  const owner=reading.ownerId, room=store.get('rooms',reading.roomId);
  if(!room||room.ownerId!==owner)return;
  const data={rooms:[room],readings:batch?.readings??store.list('readings',owner).filter(item=>item.roomId===room.id),settings:batch?.settings??store.list('settings',owner)};
  const input={roomId:room.id,period:reading.period};
  const alerts=reading.confirmed?analyzeUtilities({data,input}).alerts:[];
  const existing=(batch?.notices??store.list('notifications',owner)).filter(notice=>notice.source==='utility-ai'&&
    (notice.readingId===reading.id||!notice.readingId&&notice.sourceKey?.startsWith('utility:'+room.id+':'+reading.period+':')));
  const keep=new Set();
  const recipients=[{id:owner}];
  if(alerts.length){
    const candidates=batch?batch.tenantsFor(room.id):store.list('tenants',owner).map(tenant=>({tenant}));
    for(const {tenant,contracts} of candidates){
      const account=tenant.userId&&store.account(tenant.userId);
      if(account?.role!=='tenant'||account.tenant_id!==tenant.id)continue;
      const scope=tenancyScope(store,account,contracts);
      if(!visibleInScope(store,account,'readings',reading,scope))continue;
      const permitted=data.readings.filter(item=>visibleInScope(store,account,'readings',item,scope));
      const scoped=analyzeUtilities({data:{...data,readings:permitted},input}).alerts;
      recipients.push({id:account.id,tenantId:tenant.id,alerts:scoped});
    }
  }
  for(const alert of alerts){
    const label=alert.utility==='electric'?'điện':'nước';
    for(const recipient of recipients){
      const previous=existing.find(notice=>notice.sourceKey===alert.id&&(notice.recipientUserId||owner)===recipient.id);
      const permitted=recipient.tenantId?recipient.alerts.find(item=>item.id===alert.id):alert;
      const reason=alert.kind==='invalid'?'Chỉ số cần kiểm tra tính liên tục.':
        'Mức tiêu thụ '+(alert.kind==='spike'?'tăng':'giảm')+' bất thường so với lịch sử phòng.';
      const body=permitted?permitted.explanation+'\n'+permitted.recommendation
        :'Mức '+label+' kỳ '+reading.period+' là '+alert.currentUsage+' '+(alert.utility==='electric'?'kWh':'m³')+'. '+reason+' Vui lòng đối chiếu với chủ trọ.';
      if(previous?.body===body&&previous.recipientUserId===recipient.id){keep.add(previous.id);continue;}
      const notice=store.put('notifications',{id:previous?.id||id('not'),ownerId:owner,propertyId:room.propertyId,roomId:room.id,
        recipientUserId:recipient.id,tenantId:recipient.tenantId,readingId:reading.id,period:reading.period,sourceKey:alert.id,source:'utility-ai',
        title:'Kiểm tra '+label+' phòng '+room.code+' · '+reading.period,body,kind:'general',automatic:true,
        phase:String((previous?.alertRevision||0)+1),alertRevision:(previous?.alertRevision||0)+1,readBy:[],createdAt:previous?.createdAt});
      keep.add(notice.id);
      audit(store,user,'utility-alert-send','notifications',notice,{readingId:reading.id,utility:alert.utility,kind:alert.kind,recipientUserId:recipient.id});
    }
  }
  for(const notice of existing)if(!keep.has(notice.id))store.remove('notifications',notice.id);
}
function heldDeposit(store,user,contractId){return store.list('deposits',ownerId(user)).filter(d=>d.contractId===contractId).reduce((sum,d)=>sum+(d.type==='receipt'?d.amount:-d.amount),0);}
function requireClearedInvoices(store,user,contract,exceptInvoiceId){
  const linked=store.list('invoices',ownerId(user)).filter(invoice=>
    invoice.contractId?invoice.contractId===contract.id:invoice.roomId===contract.roomId&&invoice.tenantId===contract.tenantId);
  const invoices=linked.filter(invoice=>invoice.id!==exceptInvoiceId&&invoice.status!=='cancelled');
  const pendingFees=store.list('charges',ownerId(user)).filter(f=>f.contractId===contract.id&&f.sourceId&&!f.invoiceId);
  must(!pendingFees.length,'Cần đưa phí hư hỏng đang chờ vào hóa đơn cuối trước khi quyết toán.',409);
  const final=invoices.find(i=>i.finalInvoice&&i.status==='issued');
  must(final,'Cần phát hành hóa đơn cuối, kể cả khi số phải thu bằng 0.',409);
  if(contract.agreedEndDate&&final.period!==contract.agreedEndDate.slice(0,7)){
    must(final.period<contract.agreedEndDate.slice(0,7)&&final.checkoutPeriod===contract.agreedEndDate.slice(0,7)&&
      final.remainingChargesConfirmed===true&&final.finalPeriodReason?.trim().length>=5,
      'Kỳ hóa đơn cuối khác tháng trả phòng. Hãy đối chiếu và xác nhận các khoản còn lại trên hóa đơn cuối.',409);
  }
  const unresolved=invoices.filter(invoice=>invoice.status==='draft'||invoice.paid<invoice.total);
  must(!unresolved.length,'Cần phát hành và tất toán hóa đơn trước khi quyết toán: '+unresolved.map(i=>i.id).join(', '),409);
  const ids=new Set(linked.map(invoice=>invoice.id));
  const pending=store.list('payments',ownerId(user)).find(payment=>ids.has(payment.invoiceId)&&payment.kind==='transfer_report'&&payment.status==='pending');
  must(!pending,'Cần đối soát báo chuyển khoản của hóa đơn '+(pending?.invoiceId||'')+' trước khi quyết toán.',409);
}
function requireDamageAllocation(store,contract,deductions){
  const recorded=store.list('handovers',contract.ownerId)
    .filter(h=>h.contractId===contract.id&&h.type==='move_out'&&h.status==='confirmed'&&h.tenantAcceptedAt)
    .flatMap(h=>h.damages||[]);
  for(const item of recorded){
    const assigned=deductions.filter(d=>d.damageId===item.damageId);
    must(assigned.length===1&&(assigned[0].amount>0||assigned[0].waiverReason?.trim().length>=5),
      'Hư hỏng “'+item.label+'” trong biên bản chưa được xử lý. Hãy ghi số tiền hoặc lý do miễn thu.',409);
  }
}
function settlementAllocation(store,user,contract,settlement,input){
  const held=heldDeposit(store,user,contract.id);
  const entries=input.deductions??[];
  must(Array.isArray(entries)&&entries.length<=30,'Tối đa 30 khoản hư hỏng.');
  const assigned=new Set(store.list('charges',user.id).filter(c=>c.tenantId===contract.tenantId&&c.roomId===contract.roomId).flatMap(c=>[c.id,c.damageId,c.sourceId]).filter(Boolean));
  for(const other of store.list('depositSettlements',user.id).filter(s=>s.id!==settlement.id&&s.contractId===contract.id)){
    for(const item of other.deductions||[])if(item.damageId)assigned.add(item.damageId);
  }
  let remaining=held;
  const deductions=entries.map(item=>{
    const damageId=text(item.damageId||item.sourceId||id('damage'),'Mã hư hỏng',1,160);
    must(!assigned.has(damageId)&&!item.chargeId&&!item.invoiceId,'Hư hỏng đã được phân bổ hoặc đã thuộc hóa đơn.',409);
    assigned.add(damageId);
    const label=text(item.label,'Tên hư hỏng',2,120),reason=text(item.reason,'Lý do khấu trừ',3,1000);
    const amount=number(item.amount,'Chi phí hư hỏng'),covered=Math.min(remaining,amount);
    let waiverReason;
    if(amount===0){
      must(store.list('handovers',user.id).some(h=>h.contractId===contract.id&&h.type==='move_out'&&h.tenantAcceptedAt&&
        h.damages?.some(d=>d.damageId===damageId)),'Chỉ miễn thu cho hư hỏng có trong biên bản.',409);
      waiverReason=text(item.waiverReason,'Lý do miễn thu',5,1000);
    }
    remaining-=covered;
    if(item.evidenceFileId)checkFile(store,user,item.evidenceFileId,contract);
    return {...(waiverReason?{waiverReason}:{}),damageId,label,reason,amount,covered,excess:amount-covered,evidenceFileId:item.evidenceFileId||''};
  });
  requireDamageAllocation(store,contract,deductions);
  const excessAmount=deductions.reduce((total,item)=>total+item.excess,0);
  return {deductions,depositHeld:held,deductionTotal:held-remaining,refundAmount:remaining,excessAmount,debt:0,debtApplied:0,remainingDebt:0};
}
function supplementaryDraft(store,user,settlement){
  const prior=settlement.excessInvoiceId?getRecord(store,user,'invoices',settlement.excessInvoiceId):null;
  if(!prior&&!settlement.excessAmount)return null;
  if(prior?.status==='issued')return prior;
  const {items}=supplementaryAmounts(settlement);
  const bill=store.put('invoices',{...prior,id:prior?.id||id('HD'),ownerId:user.id,contractId:settlement.contractId,propertyId:settlement.propertyId,roomId:settlement.roomId,tenantId:settlement.tenantId,settlementId:settlement.id,period:prior?.period||today().slice(0,7),dueDate:prior?.dueDate||today(),status:settlement.excessAmount?'draft':'cancelled',total:settlement.excessAmount,paid:0,version:prior?.version||1,items,serviceItems:[],note:'Hư hỏng trả phòng vượt tiền cọc'});
  audit(store,user,'settlement-allocation','invoices',bill);
  return bill;
}
function supplementaryAmounts(settlement){
  const items=settlement.deductions.filter(item=>item.excess).map(item=>({damageId:item.damageId,name:item.label,quantity:1,rate:item.excess,amount:item.excess,evidenceFileId:item.evidenceFileId}));
  return {items,total:settlement.excessAmount};
}
// Shown while the tenant can still open the documents of this tenancy.
const keepCopies='Khi chủ trọ đóng lượt thuê, tài khoản sẽ tách khỏi nơi ở này. Hãy tải hóa đơn, biên nhận và hợp đồng cần giữ trước đó.';
/** Parking, bookings and repairs awaiting the tenant end together with the tenancy. */
function endTenantServices(store,user,tenantId){
  const own=collection=>store.list(collection,ownerId(user)).filter(row=>row.tenantId===tenantId);
  for(const vehicle of own('vehicles'))if(vehicle.status!=='inactive')store.put('vehicles',{...vehicle,status:'inactive'});
  for(const booking of own('bookings'))if(booking.status==='confirmed'&&booking.date>today())store.put('bookings',{...booking,status:'cancelled'});
  for(const issue of own('issues'))if(issue.status==='resolved')
    store.put('issues',{...issue,status:'closed',history:[...(issue.history||[]),{status:'closed',actorId:user.id,at:now(),reason:'Lượt thuê đã kết thúc'}]});
}
function completeCheckout(store,user,contract){
  must(!store.list('contracts',ownerId(user)).some(other=>other.id!==contract.id&&other.roomId===contract.roomId&&other.status==='active'),'Phòng đã có lượt thuê khác; không thể hoàn tất lại biên bản cũ.',409);
  const saved=store.put('contracts',{...contract,status:'ended',endedAt:now()});
  const room=reference(store,user,'rooms',contract.roomId);store.put('rooms',{...room,status:room.maintenanceDuringStay?'maintenance':'vacant',maintenanceDuringStay:false});
  const tenant=reference(store,user,'tenants',contract.tenantId);store.put('tenants',{...tenant,status:'left',occupantStatus:'left',moveOutDate:today(),memberProfiles:roomMembers(tenant).map(m=>({...m,status:'left',moveOutDate:m.moveOutDate||today()}))});
  endTenantServices(store,user,tenant.id);
  return saved;
}
function handoverAssets(store,owner,roomId){
  return store.list('assets',owner).filter(a=>a.roomId===roomId&&a.status!=='retired')
    .map(({id,code,name,status})=>({id,code,name,status}));
}

function resolveContractRequest(store,user,contract,category,body){
  const pending=store.list('tickets',user.id).filter(t=>t.tenantId===contract.tenantId&&t.roomId===contract.roomId&&
    (t.contractId===contract.id||!t.contractId)&&t.category===category&&['open','progress'].includes(t.status));
  for(const ticket of pending){
    const updated=store.put('tickets',{...ticket,status:'resolved',contractId:contract.id,messages:[...(ticket.messages||[]),{id:id('msg'),authorId:user.id,authorName:user.name,body,createdAt:now()}]});
    audit(store,user,'contract-request-resolve','tickets',updated);
  }
}
function endContract(store,user,contract,input){
  if(contract.status==='terminating'&&contract.moveOutId)return contract;
  must(['active','terminating'].includes(contract.status),'Hợp đồng không ở trạng thái có thể chấm dứt.');
  const agreedEndDate=date(input.endDate,'Ngày trả phòng đã thỏa thuận'),reason=text(input.reason,'Lý do chấm dứt',3,2000);
  must(agreedEndDate>=contract.startDate,'Ngày trả phòng phải từ ngày bắt đầu hợp đồng.');
  const prior=store.list('handovers',user.id).find(h=>h.contractId===contract.id&&h.type==='move_out');
  const handover=prior||store.put('handovers',{...defaults.handovers,id:id('han'),ownerId:user.id,propertyId:contract.propertyId,roomId:contract.roomId,tenantId:contract.tenantId,contractId:contract.id,type:'move_out',date:agreedEndDate,assetSnapshot:handoverAssets(store,user.id,contract.roomId),condition:'',inspectionPending:true});
  const saved=store.put('contracts',{...contract,status:'terminating',terminationRequestedAt:now(),terminationApprovedBy:user.id,agreedEndDate,terminationReason:reason,moveOutId:handover.id});
  notify(store,user,saved,'Đã duyệt chấm dứt hợp đồng','Ngày trả phòng đã thống nhất: '+agreedEndDate,'contract');
  const room=reference(store,user,'rooms',contract.roomId);store.put('rooms',{...room,status:'handover'});
  return saved;
}
/**
 * UC20. A confirmed contract can be withdrawn until its start date. Nobody has
 * moved in, so there is no handover: the room is free again and the deposit is
 * split the way both sides agreed. From the start date on, UC22 applies.
 */
function cancelContract(store,user,contract,input){
  const reason=text(input.reason,'Lý do hủy',3,2000);
  const refund=number(input.refundAmount??0,'Số tiền hoàn cọc'),kept=number(input.keptAmount??0,'Số tiền cọc giữ lại');
  if(contract.status==='cancelled'&&contract.cancelReason===reason&&contract.cancelRefund===refund&&contract.cancelKept===kept)return contract;
  must(contract.status==='scheduled','Chỉ hủy được hợp đồng đang chờ hiệu lực.',409);
  must(contract.startDate>today(),'Đã đến ngày bắt đầu thuê. Hãy kết thúc hợp đồng theo thủ tục trả phòng.',409);
  const held=heldDeposit(store,user,contract.id),vnd=value=>value.toLocaleString('vi-VN')+'đ';
  must(refund+kept===held,held?`Số hoàn và số giữ lại phải cộng đúng ${vnd(held)} tiền cọc đang giữ.`:'Hợp đồng không còn tiền cọc đang giữ.',409);
  const entry={ownerId:user.id,propertyId:contract.propertyId,roomId:contract.roomId,date:today()};
  const note='Hủy hợp đồng trước ngày thuê: '+reason;
  for(const [type,amount] of [['deduction',kept],['refund',refund]])
    if(amount)store.put('deposits',{...entry,id:id('dep'),tenantId:contract.tenantId,contractId:contract.id,type,amount,note});
  if(refund)store.put('transactions',{...entry,id:id('txn'),type:'expense',category:'Hoàn tiền cọc',amount:refund,description:'Hoàn tiền cọc khi hủy hợp đồng '+contract.id,source:'contract_cancellation',sourceId:contract.id});
  const saved=store.put('contracts',{...contract,status:'cancelled',cancelledAt:now(),cancelledBy:user.id,cancelReason:reason,cancelRefund:refund,cancelKept:kept});
  audit(store,user,'contract-cancel','contracts',saved,reason);
  notify(store,user,saved,'Hợp đồng đã hủy trước ngày thuê',`Hợp đồng phòng ${roomCode(store,contract.roomId)} bắt đầu ngày ${contract.startDate} đã được hủy.\nLý do: ${reason}`+
    (held?`\nTiền cọc: hoàn ${vnd(refund)}, giữ lại ${vnd(kept)}.`:''),'contract');
  return saved;
}
export function contractSnapshot(store,contract){
  const {versions,draftHistory,...fields}=contract;
  const property=store.get('properties',contract.propertyId),room=store.get('rooms',contract.roomId),tenant=store.get('tenants',contract.tenantId);
  return {...fields,propertyName:contract.propertyName??property?.name,address:contract.address??property?.address,roomCode:contract.roomCode??room?.code,tenantName:contract.tenantName??tenant?.name};
}
function activateContract(store,user,contract,scheduled=false){
  must(contract.status===(scheduled?'scheduled':'draft'),'Chỉ hợp đồng nháp mới có thể kích hoạt.');
  const room=reference(store,user,'rooms',contract.roomId);must(!room.maintenanceDuringStay&&!['maintenance','archived','handover'].includes(room.status),'Phòng đang bảo trì, chờ bàn giao hoặc ngừng sử dụng.');
  must(!store.get('properties',room.propertyId)?.archived,'Cơ sở đã lưu trữ.',409);
  const booked=store.list('contracts',ownerId(user)).some(c=>c.id!==contract.id&&c.status==='scheduled'&&(c.roomId===room.id||c.tenantId===contract.tenantId)&&c.startDate<=contract.endDate&&c.endDate>=contract.startDate);
  must(!booked,'Khoảng thuê trùng hợp đồng đã xác nhận chờ hiệu lực.',409);
  must(store.get('tenants',contract.tenantId),'Kích hoạt hợp đồng của thành viên qua xác nhận chuyển phòng.',409);
  const current=store.list('contracts',ownerId(user)).some(c=>c.id!==contract.id&&c.roomId===contract.roomId&&c.status==='active');
  must(!current,'Phòng đã có hợp đồng đang hiệu lực. Hợp đồng tương lai cần giữ nháp đến khi lượt thuê hiện tại hoàn tất bàn giao.',409);
  const tenant=reference(store,user,'tenants',contract.tenantId);
  must(!store.list('contracts',ownerId(user)).some(c=>c.id!==contract.id&&c.tenantId===contract.tenantId&&['active','terminating'].includes(c.status)),'Người thuê đang có hợp đồng khác.',409);
  must(1+roomMembers(tenant).filter(m=>m.status!=='left').length<=room.capacity,'Số người chuyển vào vượt sức chứa của phòng.',409);
  if(scheduled)must(contract.endDate>=today(),'Thời hạn của hợp đồng đã qua. Kiểm tra lại trước khi nhận phòng.',409);
  const future=contract.startDate>today();
  notify(store,user,contract,future?'Hợp đồng đã xác nhận, chờ hiệu lực':'Hợp đồng bắt đầu hiệu lực','Ngày bắt đầu thuê: '+contract.startDate,'contract');
  if(future)return store.put('contracts',{...contract,...contractSnapshot(store,contract),status:'scheduled',confirmedAt:now()});
  store.put('rooms',{...room,status:'occupied'});store.put('tenants',{...tenant,propertyId:room.propertyId,roomId:room.id,status:'active',occupantStatus:'active',moveInDate:contract.startDate,moveOutDate:null,memberProfiles:roomMembers(tenant).map(m=>m.status==='left'?m:{...m,status:'active',moveInDate:contract.startDate}),members:roomMembers(tenant).filter(m=>m.status!=='left').map(m=>m.name).join('\n')});
  return store.put('contracts',{...contract,...contractSnapshot(store,contract),status:'active',activatedAt:now()});
}
export function applyDueContracts(store,user){
  const owner=ownerId(user);if(!owner)return;
  const date=today();
  const due=store.dueContracts?.(owner,date)??store.list('contracts',owner).filter(c=>c.status==='scheduled'&&c.startDate<=date);
  for(const contract of due){
    const landlord=store.account(owner);
    try{store.transaction(()=>{const saved=activateContract(store,landlord,contract,true);audit(store,landlord,'contract-effective','contracts',saved);});}
    catch(error){
      if(!(error instanceof HttpError))throw error;
      store.transaction(()=>{
        const draft=store.put('contracts',{...contract,status:'draft',activationIssue:error.message,draftHistory:[...(contract.draftHistory||[]),contractSnapshot(store,contract)]});
        audit(store,landlord,'contract-activation-review','contracts',draft,error.message);
        store.put('notifications',{id:id('not'),ownerId:owner,propertyId:contract.propertyId,recipientUserId:owner,kind:'contract',title:'Hợp đồng cần kiểm tra trước khi nhận phòng',body:error.message,readBy:[]});
        notify(store,landlord,contract,'Lịch nhận phòng cần đối chiếu','Chủ trọ cần kiểm tra lại lịch nhận phòng ngày '+contract.startDate+'.','contract');
      });
    }
  }
}
function validMeterIntervals(reading){
  return ['electric','water'].every(utility=>{
    const segments=(reading.meterBreakdown||[]).filter(part=>part.utility===utility);
    const opening=segments.at(-1)?.newOpening??reading[utility+'Old'];
    return Number(reading[utility+'New'])>=Number(opening)&&segments.every(part=>Number(part.oldClosing)>=Number(part.oldOpening));
  });
}
function assignInvoiceCharges(store,bill){
  const feeIds=new Set((bill.serviceItems||[]).filter(i=>i.serviceId?.startsWith('charge:')).map(i=>i.serviceId.slice(7)));
  for(const fee of store.list('charges',bill.ownerId)){
    if(!feeIds.has(fee.id))continue;
    if(bill.status==='issued')store.put('charges',{...fee,invoiceId:bill.id,finalDraftId:null});
    else if(bill.finalInvoice&&fee.sourceId)store.put('charges',{...fee,finalDraftId:bill.id});
  }
  if(!bill.finalInvoice||!feeIds.size)return;
  for(const draft of store.list('invoices',bill.ownerId).filter(i=>i.id!==bill.id&&i.contractId===bill.contractId&&i.status==='draft')){
    const removed=(draft.serviceItems||[]).filter(i=>i.serviceId?.startsWith('charge:')&&feeIds.has(i.serviceId.slice(7)));
    if(!removed.length)continue;
    const keys=new Set(removed.map(i=>i.serviceId)),amount=removed.reduce((sum,i)=>sum+i.amount,0);
    store.put('invoices',{...draft,items:(draft.items||[]).filter(i=>!keys.has(i.serviceId)),serviceItems:draft.serviceItems.filter(i=>!keys.has(i.serviceId)),total:draft.total-amount,serviceFee:draft.serviceFee-amount});
  }
}
function chargeLine(charge){
  const deduction=charge.type==='deduction', rate=deduction?-charge.amount:charge.amount;
  return {serviceId:'charge:'+charge.id,name:(deduction?'Giảm trừ: ':'Phụ phí: ')+charge.reason,
    quantity:1,rate,amount:rate,unit:'one-time',notes:charge.notes,evidenceFileId:charge.evidenceFileId,sourceId:charge.sourceId};
}
function chargeApplies(charge,bill){
  return charge.roomId===bill.roomId&&charge.tenantId===bill.tenantId&&(!charge.contractId||charge.contractId===bill.contractId)
    &&(!charge.invoiceId||charge.invoiceId===bill.id)&&(!charge.finalDraftId||charge.finalDraftId===bill.id)
    &&(charge.period===bill.period||(bill.finalInvoice===true&&charge.sourceId));
}
function refreshLinkedDraftCharge(store,charge,removed=false){
  const line=chargeLine(charge);
  const drafts=store.list('invoices',charge.ownerId).filter(bill=>bill.status==='draft'&&!bill.settlementId);
  const eligible=removed?[]:drafts.filter(draft=>chargeApplies(charge,draft));
  const target=eligible.find(draft=>draft.finalInvoice)||eligible[0];
  for(const draft of drafts){
    const previous=draft.serviceItems?.find(item=>item.serviceId===line.serviceId);
    const include=draft.id===target?.id;
    if(!previous&&!include)continue;
    const replacement=include?[line]:[];
    const difference=(include?line.amount:0)-(previous?.amount??0);
    const total=draft.total+difference;
    must(Number.isSafeInteger(total)&&total>=0&&total<=1e12,'Khoản thay đổi làm tổng hóa đơn nháp không hợp lệ.',409);
    const replace=items=>previous?items.flatMap(item=>item.serviceId===line.serviceId?replacement:[item]):[...items,line];
    store.put('invoices',{...draft,items:replace(draft.items||[]),serviceItems:replace(draft.serviceItems||[]),serviceFee:(draft.serviceFee??0)+difference,total});
  }
  if(target?.finalInvoice&&charge.sourceId&&!charge.finalDraftId)store.put('charges',{...charge,finalDraftId:target.id});
}
function invoiceServices(store,user,input,room,tenant,contract,billPeriod){
  // After a room transfer both rooms can have a bill for the month. Parking goes on the first one.
  const lease=store.get('contracts',contract.id),rooms=new Set([lease.roomId,...(lease.roomPeriods||[]).map(part=>part.roomId)]);
  const parked=rooms.size<2?new Set():new Set(store.list('invoices',user.id)
    .filter(bill=>bill.id!==input.id&&bill.contractId===lease.id&&bill.roomId!==room.id&&bill.period===billPeriod&&bill.status!=='cancelled')
    .flatMap(bill=>(bill.serviceItems||[]).map(line=>line.serviceId)));
  const vehicles=store.list('vehicles',user.id).filter(vehicle=>vehicle.tenantId===tenant.id&&rooms.has(vehicle.roomId)&&vehicleAppliesInPeriod(vehicle,billPeriod)&&!parked.has('vehicle:'+vehicle.id));
  const original=input.id&&store.get('invoices',input.id);
  const adjustingIssued=original?.status==='issued'&&original.ownerId===user.id&&original.roomId===room.id&&original.tenantId===tenant.id&&original.period===billPeriod;
  const originalIds=new Set(adjustingIssued?(original.serviceItems||[]).map(line=>line.serviceId):[]);
  let list;
  if(Object.hasOwn(input,'serviceItems')){
    must(Array.isArray(input.serviceItems)&&input.serviceItems.length<=100,'Danh sách dịch vụ không hợp lệ.');list=[...input.serviceItems];
    const included=new Set(list.map(item=>item?.serviceId));
    if(!adjustingIssued)list.push(...vehicles.filter(vehicle=>vehicle.fee>0&&!included.has('vehicle:'+vehicle.id)).map(vehicle=>({serviceId:'vehicle:'+vehicle.id,name:'Gửi xe '+vehicle.plate,quantity:1,rate:vehicle.fee,unit:'vehicle'})));
  }else if(input.serviceFee!==undefined){
    const rate=number(input.serviceFee,'Phí dịch vụ');list=rate?[{name:'Dịch vụ',quantity:1,rate}]:[];
  }else{
    const occupants=(tenant.occupantStatus==='left'?0:1)+roomMembers(tenant).filter(m=>m.status!=='left'&&m.status!=='pending').length;
    list=defaultServiceItems(store.list('services',user.id),{propertyId:room.propertyId,roomId:room.id,contractId:contract.id,period:billPeriod,occupants,vehicleCount:vehicles.length});
    list.push(...vehicles.filter(vehicle=>vehicle.fee>0).map(vehicle=>({serviceId:'vehicle:'+vehicle.id,name:'Gửi xe '+vehicle.plate,quantity:1,rate:vehicle.fee,unit:'vehicle'})));
  }
  // Rebuild each linked fee from its source when a draft or issued invoice is reopened.
  list=list.filter(item=>!String(item?.serviceId||'').startsWith('charge:'));
  const billScope={id:input.id,roomId:room.id,tenantId:tenant.id,contractId:contract.id,period:billPeriod,finalInvoice:input.finalInvoice};
  const eligible=charge=>chargeApplies(charge,billScope);
  const charges=store.list('charges',user.id).filter(eligible);
  list.push(...charges.map(chargeLine));
  const seen=new Set();
  return list.map(item=>{
    must(item&&typeof item==='object'&&!Array.isArray(item),'Dòng dịch vụ không hợp lệ.');
    const serviceId=typeof item.serviceId==='string'?item.serviceId:'';
    if(serviceId){
      if(serviceId.startsWith('vehicle:')){
        must(originalIds.has(serviceId)||vehicles.some(vehicle=>vehicle.id===serviceId.slice(8)),'Phương tiện chưa được xác nhận hoặc không thuộc lượt thuê tính phí trong kỳ này.');
      }
      else if(serviceId.startsWith('charge:')){const charge=reference(store,user,'charges',serviceId.slice(7));must(eligible(charge),'Khoản phụ phí/giảm trừ không còn khả dụng.');}
      else if(!originalIds.has(serviceId)){
        const service=reference(store,user,'services',serviceId);
        must(service.propertyId===room.propertyId&&service.active!==false,'Dịch vụ không thuộc cơ sở hoặc đã ngừng áp dụng.');
        must(!service.roomIds?.length||service.roomIds.includes(room.id),'Dịch vụ không được áp dụng cho phòng này.');
        must(!service.contractIds?.length||service.contractIds.includes(contract.id),'Dịch vụ không được áp dụng cho hợp đồng này.');
        must(!service.discontinuedAt||service.discontinuedAt.slice(0,7)>billPeriod,'Dịch vụ đã ngừng áp dụng từ kỳ này.');
        must(serviceRateForPeriod(service,billPeriod)!==null,'Dịch vụ chưa có hiệu lực trong kỳ hóa đơn này.');
      }
    }
    const name=text(item.name,'Tên dịch vụ',1,200),quantity=number(item.quantity??1,'Số lượng dịch vụ',{integer:false}),rate=serviceId.startsWith('charge:')&&Number(item.rate)<0?-number(-Number(item.rate),'Số tiền giảm trừ'):number(item.rate,'Đơn giá dịch vụ');
    must(quantity<=1000000,'Số lượng dịch vụ vượt giới hạn.');
    const key=serviceId||name.toLocaleLowerCase('vi');must(!seen.has(key),'Một dịch vụ hoặc phương tiện chỉ được tính một lần trong hóa đơn.');seen.add(key);
    const amount=Math.round(quantity*rate);must(Number.isSafeInteger(amount)&&amount<=1e12,'Thành tiền dịch vụ vượt giới hạn.');
    return {serviceId:serviceId||undefined,name,quantity,rate,amount,...(serviceId.startsWith('charge:')?{notes:item.notes,evidenceFileId:item.evidenceFileId,sourceId:item.sourceId}:{}),unit:typeof item.unit==='string'?item.unit.slice(0,30):undefined};
  });
}
export function generatePeriodInvoices(store,user,input){
  must(user.role==='landlord','Chỉ chủ trọ được lập hóa đơn.',403);
  const property=reference(store,user,'properties',input.propertyId),billPeriod=period(input.period);
  must(!property.archived,'Cơ sở đã lưu trữ.');
  return {period:billPeriod,results:draftInvoices(store,user,periodContracts(store,user,property.id,billPeriod),billPeriod)};
}
function periodContracts(store,user,propertyId,billPeriod){
  return store.list('contracts',user.id).filter(c=>c.propertyId===propertyId&&c.status==='active'&&(c.currentRoomFrom||c.startDate).slice(0,7)<=billPeriod&&c.endDate.slice(0,7)>=billPeriod);
}
const isPeriodicBill=invoice=>!invoice.settlementId&&!invoice.finalInvoice&&!invoice.recoveryOf;
function draftInvoices(store,user,contracts,billPeriod){
  const results=[],billed=store.list('invoices',user.id).filter(i=>i.period===billPeriod&&i.status!=='cancelled'&&isPeriodicBill(i));
  for(const contract of contracts){
    const prior=billed.find(i=>i.roomId===contract.roomId);
    if(prior){results.push({roomId:contract.roomId,id:prior.id,status:'existing'});continue;}
    try{
      const draft=createRecord(store,user,'invoices',{roomId:contract.roomId,contractId:contract.id,period:billPeriod});
      results.push({roomId:contract.roomId,id:draft.id,status:'created'});
    }catch(error){if(!(error instanceof HttpError))throw error;results.push({roomId:contract.roomId,status:'pending',reason:error.message});}
  }
  return results;
}
/**
 * UC32 on a schedule. From the billing day on, prepare drafts for rooms that have
 * enough data and tell the landlord which rooms do not. Later passes pick those
 * rooms up, and a missed day is made good. A room that already has a bill for the
 * period, even a cancelled one, belongs to the landlord and is left alone.
 */
export function prepareBillingDrafts(store,user){
  const date=today(),thisMonth=date.slice(0,7);
  const lastMonth=new Date(Date.parse(thisMonth+'-01')-86400000).toISOString().slice(0,7);
  const localDay=value=>new Date(value).toLocaleDateString('en-CA',{timeZone:'Asia/Ho_Chi_Minh'});
  for(const config of store.list('settings',user.id)){
    const property=store.get('properties',config.propertyId);
    if(!config.billingDay||!property||property.archived)continue;
    for(const billPeriod of [lastMonth,thisMonth]){
      const key='billing_'+property.id+'_'+billPeriod,existing=store.get('notifications',key);
      const billingDate=billPeriod+'-'+String(config.billingDay).padStart(2,'0');
      // Last month only continues while it still has rooms waiting for data.
      if(date<billingDate||billPeriod===lastMonth&&existing?.phase!=='pending')continue;
      const billed=store.list('invoices',user.id).filter(i=>i.period===billPeriod&&isPeriodicBill(i));
      const due=periodContracts(store,user,property.id,billPeriod).filter(c=>(c.currentRoomFrom||c.startDate)<=billingDate&&
        (!c.createdAt||localDay(c.createdAt)<=billingDate)&&!billed.some(i=>i.roomId===c.roomId&&(i.status!=='cancelled'||i.tenantId===c.tenantId)));
      const results=draftInvoices(store,user,due,billPeriod),pending=results.filter(r=>r.status==='pending');
      const draftedRoomIds=[...new Set([...(existing?.draftedRoomIds||[]),...results.filter(r=>r.status==='created').map(r=>r.roomId)])];
      if(!existing&&!draftedRoomIds.length&&!pending.length)continue;
      const phase=pending.length?'pending':'ready',shown=pending.slice(0,20);
      const body=[draftedRoomIds.length?`${property.name}: đã lập ${draftedRoomIds.length} hóa đơn nháp kỳ ${billPeriod}. Hãy kiểm tra trước khi phát hành.`
          :`${property.name}: chưa lập hóa đơn nháp tự động nào cho kỳ ${billPeriod}.`,
        ...(pending.length?[`Còn ${pending.length} phòng chưa lập được:`,...shown.map(r=>`• Phòng ${roomCode(store,r.roomId)}: ${r.reason}`),
          ...(pending.length>shown.length?[`• và ${pending.length-shown.length} phòng khác.`]:[]),
          'Khi phòng có đủ chỉ số, Trozy tự lập nháp ở lần kiểm tra kế tiếp. Bạn cũng có thể lập tay trong mục Hóa đơn.']:[])].join('\n');
      if(existing?.phase===phase&&existing.body===body)continue;
      store.put('notifications',{...existing,id:key,ownerId:user.id,propertyId:property.id,recipientUserId:user.id,draftedRoomIds,body,phase,
        title:pending.length?`Còn phòng chưa lập được hóa đơn kỳ ${billPeriod}`:`Đã lập hóa đơn nháp kỳ ${billPeriod}`,
        kind:'invoice',automatic:true,readBy:existing?.phase===phase?existing.readBy:[]});
    }
  }
}
export function calculateInvoice(store,user,input){
  must(user.role==='landlord','Chỉ chủ trọ được lập hóa đơn.',403);
  const room=reference(store,user,'rooms',input.roomId);const billPeriod=period(input.period);
  const monthStart=`${billPeriod}-01`,monthEnd=`${billPeriod}-31`;
  const applicable=store.list('contracts',user.id).flatMap(c=>{
    if(c.roomId===room.id&&(c.currentRoomFrom||c.startDate)<=monthEnd)return [c];
    const historical=(c.roomPeriods||[]).find(p=>p.roomId===room.id&&p.from<=monthEnd&&p.until>monthStart);
    if(!historical)return [];
    const old=(c.versions||[]).find(v=>v.version===historical.version);
    return [{...c,...old,status:c.status,agreedEndDate:c.agreedEndDate,roomId:historical.roomId,propertyId:historical.propertyId}];
  });
  const existing=input.id?store.get('invoices',input.id):null;
  const matching=applicable.filter(c=>(!input.contractId||c.id===input.contractId)&&(!input.tenantId||c.tenantId===input.tenantId)&&c.startDate<=monthEnd);
  const candidates=matching.filter(c=>['active','terminating'].includes(c.status)&&
    (c.endDate>=monthStart||c.agreedEndDate?.slice(0,7)===billPeriod));
  const closedMessage='Hợp đồng đã đóng. Nếu cần thu thêm, hãy mở hóa đơn cuối và chọn Truy thu.';
  must(!existing?.contractId||store.get('contracts',existing.contractId)?.status!=='ended',closedMessage,409);
  must(candidates.length||!matching.some(c=>c.status==='ended'),closedMessage,409);
  const contract=candidates.filter(c=>!afterCheckout(c,billPeriod)||
    (existing?.status==='issued'&&existing.contractId===c.id&&existing.period===billPeriod))
    .sort((a,b)=>Number(b.status==='active')-Number(a.status==='active'))[0];
  must(contract||!candidates.length,'Kỳ hóa đơn sau tháng trả phòng đã thỏa thuận. Hãy chọn lại kỳ hoặc lượt thuê.',409);
  must(contract,'Phòng chưa có hợp đồng phù hợp với kỳ hóa đơn.');
  const checkoutPeriod=contract.agreedEndDate?.slice(0,7);
  const final=store.list('invoices',user.id).find(i=>i.finalInvoice&&i.contractId===contract.id&&i.status!=='cancelled');
  const exception=input.finalInvoice===true&&checkoutPeriod&&billPeriod!==checkoutPeriod;
  let finalPeriodReason;
  if(input.finalInvoice===true){
    if(exception){
      finalPeriodReason=text(input.finalPeriodReason,'Lý do lập hóa đơn cuối khác tháng trả phòng',5,1000);
      must(input.remainingChargesConfirmed===true,'Hãy xem lại và xác nhận đã đối chiếu toàn bộ khoản còn lại đến ngày trả phòng.',409);
      if(existing?.checkoutPeriod&&existing.checkoutPeriod!==checkoutPeriod)
        must(input.reviewedCheckoutPeriod===checkoutPeriod,'Ngày trả phòng đã đổi. Hãy xác nhận lại tháng trả phòng.',409);
    }
    must(contract.status==='terminating','Hợp đồng chưa làm thủ tục trả phòng.',409);
    must(store.list('handovers',user.id).some(h=>h.contractId===contract.id&&h.type==='move_out'&&h.status==='confirmed'&&h.tenantAcceptedAt),'Cần hai bên xác nhận bàn giao trước khi lập hóa đơn cuối.',409);
    must(input.rent!==null&&input.rent!==undefined&&input.rent!=='','Nhập tiền thuê cuối cùng đã thỏa thuận.');
    must(!final||final.id===input.id,'Lượt thuê đã có hóa đơn cuối.',409);
  }else if(final&&final.period<=billPeriod&&existing?.status!=='issued'){
    fail(409,`Lượt thuê đã có hóa đơn cuối kỳ ${final.period}. Không lập thêm hóa đơn thường từ kỳ này. Hãy kiểm tra hóa đơn ${final.id}.`);
  }
  const storedConfig=store.list('settings',user.id).find(s=>s.propertyId===room.propertyId)||defaults.settings;
  const config={...defaults.settings,...storedConfig,...utilityRatesForPeriod(storedConfig,billPeriod)};
  const reading=store.list('readings',user.id).find(r=>r.roomId===room.id&&r.period===billPeriod);
  const previous=priorReading(store,user.id,room.id,billPeriod);
  const {electricMethod,waterMethod}=config;
  if(electricMethod==='meter'||waterMethod==='meter')must(reading?.confirmed===true,'Cần chốt chỉ số điện/nước trước khi lập hóa đơn cho phương thức tính theo công tơ.');
  // Read-only in the invoice editor. Reject stale drafts and forged readings at every write path.
  for(const utility of ['electric','water']){
    if(config[utility+'Method']!=='meter')continue;
    const rateKey=utility+'Rate';
    if(existing?.status!=='issued')must(input[rateKey]==null||number(input[rateKey],'Đơn giá')===config[rateKey],
      'Đơn giá điện nước đã thay đổi. Hãy dùng đơn giá đã cấu hình cho kỳ này.',409);
    for(const suffix of ['Old','New']){
      const key=utility+suffix;
      must(input[key]==null||number(input[key],'Chỉ số')===reading[key],
        'Chỉ số điện nước khác số đã chốt. Mở lại hóa đơn để đối chiếu với kỳ hiện tại.',existing?409:400);
    }
  }
  const tenant=reference(store,user,'tenants',contract.tenantId);
  const occupants=(tenant.occupantStatus==='left'?0:1)+roomMembers(tenant).filter(m=>m.status!=='left'&&m.status!=='pending').length;
  const previouslyIssued=input.finalInvoice===true?store.list('invoices',user.id).find(i=>i.id!==input.id&&!i.finalInvoice&&!i.settlementId&&!i.recoveryOf&&(!i.contractId||i.contractId===contract.id)&&i.roomId===room.id&&i.tenantId===contract.tenantId&&i.period===billPeriod&&i.status==='issued'):null;
  let serviceItems=invoiceServices(store,user,input,room,tenant,contract,billPeriod);
  const finalServiceBasis=previouslyIssued?serviceItems:undefined;
  if(previouslyIssued){
    const priorServices=previouslyIssued.serviceItems||[];
    serviceItems=serviceItems.flatMap(item=>{
      const prior=priorServices.find(i=>item.serviceId?i.serviceId===item.serviceId:i.name===item.name);
      if(!prior)return [item];
      const quantity=Math.max(0,item.quantity-prior.quantity);
      return quantity?[{...item,quantity,amount:Math.round(quantity*item.rate)}]:[];
    });
  }
  const rentForPeriod=periodRent(contract,billPeriod);
  const review=input.finalInvoice===true?null:draftRentReview(contract,billPeriod,existing,input.rent);
  must(!review||input.reviewedRentBasis===review.basis,
    'Giá thuê đã thay đổi theo phụ lục. Hãy mở lại bản nháp và đối chiếu tiền thuê trước khi tiếp tục.',409);
  must(rentForPeriod!==null||(input.rent!==undefined&&input.rent!==null&&input.rent!==''),'Nhập tiền thuê kỳ lẻ đã được hai bên thỏa thuận.');
  const values={roomId:room.id,propertyId:room.propertyId,tenantId:contract.tenantId,contractId:contract.id,period:billPeriod,dueDate:input.dueDate||`${billPeriod}-${String(config.billingDay||5).padStart(2,'0')}`,rent:input.rent??rentForPeriod,electricOld:reading?.electricOld??previous?.electricNew??0,electricNew:reading?.electricNew??previous?.electricNew??0,waterOld:reading?.waterOld??previous?.waterNew??0,waterNew:reading?.waterNew??previous?.waterNew??0,electricRate:input.electricRate??config.electricRate,waterRate:input.waterRate??config.waterRate,electricMethod:config.electricMethod||'meter',waterMethod:config.waterMethod||'meter',electricQuantity:occupants,waterQuantity:occupants,electricPersonRate:config.electricPersonRate||0,waterPersonRate:config.waterPersonRate||0,electricFixedFee:config.electricFixedFee||0,waterFixedFee:config.waterFixedFee||0,serviceItems,serviceFee:serviceItems.reduce((sum,item)=>sum+item.amount,0),adjustment:input.adjustment??0,note:typeof input.note==='string'?input.note.slice(0,2000):config.invoiceNote||''};
  date(values.dueDate,'Hạn thanh toán');for(const key of ['rent','electricOld','electricNew','waterOld','waterNew','electricRate','waterRate','serviceFee','adjustment'])values[key]=number(values[key],key,{min:['adjustment','serviceFee'].includes(key)?-1e12:0});
  const agreedPeriodRent=previouslyIssued?values.rent:undefined;
  if(previouslyIssued)values.rent=Math.max(0,agreedPeriodRent-(previouslyIssued.rent||0));
  must(validMeterIntervals({...values,meterBreakdown:reading?.meterBreakdown}),'Chỉ số mới không được nhỏ hơn chỉ số đầu của công tơ hiện tại.');
  if(previous){for(const utility of ['electric','water']){const hasReplacement=(reading?.meterBreakdown||[]).some(segment=>segment.utility===utility);if(!hasReplacement)must(values[`${utility}Old`]===previous[`${utility}New`],'Chỉ số cũ phải khớp chỉ số chốt kỳ trước.');}}
  const utilityCharge=(kind)=>{const method=values[`${kind}Method`];if(method==='person')return {quantity:occupants,rate:values[`${kind}PersonRate`],amount:occupants*values[`${kind}PersonRate`],formula:`${occupants} người × ${values[`${kind}PersonRate`]}`};if(method==='fixed')return {quantity:1,rate:values[`${kind}FixedFee`],amount:values[`${kind}FixedFee`],formula:'Phí cố định'};const segments=(reading?.meterBreakdown||[]).filter(segment=>segment.utility===kind);const priorUsage=segments.reduce((sum,segment)=>sum+Math.max(0,Number(segment.oldClosing||0)-Number(segment.oldOpening||0)),0);const currentUsage=segments.length?Math.max(0,values[`${kind}New`]-Number(segments.at(-1).newOpening||0)):Math.max(0,values[`${kind}New`]-values[`${kind}Old`]);const quantity=priorUsage+currentUsage;return {quantity,rate:values[`${kind}Rate`],amount:quantity*values[`${kind}Rate`],formula:segments.length?`Cộng dồn ${segments.length} công tơ: phần trước thay ${priorUsage} + công tơ hiện tại ${currentUsage}`:'Chỉ số công tơ'};};
  function remainingUtility(kind,name){
    const line=utilityCharge(kind);
    if(!previouslyIssued)return line;
    const prior=previouslyIssued.items?.find(i=>i.name===name);
    const billed=prior?.quantity??(previouslyIssued[kind+'Method']==='fixed'?1:previouslyIssued[kind+'Method']==='person'?previouslyIssued[kind+'Quantity']:previouslyIssued[kind+'New']-previouslyIssued[kind+'Old']);
    const quantity=Math.max(0,line.quantity-(Number(billed)||0));
    return {...line,quantity,amount:Math.round(quantity*line.rate),formula:line.formula+' · trừ lượng đã lập trong '+previouslyIssued.id};
  }
  const electric=remainingUtility('electric','Điện'),water=remainingUtility('water','Nước');
  const items=[{name:'Tiền phòng',quantity:1,rate:values.rent,amount:values.rent},{name:'Điện',...electric,unit:values.electricMethod},{name:'Nước',...water,unit:values.waterMethod},...serviceItems];
  if(values.adjustment)items.push({name:'Điều chỉnh',quantity:1,rate:values.adjustment,amount:values.adjustment});
  const total=items.reduce((sum,item)=>sum+item.amount,0);must(Number.isSafeInteger(total)&&total>=0&&total<=1e12,'Tổng hóa đơn phải là số tiền không âm hợp lệ.');
  return {...values,items,total,paid:0,finalInvoice:input.finalInvoice===true,earlierInvoiceId:previouslyIssued?.id,
    agreedPeriodRent,finalServiceBasis,roomCode:existing?.roomCode||room.code,
    checkoutPeriod:input.finalInvoice===true?checkoutPeriod:undefined,finalPeriodReason,remainingChargesConfirmed:!!exception,
    rentBasis:rentBasis(contract,billPeriod)};
}
// Bind the review to both the displayed calculation and the version of the draft read.
function invoiceReview(existing,calculated){
  return hashToken(JSON.stringify([existing,calculated]));
}
function checkInvoiceReview(input,existing,calculated){
  // Direct API issuance can still be performed in one step without a preview.
  if(input.previewToken!==undefined)must(input.previewToken===invoiceReview(existing,calculated),
    'Hóa đơn đã thay đổi. Hãy xem lại các khoản và tổng tiền trước khi xác nhận.',409);
}

// A recovery is a separate receivable. It never reopens a lease or recalculates its settled bill.
function issueRecovery(store,user,input){
  const source=getRecord(store,user,'invoices',input.id);
  must(source.finalInvoice&&source.status==='issued'&&source.contractId,'Chọn hóa đơn cuối đã phát hành.',409);
  const contract=getRecord(store,user,'contracts',source.contractId);
  must(contract.status==='ended'&&contract.tenantId===source.tenantId&&contract.roomId===source.roomId,
    'Chỉ lập phiếu truy thu sau khi đóng hợp đồng.',409);
  must(input.confirmed===true,'Hãy xác nhận đã đối chiếu khoản truy thu.');
  text(input.requestId,'Mã thao tác',5,128);
  const reason=text(input.reason,'Lý do truy thu',5,1000);
  const amount=number(input.amount,'Số tiền truy thu',{min:1});
  const billPeriod=period(input.period);
  const dueDate=date(input.dueDate,'Hạn thanh toán');
  must(dueDate>=today(),'Hạn thanh toán không được trước hôm nay.');
  must(billPeriod>=contract.startDate.slice(0,7)&&billPeriod<=(contract.agreedEndDate||contract.endDate).slice(0,7),
    'Kỳ truy thu phải nằm trong thời gian thuê.');
  const key=hashToken(JSON.stringify([contract.id,billPeriod,amount,reason.normalize('NFC').toLowerCase().replace(/\s+/g,' ')]));
  must(!store.list('invoices',user.id).some(i=>i.recoveryKey===key&&i.status!=='cancelled'),
    'Đã có phiếu truy thu cùng kỳ, lý do và số tiền. Hãy kiểm tra lịch sử.',409);
  const note=`Truy thu kỳ ${billPeriod} sau khi đóng hợp đồng ${contract.id} · Hóa đơn cuối ${source.id}. Lý do: ${reason}`;
  const bill=store.put('invoices',{id:id('TT'),ownerId:user.id,propertyId:source.propertyId,roomId:source.roomId,
    roomCode:source.roomCode||store.get('rooms',source.roomId)?.code,tenantId:source.tenantId,contractId:contract.id,recoveryOf:source.id,recoveryKey:key,recoveryReason:reason,
    issuedBy:user.id,issuedAt:now(),period:billPeriod,dueDate,status:'issued',total:amount,paid:0,version:1,
    items:[{name:'Truy thu sau khi đóng hợp đồng',quantity:1,rate:amount,amount}],serviceItems:[],note});
  audit(store,user,'invoice-recover','invoices',bill,note);
  notify(store,user,bill,'Phiếu truy thu '+bill.id,`${note}. Số tiền ${amount.toLocaleString('vi-VN')} ₫. Hạn thanh toán ${dueDate}.`,'invoice');
  return bill;
}

export function performAction(store,user,name,input){
  const write=()=>runAction(store,user,name,input);
  if(name==='deposit-record'){
    must(user.role==='landlord','Chỉ chủ trọ được ghi nhận cọc.',403);
    return writeOnce(store,user,name,input,'deposits',write);
  }
  if(['payment-record','invoice-issue','invoice-recover','invoice-adjust','deposit-settlement-refund'].includes(name)){
    must(user.role==='landlord','Chỉ chủ trọ được thực hiện thao tác này.',403);
    const collection=name==='payment-record'?'payments':name==='deposit-settlement-refund'?'depositSettlements':'invoices';
    return writeOnce(store,user,name,input,collection,write);
  }
  if(name==='ticket-reply')return writeOnce(store,user,name,input,'tickets',write);
  if(['payment-apply-credit','credit-apply','payment-refund','credit-refund'].includes(name)){
    must(user.role==='landlord','Chỉ chủ trọ được thực hiện thao tác này.',403);
    const operation=name.endsWith('refund')?'refund':'apply-credit';
    return writeOnce(store,user,operation,input,null,write);
  }
  return write();
}
function runAction(store,user,name,input){
  if(name.startsWith('privacy-'))return privacyAction(store,user,name.slice(8),input);
  const ownerActions=['reading-finalize','reading-unlock','contract-activate','contract-renew','contract-end','contract-cancel','tenancy-close','invoice-preview','invoice-draft','invoice-issue','invoice-adjust','invoice-cancel','payment-record','payment-refund','payment-apply-credit','credit-refund','credit-apply','deposit-record','invite-tenant','meter-replace','notification-send','payment-confirm-transfer','payment-reject-transfer','debt-reminder-send','deposit-settlement-create','deposit-settlement-revise','deposit-settlement-refund'];
  if(ownerActions.includes(name))must(user.role==='landlord','Chỉ chủ trọ được thực hiện thao tác này.',403);
  let row,saved;
  switch(name){
    case 'reading-finalize':{
      row=getRecord(store,user,'readings',input.id);must(!row.confirmed,'Kỳ chỉ số đã được chốt.',409);
      ensureMutablePeriod(store,user.id,row.roomId,row.period);
      checkReviewVersion(row,input,'Bản nháp chỉ số');
      requireReviewedMeters(store,row);
      must(!store.list('invoices',user.id).some(invoice=>!invoice.recoveryOf&&invoice.roomId===row.roomId&&invoice.period===row.period&&invoice.status==='issued'),'Kỳ đã có hóa đơn phát hành.',409);
      must(validMeterIntervals(row),'Chỉ số cuối kỳ không được nhỏ hơn đầu kỳ công tơ tương ứng.');
      const history=store.list('readings',user.id).filter(item=>item.roomId===row.roomId&&item.period<row.period&&item.confirmed).sort((a,b)=>b.period.localeCompare(a.period)).slice(0,3);
      const previous=history[0];
      if(previous){for(const utility of ['electric','water']){const segments=(row.meterBreakdown||[]).filter(segment=>segment.utility===utility);if(segments.length)must(Number(segments[0].oldOpening)===Number(previous[`${utility}New`]),'Chỉ số mở đầu của công tơ cũ phải khớp số chốt kỳ gần nhất.');else must(row[`${utility}Old`]===previous[`${utility}New`],'Chỉ số đầu kỳ phải khớp số chốt kỳ gần nhất.');}}
      const settings=store.list('settings',user.id).find(item=>item.propertyId===row.propertyId)||defaults.settings,threshold=Number(settings.anomalyThreshold??50);
      const average=utility=>history.length?history.reduce((sum,item)=>sum+meterConsumption(item,utility),0)/history.length:0;
      const electricUsage=meterConsumption(row,'electric'),waterUsage=meterConsumption(row,'water'),electricAverage=average('electric'),waterAverage=average('water');
      const abnormal=(electricAverage>0&&electricUsage>electricAverage*(1+threshold/100))||(waterAverage>0&&waterUsage>waterAverage*(1+threshold/100));
      must(!abnormal||input.confirmAnomaly===true,'Mức tiêu thụ có dấu hiệu bất thường. Vui lòng xác nhận đã kiểm tra trước khi chốt kỳ.',409);
      const meterBreakdown=(row.meterBreakdown||[]).map(segment=>({...segment,...(segment.utility==='electric'?{finalReading:row.electricNew}:{finalReading:row.waterNew})}));
      saved=store.put('readings',{...row,confirmed:true,recorderId:user.id,recordedAt:row.recordedAt||now(),finalizedAt:now(),anomaly:abnormal?{electricUsage,waterUsage,electricAverage,waterAverage,threshold,checkedBy:user.id,checkedAt:now()}:null,meterBreakdown});
      syncReadingAlerts(store,user,saved);
      audit(store,user,name,'readings',saved,abnormal?'Đã xác nhận cảnh báo biến động tiêu thụ.':'');return saved;
    }
    case 'reading-unlock':{
      row=getRecord(store,user,'readings',input.id);ensureMutablePeriod(store,user.id,row.roomId,row.period);must(row.confirmed,'Kỳ chỉ số chưa được chốt.');must(!store.list('invoices',user.id).some(invoice=>!invoice.recoveryOf&&invoice.roomId===row.roomId&&invoice.period===row.period&&invoice.status==='issued'),'Hóa đơn đã phát hành; cần tạo hóa đơn điều chỉnh thay vì mở khóa chỉ số.',409);
      const reason=text(input.reason,'Lý do mở khóa',5,1000),snapshot=Object.fromEntries(['period','electricOld','electricNew','waterOld','waterNew','photoFileId','electricPhotoFileId','waterPhotoFileId','meterBreakdown','recorderId','recordedAt','finalizedAt'].map(key=>[key,row[key]]));
      saved=store.put('readings',{...row,reviewVersion:(row.reviewVersion??0)+1,confirmed:false,unlockReason:reason,unlockedAt:now(),unlockedBy:user.id,history:[...(row.history||[]),{...snapshot,reason,editedBy:user.id,editedAt:now()}]});syncReadingAlerts(store,user,saved);audit(store,user,name,'readings',saved,reason);return saved;
    }
    case 'contract-activate':row=getRecord(store,user,'contracts',input.id);saved=activateContract(store,user,row);audit(store,user,name,'contracts',saved);return saved;
    case 'contract-renew':{
      row=getRecord(store,user,'contracts',input.id);must(row.status==='active','Chỉ gia hạn hợp đồng đang hiệu lực.');date(input.endDate,'Ngày kết thúc');must(input.endDate>=row.endDate,'Phụ lục không được rút ngắn thời hạn thuê.');
      const effectiveDate=date(input.effectiveDate||today(),'Ngày hiệu lực');
      const rent=input.rent===undefined?row.rent:number(input.rent,'Giá thuê');
      const terms=input.terms===undefined||input.terms===row.terms?row.terms:text(input.terms,'Điều khoản',1,20000);
      must(input.endDate>row.endDate||rent!==row.rent||terms!==row.terms,'Phụ lục cần có thay đổi.');
      must(effectiveDate>=row.startDate&&effectiveDate<=input.endDate&&effectiveDate>=(row.addenda?.at(-1)?.effectiveDate||row.startDate),'Ngày hiệu lực phải nằm trong hợp đồng và từ phụ lục gần nhất.');
      const addendum={effectiveDate,rent,terms,previousRent:row.rent,previousTerms:row.terms||'',version:row.version+1};
      must(!store.list('contracts',user.id).some(c=>c.id!==row.id&&(c.roomId===row.roomId||c.tenantId===row.tenantId)&&['active','scheduled'].includes(c.status)&&c.startDate<=input.endDate&&c.endDate>=row.startDate),'Khoảng gia hạn chồng lấn hợp đồng khác.',409);
      saved=store.put('contracts',{...row,endDate:input.endDate,rent,terms,addenda:[...(row.addenda||[]),addendum],version:row.version+1,acceptedAt:null,acceptedBy:null,acceptedVersion:null,versions:[...(row.versions||[]),contractSnapshot(store,row)]});audit(store,user,name,'contracts',saved);resolveContractRequest(store,user,saved,'renew','Đã gia hạn hợp đồng đến '+saved.endDate);notify(store,user,saved,'Hợp đồng đã được gia hạn',`Thời hạn mới đến ${input.endDate}.`,'contract');return saved;
    }
    case 'contract-end':row=getRecord(store,user,'contracts',input.id);if(row.status==='terminating'&&row.moveOutId)return row;saved=endContract(store,user,row,input);resolveContractRequest(store,user,saved,'move_out','Đã duyệt đề nghị trả phòng và mở hồ sơ bàn giao.');audit(store,user,name,'contracts',saved);return saved;
    case 'contract-cancel':return cancelContract(store,user,getRecord(store,user,'contracts',input.id),input);
    case 'contract-accept':{
      row=getRecord(store,user,'contracts',input.id);must(user.role==='tenant'&&row.tenantId===user.tenant_id,'Chỉ người thuê liên kết được xác nhận hợp đồng.',403);
      must(row.status==='active','Hợp đồng chưa có hiệu lực.');
      must(input.version===(row.version||1),'Hợp đồng đã đổi phiên bản. Vui lòng mở lại để kiểm tra.',409);
      if(row.acceptedAt&&row.acceptedVersion===input.version&&row.acceptedBy===user.id)return row;
      saved=store.put('contracts',{...row,acceptedAt:now(),acceptedBy:user.id,acceptedVersion:input.version});
      audit(store,user,name,'contracts',saved);
      store.put('notifications',{id:id('not'),ownerId:row.ownerId,propertyId:row.propertyId,roomId:row.roomId,recipientUserId:row.ownerId,title:'Người thuê đã xác nhận hợp đồng',body:'Hợp đồng '+row.id+' · phiên bản '+input.version,kind:'contract',readBy:[]});return saved;
    }
    case 'invoice-generate-period':return generatePeriodInvoices(store,user,input);
    case 'invoice-recover':return issueRecovery(store,user,input);
    case 'invoice-preview':{
      const existing=input.id?getRecord(store,user,'invoices',input.id):null;
      const calculated=existing?.settlementId
        ? {...existing,...supplementaryAmounts(getRecord(store,user,'depositSettlements',existing.settlementId)),dueDate:input.dueDate||existing.dueDate}
        : calculateInvoice(store,user,existing?invoiceInput(existing,input):input);
      return {...calculated,previewToken:invoiceReview(existing,calculated)};
    }
    case 'invoice-draft':return input.id?updateRecord(store,user,'invoices',input.id,{...input,status:'draft'}):createRecord(store,user,'invoices',{...input,status:'draft'});
    case 'invoice-issue':{
      const draft=input.id?getRecord(store,user,'invoices',input.id):null;if(draft)must(draft.status==='draft','Hóa đơn đã phát hành.');
      if(draft?.settlementId){
        const settlement=getRecord(store,user,'depositSettlements',draft.settlementId);
        must(settlement.status==='accepted'&&settlement.excessInvoiceId===draft.id&&settlement.excessAmount>0,'Cần người thuê xác nhận phương án vượt cọc.',409);
        const dueDate=input.dueDate||draft.dueDate;date(dueDate,'Hạn thanh toán');
        const calculated={...draft,...supplementaryAmounts(settlement),dueDate};
        checkInvoiceReview(input,draft,calculated);
        saved=store.put('invoices',{...calculated,status:'issued',issuedAt:now()});
        audit(store,user,name,'invoices',saved);notify(store,user,saved,'Hóa đơn hư hỏng vượt cọc',saved.note,'invoice');return saved;
      }
      const calculated=calculateInvoice(store,user,draft?invoiceInput(draft,input):input);
      checkInvoiceReview(input,draft,calculated);
      must(!store.list('invoices',user.id).some(i=>!calculated.finalInvoice&&!i.finalInvoice&&!i.settlementId&&!i.recoveryOf&&i.id!==draft?.id&&i.roomId===calculated.roomId&&i.period===calculated.period&&i.status!=='cancelled'),'Phòng đã có hóa đơn trong kỳ này.',409);
      saved=store.put('invoices',{...draft,...calculated,id:draft?.id||id('HD'),ownerId:user.id,status:'issued',issuedAt:now(),paid:0,version:draft?.version||1});
      const existing=store.list('readings',user.id).find(r=>r.roomId===saved.roomId&&r.period===saved.period);
      // A fixed/per-person invoice does not require or manufacture meter readings.
      // Meter-based invoices are already guarded by calculateInvoice requiring a finalized reading.
      if(existing?.confirmed!==true&&(saved.electricMethod==='meter'||saved.waterMethod==='meter'))fail(409,'Chỉ số điện/nước cần được chốt trước khi phát hành hóa đơn.');
      assignInvoiceCharges(store,saved);
      audit(store,user,name,'invoices',saved);notify(store,user,saved,`Hóa đơn kỳ ${saved.period}`,saved.total?`Hóa đơn ${saved.id} đã phát hành. Hạn thanh toán ${saved.dueDate}.`:`Hóa đơn ${saved.id} đã tất toán, không phải thu.`,'invoice');return saved;
    }
    case 'invoice-adjust':{
      row=getRecord(store,user,'invoices',input.id);must(row.status==='issued','Chỉ điều chỉnh hóa đơn đã phát hành.');checkPaymentIdentity(store,row);const reason=text(input.reason,'Lý do điều chỉnh',5,2000);
      must(!input.roomId||input.roomId===row.roomId,'Không chuyển hóa đơn sang phòng khác.');must(!input.period||input.period===row.period,'Không chuyển hóa đơn sang kỳ khác.');
      let calculated;
      if(row.settlementId){
        const settlement=getRecord(store,user,'depositSettlements',row.settlementId);
        must(settlement.status==='accepted','Cần người thuê xác nhận phương án điều chỉnh.',409);
        calculated={...row,...supplementaryAmounts(settlement)};
      }else calculated=calculateInvoice(store,user,invoiceInput(row,input));
      checkInvoiceReview(input,row,calculated);
      must(calculated.tenantId===row.tenantId,'Không chuyển hóa đơn sang người thuê khác.');
      const paid=Math.min(row.paid,calculated.total);
      const snapshot=Object.fromEntries(['period','dueDate','agreedPeriodRent','earlierInvoiceId','checkoutPeriod','finalPeriodReason','remainingChargesConfirmed','rent','electricOld','electricNew','waterOld','waterNew','electricRate','waterRate','serviceItems','serviceFee','adjustment','note','items','total','paid','version'].map(key=>[key,row[key]]));
      const version=(row.version||1)+1;
      for(const item of calculated.serviceItems||[])if(item.serviceId?.startsWith('charge:')){const charge=store.get('charges',item.serviceId.slice(7));if(charge)store.put('charges',{...charge,invoiceId:row.id});}
      if(row.paid>paid){
        const excess=row.paid-paid;
        const credit=store.put('payments',{id:id('pay'),ownerId:user.id,propertyId:row.propertyId,roomId:row.roomId,tenantId:row.tenantId,invoiceId:row.id,invoiceVersion:version,kind:'invoice_credit',method:'credit',amount:excess,appliedAmount:-excess,creditAmount:excess,date:today(),note:reason});
        audit(store,user,name,'payments',credit,reason);
      }
      saved=store.put('invoices',{...row,...calculated,paid,version,adjustedAt:now(),adjustmentReason:reason,versions:[...(row.versions||[]),{...snapshot,version:row.version||1,reason,changedBy:user.name,changedAt:now()}],adjustmentHistory:[...(row.adjustmentHistory||[]),{version,reason,oldTotal:row.total,newTotal:calculated.total,actorId:user.id,actorName:user.name,createdAt:now()}]});
      assignInvoiceCharges(store,saved);checkPaymentIdentity(store,saved);assertCredits(store,user.id);audit(store,user,name,'invoices',saved,reason);notify(store,user,saved,'Hóa đơn đã được điều chỉnh','Hóa đơn '+saved.id+' phiên bản '+version+'. Lý do: '+reason,'invoice');return saved;
    }
    case 'invoice-cancel':{
      row=getRecord(store,user,'invoices',input.id);must(!row.finalInvoice||store.get('contracts',row.contractId)?.status!=='ended','Không thể hủy hóa đơn cuối của hợp đồng đã đóng.',409);must(!row.settlementId,'Thay đổi hóa đơn phụ qua hồ sơ quyết toán.',409);must(row.status!=='cancelled','Hóa đơn đã hủy.');must(row.paid===0,'Hóa đơn đã thu tiền không thể hủy.');
      must(!store.list('payments',user.id).some(p=>p.invoiceId===row.id&&p.kind==='transfer_report'&&p.status==='pending'),
        'Hóa đơn có báo chuyển khoản đang chờ. Hãy đối soát tại mục Thanh toán trước khi hủy.',409);
      const reason=text(input.reason,'Lý do hủy',5,1000);saved=store.put('invoices',{...row,status:'cancelled',cancelReason:reason,cancelledAt:now()});for(const charge of store.list('charges',user.id).filter(item=>item.invoiceId===row.id||item.finalDraftId===row.id))store.put('charges',{...charge,invoiceId:null,finalDraftId:null});audit(store,user,name,'invoices',saved,reason);
      if(row.status==='issued'&&!row.recoveryOf)notify(store,user,saved,'Đã hủy hóa đơn',`Hóa đơn ${saved.id} kỳ ${saved.period} đã hủy, bạn không cần thanh toán hóa đơn này. Lý do: ${reason}`,'invoice');
      if(row.recoveryOf)notify(store,user,saved,'Đã hủy phiếu truy thu',`Phiếu truy thu ${saved.id} kỳ ${saved.period} đã hủy. Lý do: ${reason}`,'invoice');
      return saved;
    }
    case 'payment-report-transfer':{
      must(user.role==='tenant','Chỉ người thuê báo đã chuyển khoản.',403);
      row=getRecord(store,user,'invoices',input.invoiceId);
      must(row.tenantId===user.tenant_id,'Hóa đơn không thuộc lượt thuê của bạn.',403);
      const reports=listCandidates(store,user,'payments').filter(item=>item.invoiceId===row.id&&item.tenantId===user.tenant_id);
      const requestId=input.requestId===undefined?null:text(input.requestId,'Mã báo chuyển khoản',5,100);
      const previous=requestId&&reports.find(item=>(item.reportRequestId===requestId||item.reportRetryIds?.includes(requestId))&&item.reportedBy===user.id);
      const sameReport=report=>{
        must((input.amount===undefined||number(input.amount,'Số tiền đã chuyển',{min:1})===(report.reportedAmount??report.amount))&&
          (!input.date||input.date===(report.reportedDate??report.date)),
          'Hóa đơn đã có báo chuyển khoản với thông tin khác. Hãy kiểm tra lại trước khi báo thêm.',409);
      };
      if(previous){sameReport(previous);return previous;}
      const pending=reports.find(item=>item.kind==='transfer_report'&&item.status==='pending');
      if(pending){
        sameReport(pending);
        if(requestId&&pending.reportedBy===user.id)return store.put('payments',{...pending,reportRetryIds:[...(pending.reportRetryIds||[]),requestId]});
        return pending;
      }
      must(row.status==='issued'&&row.paid<row.total,'Hóa đơn không còn công nợ.');
      const amount=number(input.amount??(row.total-row.paid),'Số tiền đã chuyển',{min:1});date(input.date||today(),'Ngày chuyển khoản');
      saved=store.put('payments',{id:id('pay'),ownerId:ownerId(user),propertyId:row.propertyId,roomId:row.roomId,tenantId:row.tenantId,invoiceId:row.id,kind:'transfer_report',status:'pending',amount,appliedAmount:0,creditAmount:0,method:'transfer',date:input.date||today(),note:String(input.note||'').slice(0,1000),reportRequestId:requestId,reportedAt:now(),reportedBy:user.id,reportedDate:input.date||today(),reportedAmount:amount,reportedBalance:row.total-row.paid,reportedVersion:row.version||1});
      const landlord=store.account(user.landlord_id);if(landlord)store.put('notifications',{id:id('not'),ownerId:ownerId(user),propertyId:row.propertyId,roomId:row.roomId,tenantId:row.tenantId,recipientUserId:user.landlord_id,title:'Người thuê báo đã chuyển khoản',body:`Phòng ${roomCode(store,row.roomId)} báo chuyển ${amount.toLocaleString('vi-VN')}đ cho hóa đơn ${row.id}. Vui lòng đối chiếu tài khoản ngân hàng.`,kind:'invoice',readBy:[]});
      audit(store,user,name,'payments',saved);return saved;
    }
    case 'payment-correct':{
      must(user.role==='landlord','Chỉ chủ trọ được điều chỉnh khoản đã thu.',403);
      const receipt=getRecord(store,user,'payments',input.id);
      must((receipt.kind||'receipt')==='receipt','Chỉ điều chỉnh khoản đã thực thu.');
      const invoice=getRecord(store,user,'invoices',receipt.invoiceId);
      const amount=number(input.amount,'Số tiền thực nhận',{min:1}),receivedDate=date(input.date,'Ngày thu');
      const reason=text(input.reason,'Lý do điều chỉnh',5,1000),requestId=text(input.requestId,'Mã xác nhận',5,100);
      const history=receipt.corrections||[],prior=history.find(item=>item.requestId===requestId);
      if(prior){
        must(prior.after.amount===amount&&prior.after.date===receivedDate&&prior.reason===reason,'Mã xác nhận đã dùng cho một điều chỉnh khác.',409);
        return receipt;
      }
      must(invoice.status==='issued'&&history.length===input.expectedRevision&&invoice.total===input.expectedTotal&&invoice.paid===input.expectedPaid,'Chứng từ hoặc hóa đơn đã thay đổi. Hãy xem lại số liệu trước khi xác nhận.',409);
      checkPaymentIdentity(store,invoice);
      const ledger=store.list('transactions',user.id).filter(tx=>tx.source==='payment'&&tx.sourceId===receipt.id);
      must(ledger.length===1,'Không đối chiếu được bút toán gốc của khoản thu.',409);
      if(amount!==receipt.amount||receivedDate!==receipt.date)
        checkFinancialDuplicate(store,user,'payments',{...receipt,kind:'receipt',amount,date:receivedDate},input);
      const otherApplied=invoice.paid-appliedAmount(receipt);
      const delta=amount-receipt.amount;
      const applied=delta>=0?appliedAmount(receipt)+Math.min(delta,invoice.total-invoice.paid):Math.min(amount,appliedAmount(receipt));
      if(applied<appliedAmount(receipt)){
        must(!isSettledBill(store,user,invoice),'Không thể tăng công nợ trên hóa đơn đã quyết toán. Nếu cần thu thêm, hãy lập phiếu truy thu từ hóa đơn cuối sau khi đóng hợp đồng.',409);
      }
      const creditAmount=amount-applied;
      const usedCredit=store.list('payments',user.id).filter(p=>p.creditSourceId===receipt.id).reduce((total,p)=>total-(p.creditAmount||0),0);
      must(creditAmount>=usedCredit&&otherApplied+applied>=0,'Số tiền sửa không đủ cho các khoản đã phân bổ hoặc đã hoàn.',409);
      const after={amount,date:receivedDate,appliedAmount:applied,creditAmount};
      const before={amount:receipt.amount,date:receipt.date,appliedAmount:appliedAmount(receipt),creditAmount:receipt.creditAmount||0};
      saved=store.put('payments',{...receipt,...after,corrections:[...history,{requestId,at:now(),actorId:user.id,reason,before,after}]});
      const updated=store.put('invoices',{...invoice,paid:otherApplied+applied});
      const entry=store.put('transactions',{...ledger[0],amount,date:receivedDate});
      checkPaymentIdentity(store,updated);assertCredits(store,user.id);
      audit(store,user,name,'payments',saved,reason);audit(store,user,name,'transactions',entry,reason);
      if(amount!==receipt.amount||receivedDate!==receipt.date)notify(store,user,invoice,'Khoản đã thu được điều chỉnh',
        `Hóa đơn ${invoice.id}: số tiền chủ trọ đã nhận là ${amount.toLocaleString('vi-VN')} ₫, ngày ${receivedDate}. Còn phải trả ${(updated.total-updated.paid).toLocaleString('vi-VN')} ₫.`,'invoice');
      return saved;
    }
    case 'payment-record':{
      row=getRecord(store,user,'invoices',input.invoiceId);
      const amount=number(input.amount,'Số tiền',{min:1});
      const note=String(input.note||'').slice(0,2000);
      const receiptRequestId=input.requestId===undefined?null:text(input.requestId,'Mã ghi thu',5,100);
      if(receiptRequestId){
        const candidates=store.listForTenant&&row.tenantId?store.listForTenant('payments',user.id,row.tenantId):store.list('payments',user.id);
        const previous=candidates.find(item=>item.invoiceId===row.id&&item.receiptRequestId===receiptRequestId);
        if(previous){
          must(previous.amount===amount&&previous.method===input.method&&(!input.date||previous.date===input.date)&&(previous.note||'')===note,
            'Lần ghi thu này đã được lưu với thông tin khác. Vui lòng mở lại hóa đơn để đối chiếu biên nhận.',409);
          return previous;
        }
      }
      must((input.expectedBalance??row.total-row.paid)===row.total-row.paid&&(input.expectedVersion??row.version??1)===(row.version??1),'Hóa đơn đã thay đổi. Vui lòng mở lại để đối chiếu số dư.',409);
      must(row.status==='issued'&&row.total>0,'Chỉ ghi thu hóa đơn đã phát hành có số tiền dương.');checkPaymentIdentity(store,row);must(['cash','transfer'].includes(input.method),'Phương thức thanh toán không hợp lệ.');date(input.date||today(),'Ngày thu');
      const reference=input.method==='transfer'?paymentReference(store,user.id,input.reference):'';
      checkFinancialDuplicate(store,user,'payments',{kind:'receipt',invoiceId:row.id,amount,date:input.date||today()},input);
      const allocated=Math.min(amount,row.total-row.paid),creditAmount=amount-allocated;
      saved=store.put('payments',{id:id('pay'),ownerId:user.id,propertyId:row.propertyId,roomId:row.roomId,tenantId:row.tenantId,invoiceId:row.id,kind:'receipt',receiptRequestId,...(reference?{reference}:{}),amount,appliedAmount:allocated,creditAmount,method:input.method,date:input.date||today(),note});
      const invoice=store.put('invoices',{...row,paid:row.paid+allocated});store.put('transactions',{id:id('txn'),ownerId:user.id,propertyId:row.propertyId,roomId:row.roomId,type:'income',category:creditAmount?'Thu tiền thuê và nhận trước':'Tiền thuê và dịch vụ',amount,date:saved.date,description:`Thu hóa đơn ${row.id}${creditAmount?' (gồm tiền trả dư)':''}`,source:'payment',sourceId:saved.id});checkPaymentIdentity(store,invoice);assertCredits(store,user.id);
      audit(store,user,name,'payments',saved);notify(store,user,row,'Đã ghi nhận thanh toán',`Chủ trọ đã xác nhận nhận ${amount.toLocaleString('vi-VN')}đ cho hóa đơn ${row.id}.`,'invoice');return saved;
    }
    case 'payment-apply-credit':case 'credit-apply':{
      row=getRecord(store,user,'invoices',input.invoiceId);must(row.status==='issued','Chỉ phân bổ vào hóa đơn đã phát hành.');checkPaymentIdentity(store,row);
      const amount=number(input.amount,'Số tiền phân bổ',{min:1});must(amount<=row.total-row.paid,'Số tiền phân bổ vượt số còn phải thu.');
      const source=input.creditId,credits=creditAccounts(store,user.id).filter(credit=>credit.tenantId===row.tenantId&&credit.balance>0&&(!source||credit.id===source));
      must(credits.reduce((sum,credit)=>sum+credit.balance,0)>=amount,'Số dư tiền trả dư không đủ hoặc không thuộc người thuê này.');
      date(input.date||today(),'Ngày phân bổ');let remaining=amount;const entries=[];
      checkFinancialDuplicate(store,user,'payments',{kind:'credit_apply',invoiceId:row.id,amount,date:input.date||today()},input);
      for(const credit of credits){if(!remaining)break;const part=Math.min(remaining,credit.balance);remaining-=part;
        const entry=store.put('payments',{id:id('pay'),ownerId:user.id,propertyId:row.propertyId,roomId:row.roomId,tenantId:row.tenantId,invoiceId:row.id,kind:'credit_apply',creditSourceId:credit.id,operationAmount:amount,amount:part,appliedAmount:part,creditAmount:-part,method:'credit',date:input.date||today(),note:String(input.note||'Phân bổ tiền trả dư').slice(0,2000)});
        entries.push(entry);audit(store,user,name,'payments',entry);
      }
      saved=store.put('invoices',{...row,paid:row.paid+amount});assignInvoiceCharges(store,saved);checkPaymentIdentity(store,saved);assertCredits(store,user.id);
      notify(store,user,row,'Đã phân bổ tiền trả dư','Đã dùng '+amount.toLocaleString('vi-VN')+'đ từ số dư trả trước cho hóa đơn '+row.id+'.','invoice');return {invoice:saved,entries,amount};
    }
    case 'payment-refund':case 'credit-refund':{
      const amount=number(input.amount,'Số tiền hoàn',{min:1}),method=input.method||'transfer';must(['cash','transfer'].includes(method),'Phương thức hoàn tiền không hợp lệ.');date(input.date||today(),'Ngày hoàn');const note=text(input.note||input.reason,'Lý do hoàn tiền',3,2000),entries=[];
      if(input.invoiceId){
        row=getRecord(store,user,'invoices',input.invoiceId);must(row.status==='issued','Hóa đơn không ở trạng thái phát hành.');checkPaymentIdentity(store,row);must(amount<=row.paid,'Số tiền hoàn vượt số tiền đã phân bổ vào hóa đơn.');
        must(!isSettledBill(store,user,row),'Lượt thuê đã quyết toán nên không thể hoàn tiền từ hóa đơn này, vì hóa đơn sẽ còn nợ trở lại. Nếu đã trả tiền cho người thuê, hãy ghi một khoản chi trong Sổ thu chi.',409);
        checkFinancialDuplicate(store,user,'payments',{kind:'refund',invoiceId:row.id,amount,date:input.date||today()},input);
        const entry=store.put('payments',{id:id('pay'),ownerId:user.id,propertyId:row.propertyId,roomId:row.roomId,tenantId:row.tenantId,invoiceId:row.id,kind:'refund',refundSource:'invoice',amount,appliedAmount:-amount,creditAmount:0,method,date:input.date||today(),note});entries.push(entry);
        saved=store.put('invoices',{...row,paid:row.paid-amount});checkPaymentIdentity(store,saved);
      }else{
        const source=input.creditId||input.id;let credits=creditAccounts(store,user.id).filter(credit=>credit.balance>0&&(!source||credit.id===source)&&(!input.tenantId||credit.tenantId===input.tenantId));
        must(source||input.tenantId,'Chọn số dư hoặc người thuê cần hoàn tiền.');must(credits.reduce((sum,credit)=>sum+credit.balance,0)>=amount,'Số tiền hoàn vượt số dư trả trước của người thuê.');
        checkFinancialDuplicate(store,user,'payments',{kind:'refund',tenantId:credits[0].tenantId,amount,date:input.date||today()},input);
        let remaining=amount;for(const credit of credits){if(!remaining)break;const part=Math.min(remaining,credit.balance);remaining-=part;
          const entry=store.put('payments',{id:id('pay'),ownerId:user.id,propertyId:credit.propertyId,roomId:credit.roomId,tenantId:credit.tenantId,kind:'refund',refundSource:'credit',creditSourceId:credit.id,operationAmount:amount,amount:part,appliedAmount:0,creditAmount:-part,method,date:input.date||today(),note});entries.push(entry);
        }
      }
      for(const entry of entries){store.put('transactions',{id:id('txn'),ownerId:user.id,propertyId:entry.propertyId,roomId:entry.roomId,type:'expense',category:'Hoàn tiền thanh toán',amount:entry.amount,date:entry.date,description:entry.note,source:'payment_refund',sourceId:entry.id});audit(store,user,name,'payments',entry);}
      notify(store,user,entries[0],'Chủ trọ đã ghi nhận hoàn tiền',`Đã hoàn ${amount.toLocaleString('vi-VN')} ₫ ${input.invoiceId?'từ hóa đơn '+row.id:'từ tiền trả dư'}. Lý do: ${note}`,'invoice');
      assertCredits(store,user.id);return {invoice:saved,entries,amount};
    }
    case 'meter-replace':{
      row=getRecord(store,user,'meters',input.id);must(row.status==='active','Chỉ có thể thay công tơ đang hoạt động.');
      const finalReading=number(input.finalReading,'Chỉ số cuối công tơ cũ');must(finalReading>=row.initialReading,'Chỉ số cuối không được nhỏ hơn chỉ số ban đầu.');
      const code=text(input.newCode,'Mã công tơ mới',2,80),initialReading=number(input.initialReading,'Chỉ số ban đầu công tơ mới'),effectiveDate=input.effectiveDate||today();date(effectiveDate,'Ngày thay công tơ');
      must(!store.list('meters',user.id).some(item=>item.id!==row.id&&item.propertyId===row.propertyId&&item.code.toLowerCase()===code.toLowerCase()),'Mã công tơ mới đã được sử dụng.',409);
      const periodKey=effectiveDate.slice(0,7),periodReading=store.list('readings',user.id).find(item=>item.roomId===row.roomId&&item.period===periodKey);
      must(!store.list('readings',user.id).some(r=>r.roomId===row.roomId&&r.confirmed&&r.period>periodKey),'Kỳ sau đã chốt chỉ số; hãy kiểm tra ngày thay công tơ.',409);
      must(!periodReading?.confirmed,'Kỳ chỉ số đã chốt. Hãy tạo hồ sơ điều chỉnh theo quy trình hóa đơn nếu cần thay đổi. ',409);
      const previous=store.list('readings',user.id).filter(item=>item.roomId===row.roomId&&item.period<periodKey&&item.confirmed).sort((a,b)=>b.period.localeCompare(a.period))[0];
      const priorSegments=(row.replacementPeriod===periodKey?row.replacementSegments||[]:[]);
      const utilityKey=row.utility==='electric'?'electric':'water';
      const opening=Number(priorSegments.length?row.initialReading:(previous?.[`${utilityKey}New`]??row.initialReading));
      must(!row.installedAt||effectiveDate>=row.installedAt,'Ngày thay không được trước ngày lắp công tơ.');
      must(finalReading>=opening,'Chỉ số tháo không được thấp hơn chỉ số đã chốt của công tơ cũ.');
      const segment={utility:row.utility,oldMeterId:row.id,newMeterId:'',oldOpening:opening,oldClosing:finalReading,newOpening:initialReading,effectiveDate};
      const periodSegments=[...priorSegments,segment];
      const old=store.put('meters',{...row,status:'replaced',finalReading,removedAt:effectiveDate,replacedBy:null});
      const replacement=store.put('meters',{id:id('meter'),ownerId:user.id,propertyId:row.propertyId,roomId:row.roomId,utility:row.utility,code,initialReading,installedAt:effectiveDate,status:'active',replacesId:row.id,replacementPeriod:periodKey,replacementSegments:[...periodSegments]});
      periodSegments[periodSegments.length-1]={...segment,newMeterId:replacement.id};
      store.put('meters',{...replacement,replacementSegments:periodSegments});
      store.put('meters',{...old,replacedBy:replacement.id});
      for(const submission of store.list('meterSubmissions',user.id).filter(s=>s.roomId===row.roomId&&s.period===periodKey&&s.utility===row.utility&&['pending','processing','approved'].includes(s.status))){
        const updated=store.put('meterSubmissions',{...submission,priorStatus:submission.status,status:'rejected',version:(submission.version||0)+1,reviewNote:'Công tơ đã thay. Cần gửi ảnh của thiết bị mới.',supersededByMeterId:replacement.id});
        audit(store,user,'meter-replace','meterSubmissions',updated);askForNewMeterPhoto(store,updated,updated.reviewNote);
      }
      if(periodReading){const oldKey=row.utility==='electric'?'electricOld':'waterOld',newKey=row.utility==='electric'?'electricNew':'waterNew';store.put('readings',{...periodReading,reviewVersion:(periodReading.reviewVersion??0)+1,[oldKey]:initialReading,[newKey]:initialReading,[utilityKey+'PhotoFileId']:null,meterSubmissionIds:Object.fromEntries(Object.entries(periodReading.meterSubmissionIds||{}).filter(([utility])=>utility!==row.utility)),reviewedUtilities:(periodReading.reviewedUtilities||[]).filter(u=>u!==row.utility),manualUtilities:(periodReading.manualUtilities??(periodReading.reviewedUtilities?[]:['electric','water'])).filter(u=>u!==row.utility),meterBreakdown:[...(periodReading.meterBreakdown||[]).filter(item=>item.utility!==row.utility),...periodSegments]});}
      audit(store,user,name,'meters',old,{replacementId:replacement.id});audit(store,user,name,'meters',store.get('meters',replacement.id),{replacesId:row.id});return {old:store.get('meters',row.id),replacement:store.get('meters',replacement.id)};
    }
    case 'payment-confirm-transfer':{
      row=getRecord(store,user,'payments',input.id);
      if(row.kind==='receipt'&&row.status==='confirmed'&&row.method==='transfer'&&row.reportedAt&&row.confirmedBy===user.id){
        must((input.amount===undefined||number(input.amount,'Số tiền xác nhận',{min:1})===row.amount)&&
          (!input.date||input.date===row.date)&&(input.reference===undefined||bankReference(input.reference)===bankReference(row.reference)),
          'Khoản chuyển này đã được xác nhận với thông tin khác. Hãy kiểm tra lại biên nhận.',409);
        return row;
      }
      must(row.kind==='transfer_report'&&row.status==='pending','Không tìm thấy yêu cầu báo chuyển khoản đang chờ xác nhận.',404);
      const invoice=getRecord(store,user,'invoices',row.invoiceId);must(invoice.status==='issued'&&invoice.total>0,'Hóa đơn không còn ở trạng thái cần thanh toán.');
      const currentBalance=invoice.total-invoice.paid,currentVersion=invoice.version||1;
      must((input.expectedBalance??row.reportedBalance??currentBalance)===currentBalance&&(input.expectedVersion??row.reportedVersion??currentVersion)===currentVersion,'Hóa đơn đã thay đổi. Hãy tải lại và đối chiếu số dư mới trước khi xác nhận.',409);
      date(input.date||row.date,'Ngày thực nhận');
      const amount=number(input.amount??row.amount,'Số tiền xác nhận',{min:1});
      const reference=paymentReference(store,user.id,input.reference);
      checkFinancialDuplicate(store,user,'payments',{kind:'receipt',invoiceId:invoice.id,amount,date:input.date||row.date},input);
      const allocated=Math.min(amount,invoice.total-invoice.paid),creditAmount=amount-allocated;
      saved=store.put('payments',{...row,kind:'receipt',status:'confirmed',amount,appliedAmount:allocated,creditAmount,confirmedAt:now(),confirmedBy:user.id,reference,method:'transfer',date:input.date||row.date,note:String(input.note||row.note||'').slice(0,1000)});
      const updated=store.put('invoices',{...invoice,paid:invoice.paid+allocated});
      store.put('transactions',{id:id('txn'),ownerId:user.id,propertyId:invoice.propertyId,roomId:invoice.roomId,type:'income',category:creditAmount?'Thu hóa đơn và nhận trước':'Thanh toán hóa đơn',amount,date:saved.date,description:`Xác nhận chuyển khoản hóa đơn ${invoice.id}`,source:'payment',sourceId:saved.id});
      checkPaymentIdentity(store,updated);assertCredits(store,user.id);audit(store,user,name,'payments',saved);notify(store,user,invoice,'Đã xác nhận chuyển khoản',`Chủ trọ đã xác nhận ${amount.toLocaleString('vi-VN')}đ cho hóa đơn ${invoice.id}.`,'invoice');return saved;
    }
    case 'payment-reject-transfer':{
      row=store.get('payments',input.id);must(row&&row.ownerId===user.id&&row.kind==='transfer_report'&&row.status==='pending','Không tìm thấy yêu cầu báo chuyển khoản đang chờ xác nhận.',404);const reason=text(input.reason,'Lý do từ chối',3,1000);saved=store.put('payments',{...row,status:'rejected',rejectedAt:now(),rejectedBy:user.id,rejectionReason:reason});audit(store,user,name,'payments',saved);const invoice=store.get('invoices',row.invoiceId);if(invoice)notify(store,user,invoice,'Cần kiểm tra lại thông tin chuyển khoản',reason,'invoice');return saved;
    }
    case 'debt-reminder-send':{
      row=getRecord(store,user,'invoices',input.invoiceId);must(row.status==='issued'&&row.paid<row.total,'Hóa đơn không còn công nợ cần nhắc.');const message=`Hóa đơn ${row.id} kỳ ${row.period} còn phải thanh toán ${(row.total-row.paid).toLocaleString('vi-VN')}đ. Hạn thanh toán ${row.dueDate}.`;saved=notify(store,user,row,'Nhắc thanh toán hóa đơn',message,'invoice');store.put('notifications',{...saved,reminder:true,reminderSentAt:now()});audit(store,user,name,'notifications',saved);return saved;
    }
    case 'deposit-settlement-create':
    case 'deposit-settlement-revise':{
      const prior=name==='deposit-settlement-revise'?getRecord(store,user,'depositSettlements',input.id):null;
      if(prior)must(['disputed','accepted'].includes(prior.status)||prior.status==='pending_tenant'&&prior.debtApplied>0,'Hồ sơ chưa thể điều chỉnh.',409);
      if(prior)checkReviewVersion(prior,input,'Phương án quyết toán');
      const contract=getRecord(store,user,'contracts',prior?.contractId||input.contractId);
      must(['terminating','ended'].includes(contract.status),'Hợp đồng chưa làm thủ tục trả phòng.');
      must(store.list('handovers',user.id).some(h=>h.contractId===contract.id&&h.type==='move_out'&&h.status==='confirmed'&&h.tenantAcceptedAt),'Cần biên bản trả phòng đã được hai bên xác nhận.');
      if(!prior)must(!store.list('depositSettlements',user.id).some(s=>s.contractId===contract.id&&!['rejected','cancelled'].includes(s.status)),'Hợp đồng đã có hồ sơ quyết toán.',409);
      requireClearedInvoices(store,user,contract,prior?.excessInvoiceId);
      const settlement=prior||{id:id('settle'),contractId:contract.id,propertyId:contract.propertyId,roomId:contract.roomId,tenantId:contract.tenantId,ownerId:user.id,createdBy:user.id};
      const allocation=settlementAllocation(store,user,contract,settlement,input);
      const proposal={...settlement,...allocation,reviewVersion:prior?(prior.reviewVersion??0)+1:0,status:'pending_tenant',tenantConfirmedAt:null,tenantNote:''};
      const bill=supplementaryDraft(store,user,proposal);
      saved=store.put('depositSettlements',{...proposal,excessInvoiceId:bill?.id||null});
      audit(store,user,name,'depositSettlements',saved);
      notify(store,user,saved,'Đề nghị quyết toán tiền cọc','Vui lòng kiểm tra khoản khấu trừ, số tiền vượt cọc và số tiền hoàn. '+keepCopies,'general');
      return saved;
    }
    case 'tenancy-close':{
      const contract=getRecord(store,user,'contracts',input.id);
      must(contract.status==='terminating','Lượt thuê chưa ở trạng thái chờ đóng.',409);
      const completed=store.list('depositSettlements',user.id).find(s=>s.contractId===contract.id&&s.status==='refunded'&&s.refundedAt);
      must(completed,'Cần hoàn tất quyết toán cọc trước khi đóng lượt thuê.',409);
      requireDamageAllocation(store,contract,completed.deductions||[]);
      requireClearedInvoices(store,user,contract);
      const closed=completeCheckout(store,user,contract);
      audit(store,user,name,'contracts',closed);
      notify(store,user,closed,'Đã đóng lượt thuê','Đã hoàn tất bàn giao, hóa đơn và quyết toán cọc.','contract');
      return closed;
    }
    case 'deposit-settlement-refund':{
      row=getRecord(store,user,'depositSettlements',input.id);
      must(row.status==='accepted'&&!row.refundedAt,'Cần quyết toán đã được người thuê xác nhận.');
      const contract=getRecord(store,user,'contracts',row.contractId);
      checkReviewVersion(row,input,'Phương án quyết toán');
      requireDamageAllocation(store,contract,row.deductions||[]);
      requireClearedInvoices(store,user,contract);
      must(!row.debtApplied&&heldDeposit(store,user,row.contractId)===row.depositHeld,'Cần tính lại và xác nhận phương án quyết toán.',409);
      const bill=row.excessInvoiceId?getRecord(store,user,'invoices',row.excessInvoiceId):null;
      must((!row.excessAmount&&!bill)||(bill?.status==='cancelled'&&!row.excessAmount)||(bill?.status==='issued'&&bill.total===(row.excessAmount||0)&&bill.paid===bill.total),'Cần phát hành, điều chỉnh và thanh toán hết hóa đơn vượt cọc.',409);
      const amount=number(input.amount??row.refundAmount,'Số tiền hoàn');
      must(amount===row.refundAmount,'Số tiền hoàn phải đúng số tiền đã thống nhất.');
      const method=input.method==='cash'?'cash':'transfer',dateValue=input.date||today();date(dateValue,'Ngày hoàn tiền');
      for(const item of row.deductions){
        const covered=item.covered??item.amount;
        if(covered)store.put('deposits',{id:id('dep'),ownerId:user.id,propertyId:row.propertyId,roomId:row.roomId,tenantId:row.tenantId,contractId:row.contractId,type:'deduction',amount:covered,date:dateValue,note:item.label+': '+item.reason,settlementId:row.id,damageId:item.damageId,evidenceFileId:item.evidenceFileId});
      }
      if(amount>0){
        store.put('deposits',{id:id('dep'),ownerId:user.id,propertyId:row.propertyId,roomId:row.roomId,tenantId:row.tenantId,contractId:row.contractId,type:'refund',amount,date:dateValue,note:`Hoàn cọc theo quyết toán ${row.id}`,settlementId:row.id,method});
        store.put('transactions',{id:id('txn'),ownerId:user.id,propertyId:row.propertyId,roomId:row.roomId,type:'expense',category:'Hoàn tiền cọc',amount,date:dateValue,description:`Hoàn tiền cọc theo quyết toán ${row.id}`,source:'deposit_settlement',sourceId:row.id});
      }
      saved=store.put('depositSettlements',{...row,status:'refunded',refundOutcome:amount?'refunded':'no_refund_due',refundReference:String(input.reference||'').slice(0,200),refundMethod:amount?method:null,refundDate:dateValue,refundedAt:now(),refundedBy:user.id});audit(store,user,name,'depositSettlements',saved);notify(store,user,row,'Đã hoàn tiền cọc',`Chủ trọ đã ghi nhận hoàn ${amount.toLocaleString('vi-VN')}đ theo quyết toán. ${keepCopies}`,'general');return saved;
    }
    case 'deposit-settlement-respond':{
      must(user.role==='tenant','Chỉ người thuê liên kết mới được phản hồi đề nghị quyết toán.',403);row=store.get('depositSettlements',input.id);must(row&&row.ownerId===ownerId(user)&&row.tenantId===user.tenant_id&&row.status==='pending_tenant','Không tìm thấy đề nghị quyết toán cần phản hồi.',404);
      checkReviewVersion(row,input,'Phương án quyết toán');
      if(input.decision==='accept')requireDamageAllocation(store,store.get('contracts',row.contractId),row.deductions||[]);
      if(input.decision==='accept'){saved=store.put('depositSettlements',{...row,status:'accepted',tenantConfirmedAt:now(),tenantNote:String(input.note||'').slice(0,1000)});}
      else{saved=store.put('depositSettlements',{...row,status:'disputed',tenantNote:text(input.note||'','Ý kiến chưa đồng ý',5,1000),tenantRespondedAt:now()});}
      audit(store,user,name,'depositSettlements',saved);notifyLandlord(store,user,row,input.decision==='accept'?'Người thuê đã xác nhận quyết toán':'Người thuê có ý kiến về quyết toán','Phòng '+roomCode(store,row.roomId)+' · '+(saved.tenantNote||'Người thuê đã xác nhận đề nghị quyết toán.'),'general');return saved;
    }
    case 'deposit-record':{
      row=getRecord(store,user,'contracts',input.contractId);must(['receipt','deduction','refund'].includes(input.type),'Loại giao dịch cọc không hợp lệ.');if(input.type==='receipt')must(['active','draft','scheduled'].includes(row.status),'Lượt thuê đã kết thúc; không nhận thêm cọc.');const amount=number(input.amount,'Số tiền',{min:1});const balance=heldDeposit(store,user,row.id);
      if(input.type!=='receipt')must(!['terminating','ended'].includes(row.status),'Ghi nhận khấu trừ và hoàn cọc qua hồ sơ quyết toán.');
      if(input.type!=='receipt')must(amount<=balance,'Số tiền vượt số cọc đang giữ.');else must(balance+amount<=row.deposit,'Tiền cọc nhận vượt tiền cọc trong hợp đồng.');date(input.date||today(),'Ngày giao dịch');if(input.type==='deduction')text(input.note,'Lý do khấu trừ',5,2000);
      checkFinancialDuplicate(store,user,'deposits',{contractId:row.id,type:input.type,amount,date:input.date||today()},input);
      saved=store.put('deposits',{id:id('dep'),ownerId:user.id,propertyId:row.propertyId,roomId:row.roomId,tenantId:row.tenantId,contractId:row.id,type:input.type,amount,date:input.date||today(),note:String(input.note||'').slice(0,2000)});
      audit(store,user,name,'deposits',saved);
      notify(store,user,saved,{receipt:'Chủ trọ đã nhận tiền cọc',deduction:'Tiền cọc bị khấu trừ',refund:'Chủ trọ đã hoàn tiền cọc'}[input.type],
        `Phòng ${roomCode(store,row.roomId)}: ${amount.toLocaleString('vi-VN')} ₫. Đang giữ ${heldDeposit(store,user,row.id).toLocaleString('vi-VN')} ₫ tiền cọc.`+(saved.note?'\nGhi chú: '+saved.note:''),'contract');
      return saved;
    }
    case 'issue-transition':{
      row=getRecord(store,user,'issues',input.id);const allowed=user.role==='landlord'?{new:['progress','rejected'],progress:['resolved'],resolved:['progress']}:{resolved:['closed','progress']};must(allowed[row.status]?.includes(input.status),'Không được chuyển sang trạng thái này.',403);
      const extra={};
      if(input.status==='rejected'||user.role==='tenant'&&input.status==='progress')extra.reason=text(input.reason,'Lý do',3,2000);
      if(user.role==='landlord'&&row.status==='new'&&input.status==='progress'){
        extra.category=text(input.category??row.category,'Phân loại đã xác nhận',1,100);
        extra.priority=input.priority??row.priority;
        must(['low','normal','urgent'].includes(extra.priority),'Mức ưu tiên không hợp lệ.');
        extra.classifiedBy=user.id;extra.classifiedAt=now();
      }
      if(input.status==='closed'&&input.comment)extra.ratingComment=text(input.comment,'Nhận xét',1,1000);
      if(input.estimatedDate){date(input.estimatedDate,'Ngày dự kiến sửa');extra.estimatedDate=input.estimatedDate;}if(input.status==='resolved'){extra.resolution=text(input.resolution||'Đã xử lý sự cố.','Kết quả xử lý',3,3000);extra.cost=number(input.cost??row.cost??0,'Chi phí');if(input.resolutionFileId){checkFile(store,user,input.resolutionFileId,row);extra.resolutionFileId=input.resolutionFileId;}}
      if(input.status==='resolved'&&row.expenseId)must(extra.cost===row.cost,'Chi phí sửa chữa đã được ghi sổ và không thể thay đổi. Hãy ghi khoản chi bổ sung riêng trong Sổ thu chi.');
      if(input.status==='resolved'&&input.damageCharge){
        const contract=store.list('contracts',user.id).find(c=>c.roomId===row.roomId&&c.tenantId===row.tenantId&&c.status==='active');
        must(contract,'Chỉ ghi phí hư hỏng trong thời gian đang thuê.');
        const details=input.damageCharge,prior=row.damageChargeId?getRecord(store,user,'charges',row.damageChargeId):null;
        must(!prior?.invoiceId,'Khoản phí đã phát hành cần điều chỉnh qua hóa đơn.',409);
        const reason=text(details.reason,'Căn cứ tính phí',3,1000),amount=number(details.amount,'Số tiền đã duyệt',{min:1});
        let billPeriod=prior?.period||today().slice(0,7);
        const issuedPeriods=new Set(store.list('invoices',user.id).filter(i=>i.roomId===row.roomId&&i.tenantId===row.tenantId&&i.status==='issued'&&!i.recoveryOf&&!i.finalInvoice&&!i.settlementId).map(i=>i.period));
        while(issuedPeriods.has(billPeriod)){const [year,month]=billPeriod.split('-').map(Number);billPeriod=new Date(Date.UTC(year,month,1)).toISOString().slice(0,7);}
        const notes=text(details.notes,'Ghi chú hư hỏng',1,2000),evidenceFileId=details.evidenceFileId||extra.resolutionFileId||row.photoFileId||'';
        must(evidenceFileId,'Cần minh chứng cho khoản hư hỏng người thuê chịu.');
        checkFile(store,user,evidenceFileId,row);
        const charge=store.put('charges',{...prior,id:prior?.id||id('chg'),ownerId:user.id,propertyId:row.propertyId,tenantId:row.tenantId,roomId:row.roomId,contractId:contract.id,sourceId:row.id,type:'charge',status:'pending',period:billPeriod,reason,amount,notes,evidenceFileId});
        extra.damageChargeId=charge.id;audit(store,user,'repair-damage-charge','charges',charge);
        refreshLinkedDraftCharge(store,charge);
      }
      if(input.status==='closed'){if(input.rating!==undefined)extra.rating=number(input.rating,'Đánh giá',{min:1});must(!extra.rating||extra.rating<=5,'Đánh giá từ 1 đến 5.');}
      saved=store.put('issues',{...row,...extra,status:input.status,history:[...(row.history||[]),{status:input.status,actorId:user.id,at:now(),resolution:extra.resolution,reason:extra.reason,category:extra.category,priority:extra.priority}]});
      // Nobody is left to confirm the repair once the tenancy is over.
      if(input.status==='resolved'&&store.get('tenants',row.tenantId)?.status==='left')
        saved=store.put('issues',{...saved,status:'closed',history:[...saved.history,{status:'closed',actorId:user.id,at:now(),reason:'Lượt thuê đã kết thúc'}]});
      if(input.status==='resolved'&&extra.cost>0&&input.recordExpense===true&&!row.expenseId){const transaction=store.put('transactions',{id:id('txn'),ownerId:ownerId(user),propertyId:row.propertyId,roomId:row.roomId,type:'expense',category:'Bảo trì',amount:extra.cost,date:today(),description:`Sửa chữa: ${row.title}`,source:'issue',sourceId:row.id});saved=store.put('issues',{...saved,expenseId:transaction.id});}
      audit(store,user,name,'issues',saved);
      if(user.role==='landlord')notify(store,user,saved,'Cập nhật yêu cầu sửa chữa',`Yêu cầu “${row.title}” ${{progress:row.status==='resolved'?'được mở lại để xử lý tiếp.':'đã được tiếp nhận.',rejected:'không được tiếp nhận. Lý do: '+extra.reason,resolved:'đã sửa xong. Hãy kiểm tra và xác nhận.'}[input.status]}`,'maintenance');
      else{
        const reopened=input.status==='progress';
        notifyLandlord(store,user,saved,reopened?'Người thuê mở lại phiếu sửa chữa':'Người thuê đã xác nhận sửa xong',
          'Phòng '+roomCode(store,row.roomId)+' · '+row.title+(reopened?' · Lý do: '+extra.reason:extra.rating?' · Đánh giá '+extra.rating+'/5':''),'maintenance',{issueId:row.id});
      }
      return saved;
    }
    case 'handover-feedback':{
      row=getRecord(store,user,'handovers',input.id);
      must(user.role==='tenant'&&row.tenantId===user.tenant_id,'Chỉ người thuê của biên bản được gửi phản hồi.',403);
      must(row.status==='confirmed'&&!row.tenantAcceptedAt&&!row.completedAt,'Biên bản hiện không chờ phản hồi.',409);
      const reason=text(input.reason,'Nội dung cần điều chỉnh',3,2000);
      saved=store.put('handovers',{...row,status:'draft',landlordConfirmedAt:null,inspectionPending:true,feedback:[...(row.feedback||[]),{reason,actorId:user.id,at:now(),previousCondition:row.condition,previousPhoto:row.photoFileId}]});
      audit(store,user,name,'handovers',saved,reason);
      store.put('notifications',{id:id('not'),ownerId:ownerId(user),recipientUserId:ownerId(user),propertyId:row.propertyId,roomId:row.roomId,kind:'contract',title:'Người thuê phản hồi biên bản bàn giao',body:reason,readBy:[]});
      return saved;
    }
    case 'handover-reschedule':{
      must(user.role==='landlord','Chỉ chủ trọ được cập nhật lịch bàn giao.',403);
      row=getRecord(store,user,'handovers',input.id);const c=getRecord(store,user,'contracts',row.contractId);
      must(c.status==='terminating'&&row.type==='move_out'&&!row.completedAt,'Lịch bàn giao không còn được cập nhật.',409);
      const updated=date(input.date,'Ngày bàn giao đã thỏa thuận'),reason=text(input.reason,'Lý do đổi lịch',3,2000);
      must(updated>=c.startDate,'Ngày bàn giao phải từ ngày bắt đầu hợp đồng.');
      store.put('contracts',{...c,agreedEndDate:updated});
      saved=store.put('handovers',{...row,date:updated,status:'draft',landlordConfirmedAt:null,scheduleHistory:[...(row.scheduleHistory||[]),{from:row.date,to:updated,reason,actorId:user.id,at:now()}]});
      audit(store,user,name,'handovers',saved,reason);notify(store,user,saved,'Đã đổi lịch bàn giao',updated+' · '+reason,'contract');return saved;
    }
    case 'handover-damage':{
      must(user.role==='landlord','Chỉ chủ trọ được ghi nhận hư hỏng.',403);
      row=getRecord(store,user,'handovers',input.id);
      must(row.type==='move_out'&&row.status==='draft','Chỉ cập nhật hư hỏng khi đang kiểm tra trả phòng.',409);
      must(Array.isArray(input.damages)&&input.damages.length<=30,'Danh sách hư hỏng không hợp lệ.');
      const prior=new Set((row.damages||[]).map(d=>d.damageId)),used=new Set();
      const damages=input.damages.map(d=>{
        const damageId=d.damageId||id('damage');
        must(!d.damageId||prior.has(d.damageId),'Mã hư hỏng không thuộc biên bản.',409);
        must(!used.has(damageId),'Hư hỏng bị lặp.',409);used.add(damageId);
        const label=text(d.label,'Hư hỏng',2,120),reason=text(d.reason,'Nguyên nhân',3,1000),amount=number(d.amount,'Chi phí',{min:1});
        const evidenceFileId=d.evidenceFileId||row.photoFileId;
        must(evidenceFileId,'Đính kèm minh chứng của hư hỏng khi trả phòng.');checkFile(store,user,evidenceFileId,row);
        return {damageId,label,reason,amount,evidenceFileId};
      });
      saved=store.put('handovers',{...row,damages});audit(store,user,name,'handovers',saved);return saved;
    }
    case 'handover-confirm':{
      row=getRecord(store,user,'handovers',input.id);must(!row.completedAt,'Biên bản đã hoàn tất.',409);must(!row.inspectionPending,'Cần ghi nhận hiện trạng trước khi xác nhận bàn giao.');saved={...row};
      if(user.role==='tenant'){must(!row.tenantAcceptedAt,'Bạn đã xác nhận biên bản này.',409);must(row.status==='confirmed','Chủ trọ cần xác nhận biên bản trước.');saved.tenantAcceptedAt=now();}else{must(row.status==='draft'&&!row.landlordConfirmedAt,'Biên bản đã được chủ trọ xác nhận.');saved.status='confirmed';saved.landlordConfirmedAt=now();}
      if(saved.type==='move_in'){
        const contract=reference(store,user,'contracts',row.contractId);
        checkMoveIn(store,contract,row);
        if(saved.landlordConfirmedAt&&saved.tenantAcceptedAt){
          store.put('contracts',{...contract,openingReadings:{handoverId:row.id,date:row.date,electric:row.electricReading,water:row.waterReading}});
        }
      }
      if(saved.type==='move_out'&&saved.landlordConfirmedAt&&saved.tenantAcceptedAt){const contract=reference(store,user,'contracts',row.contractId);must(['terminating','ended'].includes(contract.status),'Cần xác nhận chấm dứt hợp đồng trước khi trả phòng.');saved.completedAt=now();}
      saved=store.put('handovers',saved);audit(store,user,name,'handovers',saved);
      if(user.role==='landlord')notify(store,user,row,'Biên bản bàn giao chờ xác nhận',row.condition,'contract');
      else store.put('notifications',{id:id('not'),ownerId:ownerId(user),propertyId:row.propertyId,recipientUserId:ownerId(user),kind:'contract',title:'Người thuê đã xác nhận bàn giao',body:row.id,readBy:[]});
      return saved;
    }
    case 'notification-send':{
      must(user.role==='landlord','Chỉ chủ trọ được gửi thông báo.',403);const property=reference(store,user,'properties',input.propertyId);must(!property.archived,'Cơ sở đã lưu trữ.');
      const scope=input.scope||'all',roomIds=Array.isArray(input.roomIds)?[...new Set(input.roomIds)]:[],tenantId=input.tenantId||'';
      must(['all','rooms','tenant'].includes(scope),'Phạm vi người nhận không hợp lệ.');
      let tenants=store.list('tenants',user.id).filter(item=>item.propertyId===property.id&&item.status==='active'&&item.userId);
      if(scope==='rooms'){must(roomIds.length>0&&roomIds.length<=200,'Chọn ít nhất một phòng.');for(const roomId of roomIds)must(reference(store,user,'rooms',roomId).propertyId===property.id,'Phòng nhận thông báo không thuộc cơ sở.');tenants=tenants.filter(item=>roomIds.includes(item.roomId));}
      if(scope==='tenant'){must(tenantId,'Chọn người thuê nhận thông báo.');tenants=tenants.filter(item=>item.id===tenantId);must(tenants.length===1,'Người thuê không thuộc cơ sở hoặc chưa liên kết tài khoản.');}
      if(input.debtItems!==undefined){
        must(scope==='rooms'&&Array.isArray(input.debtItems)&&input.debtItems.length>0,'Nhắc công nợ cần chọn đúng phòng.',409);
        const current=new Set();
        for(const item of input.debtItems){
          const bill=getRecord(store,user,'invoices',item?.id);
          must(bill.status==='issued'&&bill.total>bill.paid&&item.balance===bill.total-bill.paid&&
            tenants.some(t=>t.id===bill.tenantId&&t.roomId===bill.roomId)&&bill.propertyId===property.id,
            'Công nợ hoặc người thuê đã thay đổi. Vui lòng soạn lại thông báo.',409);
          current.add(bill.roomId);
        }
        must(roomIds.every(id=>current.has(id))&&tenants.every(t=>input.debtItems.some(i=>store.get('invoices',i.id).tenantId===t.id)),
          'Danh sách phòng nhận nhắc nợ đã thay đổi. Vui lòng soạn lại.',409);
      }
      must(tenants.length>0,'Phạm vi đã chọn chưa có người thuê liên kết tài khoản.');
      const title=text(input.title,'Tiêu đề thông báo',2,150),body=text(input.body,'Nội dung thông báo',5,5000),kind=input.kind||'general';must(['general','invoice','contract','maintenance'].includes(kind),'Loại thông báo không hợp lệ.');
      if(input.fileId)checkFile(store,user,input.fileId,{propertyId:property.id});
      const audience=scope==='tenant'?{tenantId}:scope==='rooms'?{roomIds}:{};
      const row=store.put('notifications',{id:id('not'),ownerId:user.id,propertyId:property.id,...audience,title,body,kind,fileId:input.fileId||'',createdBy:user.id,readBy:[],scope,sentAt:now(),emailStatus:'queued'});
      const recipients=tenants.map(tenant=>{const account=store.account(tenant.userId);if(account?.role!=='tenant')return null;let preferences={};try{preferences=JSON.parse(account.notification_preferences||'{}')}catch{};return {userId:account.id,email:account.email,enabled:acceptsNotice(preferences,row,'email'),tenantId:tenant.id,roomId:tenant.roomId};}).filter(Boolean);
      audit(store,user,name,'notifications',row,`Gửi ${recipients.length} người nhận.`);return {notification:row,emailRecipients:recipients};
    }
    case 'notification-read':row=getRecord(store,user,'notifications',input.id);saved=store.put('notifications',{...row,readBy:[...new Set([...(row.readBy||[]),user.id])],readAtBy:{...(row.readAtBy||{}),[user.id]:now()}});return saved;
    case 'contract-request-cancel':{
      row=getRecord(store,user,'tickets',input.id);
      must(user.role==='tenant'&&row.tenantId===user.tenant_id&&['renew','move_out'].includes(row.category),'Chỉ người thuê được rút đề nghị của mình.',403);
      if(row.cancelledAt)return row;
      must(row.status==='open','Đề nghị đang được xử lý hoặc đã đóng.',409);
      saved=store.put('tickets',{...row,status:'resolved',cancelledAt:now(),messages:[...(row.messages||[]),{id:id('msg'),authorId:user.id,authorName:user.name,body:'Đã rút đề nghị.',createdAt:now()}]});
      store.put('notifications',{id:id('not'),ownerId:row.ownerId,propertyId:row.propertyId,recipientUserId:row.ownerId,title:'Người thuê đã rút đề nghị hợp đồng',body:row.title,kind:'contract',readBy:[]});
      audit(store,user,name,'tickets',saved);return saved;
    }
    case 'ticket-reply':{
      row=getRecord(store,user,'tickets',input.id);const body=text(input.body,'Nội dung phản hồi',1,5000);checkFile(store,user,input.fileId,row);
      must(row.status!=='resolved'&&!row.cancelledAt,'Yêu cầu đã đóng. Tải lại danh sách và mở lại yêu cầu trước khi phản hồi.',409);
      notifyTicketParty(store,user,row,body);
      saved=store.put('tickets',{...row,messages:[...(row.messages||[]),{id:id('msg'),authorId:user.id,authorName:user.name,body,createdAt:now(),...(input.fileId?{fileId:input.fileId}:{})}]});audit(store,user,name,'tickets',saved);return saved;
    }
    case 'ticket-transition':
      row=getRecord(store,user,'tickets',input.id);must(!row.cancelledAt,'Đề nghị đã rút. Hãy tạo đề nghị mới.',409);
      must(['open','progress','resolved'].includes(input.status),'Trạng thái không hợp lệ.');
      must(user.role==='landlord'||(row.status==='resolved'&&input.status==='open'),'Bạn chỉ được mở lại yêu cầu đã giải quyết.',403);
      const rejected=input.rejected===true;
      must(!rejected||user.role==='landlord'&&input.status==='resolved','Chỉ chủ trọ được từ chối yêu cầu.',403);
      if(row.status===input.status)return row;
      const reason=rejected?text(input.reason,'Lý do từ chối',3,2000):input.reason?text(input.reason,'Lý do',1,2000):'';
      const outcome=(rejected?'Yêu cầu không được chấp nhận.':{open:'Yêu cầu đã được mở lại.',progress:'Yêu cầu đang được xử lý.',resolved:'Yêu cầu đã được giải quyết.'}[input.status])+(reason?' Lý do: '+reason:'');
      saved=store.put('tickets',{...row,status:input.status,rejectedAt:rejected?now():null,
        messages:reason?[...(row.messages||[]),{id:id('msg'),authorId:user.id,authorName:user.name,body:outcome,createdAt:now()}]:row.messages});
      notifyTicketParty(store,user,saved,outcome);
      audit(store,user,name,'tickets',saved,reason);return saved;
    case 'invite-tenant':{
      row=getRecord(store,user,'tenants',input.id);must(!row.userId,'Hồ sơ đã liên kết với tài khoản.');must(row.status!=='left','Người thuê đã rời phòng. Lập hợp đồng mới cho hồ sơ này và kích hoạt trước khi mời lại.',409);const inviteCode=id('INV').slice(4).toUpperCase();saved=store.put('tenants',{...row,inviteCode,inviteExpiresAt:Date.now()+7*86400000});audit(store,user,name,'tenants',saved);return {inviteCode,expiresAt:saved.inviteExpiresAt};
    }
    case 'booking-cancel':row=getRecord(store,user,'bookings',input.id);must(row.status==='confirmed','Lượt đăng ký đã hủy.');saved=store.put('bookings',{...row,status:'cancelled'});audit(store,user,name,'bookings',saved);
      if(user.role==='landlord')notify(store,user,saved,'Chủ trọ đã hủy lịch tiện ích',(store.get('amenities',row.amenityId)?.name||'Tiện ích')+' · '+row.date+' '+row.startTime+' – '+row.endTime);
      else notifyLandlord(store,user,saved,'Người thuê đã hủy lịch tiện ích','Phòng '+roomCode(store,row.roomId)+' · '+(store.get('amenities',row.amenityId)?.name||'Tiện ích')+' · '+row.date+' '+row.startTime+' – '+row.endTime,'general');
      return saved;
    default:fail(404,'Không tìm thấy thao tác nghiệp vụ.');
  }
}
export function generateReminders(store,user){
  if(user.role==='tenant'&&!user.landlord_id)return;
  const owner=ownerId(user),currentDate=today(),midnight=Date.parse(currentDate+'T00:00:00Z');
  const settings=store.list('settings',owner);
  const allowed=row=>user.role==='landlord'||row.tenantId===user.tenant_id;
  const notice=(key,row,title,body,kind,phase)=>{
    const existing=store.get('notifications',key);
    if(existing?.phase===phase&&existing?.body===body&&existing?.title===title)return;
    store.put('notifications',{...existing,id:key,ownerId:owner,propertyId:row.propertyId,roomId:row.roomId,tenantId:row.tenantId,title,body,kind,phase,automatic:true,readBy:existing?.phase===phase?existing.readBy:[]});
  };
  for(const invoice of listCandidates(store,user,'invoices').filter(allowed)){
    const key='rem_invoice_'+invoice.id,days=settings.find(s=>s.propertyId===invoice.propertyId)?.notificationDays??3;
    if(invoice.status!=='issued'||invoice.paid>=invoice.total){if(store.get('notifications',key))store.remove('notifications',key);continue;}
    const daysUntil=Math.round((Date.parse(invoice.dueDate+'T00:00:00Z')-midnight)/86400000);
    if(daysUntil>days)continue;
    const overdue=daysUntil<0;
    notice(key,invoice,overdue?'Hóa đơn đã quá hạn thanh toán':'Hóa đơn sắp đến hạn','Hóa đơn '+invoice.id+' kỳ '+invoice.period+' còn '+(invoice.total-invoice.paid).toLocaleString('vi-VN')+'đ. Hạn thanh toán: '+invoice.dueDate+'.','invoice',overdue?'overdue':'upcoming');
  }
  for(const contract of listCandidates(store,user,'contracts').filter(allowed)){
    const key='rem_contract_'+contract.id,days=settings.find(s=>s.propertyId===contract.propertyId)?.notificationDays??3;
    const daysUntil=Math.round((Date.parse(contract.endDate+'T00:00:00Z')-midnight)/86400000);
    if(contract.status!=='active'||daysUntil>days){if(store.get('notifications',key))store.remove('notifications',key);continue;}
    notice(key,contract,daysUntil<0?'Hợp đồng đã đến ngày kết thúc':'Hợp đồng sắp kết thúc','Hợp đồng kết thúc ngày '+contract.endDate+'. Vui lòng trao đổi về gia hạn hoặc kế hoạch bàn giao.','contract',contract.endDate+':'+(daysUntil<0?'expired':'upcoming'));
  }
}
export function previewImport(store,user,input){
  must(user.role==='landlord','Chỉ chủ trọ được nhập dữ liệu.',403);
  const {collection,propertyId,rows}=input;reference(store,user,'properties',propertyId);
  must(['rooms','tenants'].includes(collection)&&Array.isArray(rows)&&rows.length>0&&rows.length<=500,'Chọn tệp phòng hoặc người thuê có 1–500 dòng.');
  const valid=[],errors=[];
  // Keep accepted rows visible to subsequent duplicate checks, then roll the entire preview back.
  store.preview(()=>{
    rows.forEach((row,index)=>{
      try{store.attempt(()=>{
        must(row&&typeof row==='object'&&row.propertyId===propertyId,'Dòng không thuộc cơ sở đang chọn.');
        createRecord(store,user,collection,row);valid.push(index);
      });}catch(error){if(!(error instanceof HttpError))throw error;errors.push({row:index+2,reason:error.message});}
    });
  });
  return {valid,errors};
}
export function importRecords(store,user,collection,rows){
  must(user.role==='landlord','Chỉ chủ trọ được nhập dữ liệu.',403);must(['rooms','tenants'].includes(collection),'Chỉ hỗ trợ nhập phòng hoặc người thuê.');must(Array.isArray(rows)&&rows.length>0&&rows.length<=1000,'Tệp nhập cần từ 1 đến 1.000 dòng.');
  const saved=[];for(let i=0;i<rows.length;i++){try{saved.push(createRecord(store,user,collection,rows[i]));}catch(error){throw new HttpError(error.status||400,`Dòng ${i+1}: ${error.message}`);}}return {count:saved.length,records:collection==='tenants'?saved.map(r=>publicTenant(r,user.role)):saved};
}
