import '../qa-doclap-20261213/runtime.mjs';
import {openStore,safeUser} from '../../../src/backend/db.mjs';
import {seedDemo} from '../../../src/backend/seed.mjs';
import {scopeInput} from '../../../src/backend/ai-scope.mjs';
import {answerQuestion} from '../../../src/ai/copilot-engine.mjs';
const store=openStore(':memory:');
try{
 seedDemo(store);
 const owner=store.account('owner_demo'),tenant=store.account('user_tenant');
 const ask=async(question,expectation,propertyId='property_01',user=owner,last='')=>{
   const history=last?[{role:'user',content:last}]:[];
   const {input,data}=scopeInput(store,user,'B01',{question,propertyId,history});
   const r=await answerQuestion({user:safeUser(user),input,data});
   const ids=r.sources.map(s=>s.id);
   const cents=r.answer.replace(/[.\s\u00a0]/g,'');
   const clarify=!ids.length&&!cents.includes('₫')&&!r.draft;
   const pass=expectation==='clarify'?clarify:
     expectation==='room101'?clarify||(ids.length===1&&ids[0]==='HD-10-101'&&cents.includes('2037500₫')):
     expectation==='september'?clarify||(!ids.length&&cents.includes('0₫')&&r.answer.includes('2026-09')):
     expectation==='room102'?ids.length===1&&ids[0]==='HD-10-102'&&cents.includes('4815500₫'):
     expectation==='vacant'?ids.length===3&&ids.every(id=>store.get('rooms',id)?.status==='vacant'):
     expectation==='all'?ids.length===3&&cents.includes('12424500₫'):false;
   console.log(JSON.stringify({role:user.role,question,propertyId,last,expectation,answer:r.answer.slice(0,240),ids,pass}));
   if(!pass)process.exitCode=1;
 };
 const q='Công nợ phòng 101 tháng 10/2026';
 await ask(q,'room101');
 await ask('Công nợ phòng 101 tháng 10/2026','room101','property_01',tenant);
 await ask('Công nợ phòng 102 tháng 10/2026','clarify','property_01',tenant);
 await ask('Công nợ phòng 101 tháng 10/2026','clarify','property_02');
 await ask('Còn phòng 102 thì sao?','room102','property_01',owner,q);
 await ask('Còn tháng 9/2026 thì sao?','september','property_01',owner,q);
 await ask('Công nợ tất cả các phòng tháng 10/2026','all');
 await ask('Phòng trống','vacant');
 await ask('Phòng nào còn trống?','vacant');
 for(const room of ['P 101','phòng #101','phòng số: 101','phòng 101A','phòng 00101','phòng 101 hoặc 102','phòng 101 đến 102','phòng 101 + 102']){
  await ask('Công nợ '+room+' tháng 10/2026',['P 101','phòng #101','phòng số: 101'].includes(room)?'room101':'clarify');
 }
 for(const period of ['T9/2026','09-2026','tháng 9 năm 2026','kỳ 09/2026','từ tháng 9 đến tháng 10/2026','tháng 10/2026 và 09/2026','tháng 02/0000']){
  await ask('Công nợ phòng 101 '+period,/đến|và|0000/.test(period)?'clarify':'september');
 }
}finally{store.close();}
