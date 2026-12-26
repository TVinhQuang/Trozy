// B01 with its normal scope input, without an external text model.
import {openStore,safeUser} from '../../../src/backend/db.mjs';
import {seedDemo} from '../../../src/backend/seed.mjs';
import {scopeInput} from '../../../src/backend/ai-scope.mjs';
import {answerQuestion} from '../../../src/ai/copilot-engine.mjs';
import {verdict} from './runtime.mjs';
const store=openStore(':memory:');
try{
  seedDemo(store);
  const owner=store.account('owner_demo'),tenant=store.account('user_tenant');
  const ask=async (question,user=owner,last=null)=>{
    const history=last?[{role:'user',content:last}]:[];
    const {data,input}=scopeInput(store,user,'B01',{question,propertyId:'property_01',history});
    const result=await answerQuestion({user:safeUser(user),data,input});
    console.log(JSON.stringify({role:user.role,question,last,answer:result.answer.slice(0,360),sources:result.sources.map(i=>i.id)}));
    return result;
  };
  const expected=store.get('invoices','HD-10-101');
  const due=(expected.total-expected.paid).toLocaleString('vi-VN');
  const narrowed=r=>r.answer.includes(due)&&r.sources.length===1&&r.sources[0].id===expected.id;
  const noSum=r=>!r.sources.length&&!r.answer.includes('₫');
  const q='Công nợ phòng 101 tháng 10/2026';
  verdict('explicit-room',narrowed(await ask(q)),true);
  verdict('outside-room',noSum(await ask('Công nợ phòng 102 tháng 10/2026',tenant)),true);
  verdict('invalid-month',noSum(await ask('Công nợ phòng 101 tháng 13/2026')),true);
  for(const [id,question] of [
    ['shorthand','Công nợ P.101 tháng 10/2026'],
    ['comma','Công nợ phòng: 101 tháng 10/2026'],
    ['absent-language','Công nợ phòng VIP tháng 10/2026'],
    ['two-rooms','Công nợ phòng 101 và 102 tháng 10/2026'],
    ['unknown-bill','Giải thích hóa đơn HD-XYZ'],
    ['period-slash','Công nợ phòng 101 kỳ 09/2026'],
    ['month-invalid-slash','Công nợ phòng 101 kỳ 13/2026'],
    ['iso-slash','Công nợ phòng 101 tháng 2026/09'],
  ]){
    const r=await ask(question);
    if(id==='shorthand'||id==='comma')verdict(id,narrowed(r)||noSum(r),true);
    else if(id==='two-rooms')verdict(id,noSum(r)||['HD-10-101','HD-10-102'].every(code=>r.sources.some(s=>s.id===code)),true);
    else if(id==='period-slash'||id==='iso-slash')verdict(id,noSum(r)||r.answer.includes('2026-09')&&r.sources.every(s=>s.id==='HD-09-101'),true);
    else verdict(id,noSum(r),true);
  }
  const debt=await ask('Còn phòng 102 thì sao?',owner,q);
  verdict('change-room',debt.sources.length===1&&debt.sources[0].id==='HD-10-102',true);
  const cash=await ask('Thực thu của phòng 101 tháng 10/2026');
  verdict('cash-scoped',cash.sources.filter(s=>s.collection==='transactions'&&s.id.startsWith('expense_')).length,0);
  const period=await ask('Kỳ tháng 09/2026 phòng 101 còn nợ bao nhiêu?',tenant);
  verdict('paid-period',period.sources.length===0&&period.answer.includes('0 hóa đơn'),true);
}finally{store.close();}
