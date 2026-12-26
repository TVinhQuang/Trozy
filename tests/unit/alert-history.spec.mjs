import { it, expect } from 'vitest';
import { fixture } from '../fixtures/manual-meter-fixture.mjs';
import { syncReadingAlerts, performAction } from '../../src/backend/domain.mjs';
import { analyzeUtilities } from '../../src/ai/anomalies.mjs';

it('UC70-TC01 · tăng gấp đôi, thông báo độc lập và hóa đơn không thay đổi', ({onTestFinished})=>{
  const {store,owner,tenant}=fixture({after:fn=>onTestFinished(fn)});
  const before=store.list('invoices');
  let e=210,w=350;
  const readings=[60,62,62,120].map((n,i)=>store.put('readings',{
    id:'reading_0_'+(i+6),ownerId:owner.id,roomId:'room_101',propertyId:'property_01',
    period:'2026-0'+(i+6),confirmed:true,electricOld:e,electricNew:e+=n,waterOld:w,waterNew:w+= [30,31,31,30][i],
  }));
  const row=readings.at(-1);
  const data={rooms:[store.get('rooms',row.roomId)],readings,settings:store.list('settings',owner.id)};
  const {alerts}=analyzeUtilities({data,input:{roomId:row.roomId,period:row.period}});
  expect(alerts).toHaveLength(1);
  expect(alerts[0]).toMatchObject({utility:'electric',baseline:60,currentUsage:120,changePercent:100});
  syncReadingAlerts(store,owner,row);
  const notices=()=>store.list('notifications',owner.id).filter(n=>n.readingId===row.id&&n.sourceKey===alerts[0].id);
  expect(notices()).toHaveLength(2);
  const forUser=user=>notices().find(x=>x.recipientUserId===user.id);
  performAction(store,tenant,'notification-read',{id:forUser(tenant).id});
  syncReadingAlerts(store,owner,row);
  expect(notices()).toHaveLength(2);
  expect(forUser(tenant).readBy).toEqual([tenant.id]);
  expect(forUser(owner).readBy).toEqual([]);
  expect(store.list('invoices')).toEqual(before);
});
