import assert from 'node:assert/strict';
import test from 'node:test';
import {performAction,prepareBillingDrafts} from '../src/backend/domain.mjs';
import {createApp} from '../src/backend/server.mjs';
import {fixture,owner,renter,revise,scope} from './unit/fixture.mjs';

const created='2026-01-01T00:00:00.000Z';
function setup(t,day){
  t.mock.timers.enable({apis:['Date'],now:Date.parse(day+'T03:00:00Z')});
  const store=fixture();
  for(const row of [...store.list('settings'),...store.list('readings'),...store.list('invoices')])
    for(const name of ['settings','readings','invoices'])if(store.get(name,row.id))store.remove(name,row.id);
  store.put('settings',{id:'cfg',ownerId:owner.id,propertyId:'p1',billingDay:5,electricMethod:'meter',waterMethod:'meter',electricRate:10,waterRate:10});
  revise(store,'contracts','c1',{createdAt:created});
  store.put('rooms',{id:'r2',propertyId:'p1',ownerId:owner.id,code:'102',status:'occupied'});
  store.put('tenants',{...scope,id:'t2',roomId:'r2',name:'Bình',status:'active'});
  store.put('contracts',{...store.get('contracts','c1'),id:'c2',roomId:'r2',tenantId:'t2'});
  const read=(roomId,period)=>store.put('readings',{...scope,id:roomId+period,roomId,tenantId:roomId==='r1'?'t1':'t2',period,confirmed:true,
    electricOld:0,electricNew:5,waterOld:0,waterNew:5});
  const pass=now=>{if(now)t.mock.timers.setTime(Date.parse(now+'T03:00:00Z'));store.transaction(()=>prepareBillingDrafts(store,owner));};
  const bills=period=>store.list('invoices').filter(row=>row.period===period).map(row=>[row.roomId,row.status]);
  return {store,read,pass,bills,notice:period=>store.get('notifications','billing_p1_'+period)};
}

test('UC32 · drafts the ready room on billing day and lists the room without readings',t=>{
  const {store,read,pass,bills,notice}=setup(t,'2026-11-05');
  read('r1','2026-11');pass();
  assert.deepEqual(bills('2026-11'),[['r1','draft']]);
  const first=notice('2026-11');
  assert.equal(first.recipientUserId,owner.id);assert.equal(first.automatic,true);assert.equal(first.phase,'pending');
  assert.match(first.body,/đã lập 1 hóa đơn nháp/);
  assert.match(first.body,/• Phòng 102: Cần chốt chỉ số/);assert.doesNotMatch(first.body,/r2|Phòng 101/);
  // Nothing changed: keep the notice, including who has read it.
  store.put('notifications',{...first,readBy:[owner.id]});pass('2026-11-06');
  assert.deepEqual(notice('2026-11').readBy,[owner.id]);
  read('r2','2026-11');pass('2026-11-07');
  assert.deepEqual(bills('2026-11'),[['r1','draft'],['r2','draft']]);
  assert.equal(notice('2026-11').phase,'ready');assert.deepEqual(notice('2026-11').readBy,[]);
  assert.match(notice('2026-11').body,/đã lập 2 hóa đơn nháp/);
});

test('UC32 · a draft the landlord cancelled is not created again',t=>{
  const {store,read,pass,bills}=setup(t,'2026-11-05');
  read('r1','2026-11');read('r2','2026-11');pass();
  const draft=store.list('invoices').find(row=>row.roomId==='r1');
  performAction(store,owner,'invoice-cancel',{id:draft.id,reason:'Hai bên tính riêng tháng này'});
  pass();pass('2026-11-20');
  assert.deepEqual(bills('2026-11'),[['r1','cancelled'],['r2','draft']]);
});

test('UC32 · waits for the billing day, makes up a missed day and skips leases added later',t=>{
  const {store,read,pass,bills,notice}=setup(t,'2026-11-04');
  read('r1','2026-11');read('r2','2026-11');
  revise(store,'contracts','c2',{createdAt:'2026-11-08T03:00:00.000Z'});
  pass();
  assert.deepEqual(bills('2026-11'),[]);assert.equal(notice('2026-11'),undefined);
  pass('2026-11-09');
  assert.deepEqual(bills('2026-11'),[['r1','draft']]);
  assert.equal(notice('2026-11').phase,'ready');
});

test('UC32 · a waiting room is finished next month, but older months are never opened',t=>{
  const {store,read,pass,bills,notice}=setup(t,'2026-11-28');
  store.put('settings',{...store.get('settings','cfg'),billingDay:28});
  read('r1','2026-11');pass();
  assert.equal(notice('2026-11').phase,'pending');
  read('r2','2026-11');read('r1','2026-10');pass('2026-12-02');
  assert.deepEqual(bills('2026-11'),[['r1','draft'],['r2','draft']]);
  assert.equal(notice('2026-11').phase,'ready');
  assert.deepEqual(bills('2026-10'),[]);assert.deepEqual(bills('2026-12'),[]);
});

test('money already settled with a closed lease cannot be handed back from its invoice',()=>{
  const store=fixture();
  const act=(name,input)=>store.transaction(()=>performAction(store,owner,name,input));
  const bill=act('invoice-issue',{roomId:'r1',period:'2026-11'});
  act('payment-record',{invoiceId:bill.id,amount:bill.total,method:'cash',date:'2026-11-05'});
  const refund={invoiceId:bill.id,amount:1000,method:'cash',note:'Hoàn phần thu nhầm'};
  act('payment-refund',refund);
  act('payment-record',{invoiceId:bill.id,amount:1000,method:'cash',date:'2026-11-06'});
  const before=JSON.stringify(['invoices','payments','transactions'].map(name=>store.list(name)));
  for(const close of [()=>revise(store,'contracts','c1',{status:'ended'}),
    ()=>{revise(store,'contracts','c1',{status:'terminating'});store.put('depositSettlements',{...scope,id:'plan',contractId:'c1',status:'refunded'});}]){
    close();
    assert.throws(()=>act('payment-refund',{...refund,amount:2000}),error=>error.status===409&&/quyết toán/.test(error.message));
    assert.equal(JSON.stringify(['invoices','payments','transactions'].map(name=>store.list(name))),before);
  }
});

test('a transfer report names the room by its code',()=>{
  const store=fixture();
  const bill=performAction(store,owner,'invoice-issue',{roomId:'r1',period:'2026-11'});
  performAction(store,renter,'payment-report-transfer',{invoiceId:bill.id,amount:bill.total});
  const notice=store.list('notifications').find(row=>row.title==='Người thuê báo đã chuyển khoản');
  assert.match(notice.body,/^Phòng 101 báo chuyển/);
});

test('local reminders continue after one landlord fails',async t=>{
  const errors=t.mock.method(console,'error',()=>{});
  const app=createApp({dbPath:':memory:',seed:true});t.after(()=>app.close());
  const {store}=app,landlords=store.db.prepare("SELECT id FROM users WHERE role='landlord' ORDER BY rowid").all().map(row=>row.id);
  assert.ok(landlords.length>1);
  const [broken,healthy]=landlords;
  // The first pass runs right after startup, once this account can no longer be read.
  const list=store.list.bind(store);
  t.mock.method(store,'list',(name,id)=>{if(id===broken)throw Error('damaged record');return list(name,id);});
  store.put('contracts',{id:'ending',ownerId:healthy,propertyId:'any',tenantId:'any',roomId:'any',status:'active',startDate:'2020-01-01',endDate:'2020-02-01'});
  await new Promise(resolve=>setTimeout(resolve,50));
  assert.ok(errors.mock.calls.some(call=>call.arguments.includes(broken)));
  assert.ok(store.get('notifications','rem_contract_ending'));
});
