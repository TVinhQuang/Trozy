import test from 'node:test';
import assert from 'node:assert/strict';
import {openStore} from '../src/backend/db.mjs';
import {seedDemo} from '../src/backend/seed.mjs';
import {dataFor} from '../src/backend/domain.mjs';
import {syncUtilityNotifications} from '../src/backend/ai-scope.mjs';

test('tenant history reads only leased rooms and periods, including transfers, with no duplicate rows',t=>{
  const s=openStore(':memory:'); t.after(()=>s.close()); seedDemo(s);
  const u=s.account('user_tenant'), contract=s.get('contracts','contract_01');
  s.put('contracts',{...contract,currentRoomFrom:'2026-09-01',roomPeriods:[
    {roomId:'room_102',from:'2026-08-01',until:'2026-08-31'},
    {roomId:'room_101',from:'2026-09-01',until:'2026-09-01'}]});
  s.put('readings',{ownerId:u.landlord_id,id:'draft',roomId:'room_101',period:'2026-11',confirmed:false});
  const expected=dataFor({...s,listReadings:undefined},u);
  const scans=[];
  const store={...s,list:(c,...args)=>{scans.push(c);return s.list(c,...args);}};
  assert.deepEqual(dataFor(store,u),expected);
  assert.deepEqual(expected.readings.map(r=>r.roomId+'/'+r.period).sort(),['room_101/2026-09','room_101/2026-10','room_102/2026-08']);
  syncUtilityNotifications(store,u);
  assert.deepEqual(scans.filter(c=>['readings','payments','transactions','audits'].includes(c)),[]);
  assert.equal(s.listReadings(u.landlord_id,[]).length,0);
  assert.equal(s.listReadings('owner_other',[{roomId:'room_101'}]).length,0);
});

import {tenantUpdatesQuery,tenantUpdatesParams} from '../src/backend/tenant-updates.mjs';
test('refresh queries seek tenant and property records without reading owner history',t=>{
  const s=openStore(':memory:');t.after(()=>s.close());seedDemo(s);
  const user=s.account('user_tenant'),params=tenantUpdatesParams(user);
  const plan=s.db.prepare('EXPLAIN QUERY PLAN '+tenantUpdatesQuery).all(...params).map(r=>r.detail);
  assert.ok(plan.some(row=>row.includes('records_by_tenant')&&row.includes('tenant_id=?')),plan.join(' '));
  assert.ok(!plan.some(row=>row.endsWith('records_owner (owner_id=?)')));
  const rows=s.db.prepare(tenantUpdatesQuery).all(...params);
  assert.equal(rows.filter(r=>r.collection==='settings').length,1);
  assert.equal(rows.find(r=>r.collection==='tenants').id,user.tenant_id);
  assert.ok(rows.some(r=>r.id==='HD-10-101'));
  assert.ok(!rows.some(r=>r.id==='HD-10-102'));
});
