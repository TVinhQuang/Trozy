import test from 'node:test';
import assert from 'node:assert/strict';
import {billedUsage,compareInvoice} from '../src/shared/invoice-comparison.mjs';
import {answerQuestion} from '../src/ai/copilot-engine.mjs';
import {openStore,safeUser} from '../src/backend/db.mjs';
import {seedDemo} from '../src/backend/seed.mjs';
import {dataFor} from '../src/backend/domain.mjs';
function setup(t){
 const store=openStore(':memory:');t.after(()=>store.close());seedDemo(store);
 const user=store.account('user_tenant'),data=dataFor(store,user);
 return {data,ask:(question,history)=>answerQuestion({user:safeUser(user),data,input:{question,history}})};
}
test('January uses prior December and never reports a per-occupant charge as meter units',()=>{
 const base={roomId:'r',propertyId:'p',tenantId:'t',contractId:'c',status:'issued'};
 const before={...base,id:'dec',period:'2025-12',items:[{name:'Nước',unit:'person',quantity:2,amount:50000}],total:50000};
 const after={...base,id:'jan',period:'2026-01',items:[{name:'Nước',unit:'person',quantity:3,amount:75000},{name:'Điều chỉnh',amount:-5000}],total:70000};
 const diff=compareInvoice(after,[before]);
 assert.equal(diff.delta,20000);
 assert.equal(billedUsage(after,'water'),null);
 assert.deepEqual(diff.lines.map(l=>[l.diff,l.usage]),[[25000,''],[-5000,'']]);
 assert.equal(compareInvoice(after,[before,{...before,id:'dup'}]),null);
});
test('follow-up water usage inherits the month but does not repeat the previous comparison',async t=>{
 const {ask}=setup(t);
 const result=await ask('Còn nước xài mấy khối?',[{role:'user',content:'So sánh hóa đơn tháng 10/2026 với tháng 9/2026'}]);
 assert.match(result.answer,/5 m³/);
 assert.doesNotMatch(result.answer,/kWh|10\.500/);
});
test('phone contacts are not electricity usage',async t=>{
 const {ask}=setup(t);
 const result=await ask('Số điện thoại của chủ nhà là gì?');
 assert.doesNotMatch(result.answer,/kWh/);
 assert.ok(!result.sources.some(s=>s.collection==='invoices'));
});
test('comparison explains the actual delta rather than reprinting the latest bill',async t=>{
 const {ask}=setup(t);
 const result=await ask('Sao hóa đơn tháng 10/2026 cao hơn tháng 9/2026?');
 assert.match(result.answer,/10\.500/);assert.match(result.answer,/92.*95.*kWh/);
 assert.deepEqual(result.sources.map(s=>s.id).sort(),['HD-09-101','HD-10-101']);
});
test('utility questions preserve scope, units and missing months',async t=>{
 const {ask}=setup(t);
 assert.match((await ask('Tháng 10/2026 tôi xài bao nhiêu số điện?')).answer,/95 kWh/);
 assert.match((await ask('Thang 10 nam 2026 xai bao nhieu khoi nuoc?')).answer,/5 m³/);
 assert.equal((await ask('Phòng 102 xài mấy số điện tháng 10/2026?')).sources.length,0);
 assert.match((await ask('So sánh hóa đơn tháng 7/2026 với kỳ trước')).answer,/chưa có|không có/i);
});
test('comparison does not silently substitute a different month or a different lease',async t=>{
 const {ask,data}=setup(t);
 const result=await ask('So sánh hóa đơn tháng 10/2026 và tháng 8/2026');
 assert.match(result.answer,/21\.000/);
 data.invoices.find(i=>i.id==='HD-09-101').contractId='other';
 data.invoices.find(i=>i.id==='HD-10-101').contractId='current';
 assert.match((await ask('So sánh hóa đơn tháng 10/2026 với tháng trước')).answer,/chưa có|không có/i);
});
