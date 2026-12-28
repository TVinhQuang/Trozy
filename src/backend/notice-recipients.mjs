import {acceptsNotice} from '../shared/notification-preferences.mjs';

function preferencesOf(account) {
  try{return JSON.parse(account.notification_preferences||'{}');}catch{return {};}
}
export const acceptsEmail=(account,notice)=>!!account?.email&&acceptsNotice(preferencesOf(account),notice,'email');

/** Accounts that get a notice by email, after each person's own preferences. */
export function noticeRecipients(store,notice) {
  const people=new Map(),owner=notice.ownerId;
  const add=account=>{if(acceptsEmail(account,notice))people.set(account.id,{userId:account.id,email:account.email});};
  const linked=tenant=>{
    const account=tenant?.userId&&store.account(tenant.userId);
    return account&&account.role==='tenant'&&account.verified!==0&&account.tenant_id===tenant.id&&account.landlord_id===owner?account:null;
  };
  if(notice.recipientUserId){
    const recipient=store.account(notice.recipientUserId);
    if(notice.source!=='utility-ai'||recipient?.id===owner||recipient&&linked(store.get('tenants',notice.tenantId))?.id===recipient.id)add(recipient);
    return [...people.values()];
  }
  if(notice.tenantId){
    const target=store.get('tenants',notice.tenantId);
    if(notice.automatic)add(store.account(owner));
    if(target?.ownerId===owner)add(linked(target));
    return [...people.values()];
  }
  if(notice.scope==='all'||notice.automatic)add(store.account(owner));
  const rooms=notice.scope==='all'?null:notice.roomId?[notice.roomId]:notice.roomIds?.length?notice.roomIds:null;
  for(const tenant of store.list('tenants',owner)){
    if(tenant.status==='active'&&tenant.propertyId===notice.propertyId&&(!rooms||rooms.includes(tenant.roomId)))add(linked(tenant));
  }
  return [...people.values()];
}
