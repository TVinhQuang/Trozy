import { it, expect, vi } from 'vitest';
import { answerQuestion } from '../../src/ai/copilot-engine.mjs';
const rooms=[{id:'a',code:'A-01',propertyId:'one'},{id:'b',code:'101',propertyId:'one'},{id:'c',code:'101',propertyId:'two'}];
const data={properties:[{id:'one'},{id:'two'}],rooms,invoices:rooms.map((r,i)=>({id:'BILL-'+(i+1),roomId:r.id,propertyId:r.propertyId,period:'2026-10',status:'issued',paid:0,total:1000000*(i+1)}))};
const ask=(question,extra={},provider)=>answerQuestion({user:{role:'landlord'},data,input:{question,...extra}},provider);
it.each(['P101','P.101','phòng: 101','P. 101','phòng số 101'])('scopes %s and the requested period',async code=>{
  expect((await ask('Công nợ '+code+' kỳ 10/2026',{propertyId:'one'})).sources.map(s=>s.id)).toEqual(['BILL-2']);
  expect((await ask('Công nợ '+code+' tháng 2026/09',{propertyId:'one'})).sources).toEqual([]);
});
it.each(['phòng VIP','phòng 101 và 102','phòng 101, 102','kỳ 13/2026','kỳ: 09/2026','09/2026','kỳ 09/2026','tháng 2026/13'])('never substitutes all rooms or months for %s',async scope=>{
  expect((await ask('Công nợ '+scope,{propertyId:'one'})).sources).toEqual([]);
});
it('asks which billing month to use instead of silently taking the first month',async()=>{
  const both=await ask('Công nợ phòng 101 tháng 9/2026 và tháng 10/2026',{propertyId:'one'});
  expect(both.sources).toEqual([]);
  expect(both.answer).toMatch(/một kỳ/);
  expect(both.answer).not.toContain('₫');
});
it('rejects a missing alphabetic invoice code',async()=>{
  expect((await ask('Giải thích hóa đơn HD-XYZ')).sources).toEqual([]);
});
it.each(['tháng 13/2026','tháng 0','2026-00','tháng 12/26','tháng 99 năm 2026'])('asks for a valid month for %s instead of totaling all invoices',async text=>{
  const provider={llmJson:vi.fn(),isProviderError:()=>false};
  const answer=await ask('Công nợ '+text,{},provider);
  expect(answer.sources).toEqual([]);
  expect(answer.answer).toMatch(/tháng|kỳ/i);
  expect(provider.llmJson).not.toHaveBeenCalled();
});
it('narrows a hyphenated code and refuses a nonexistent room',async()=>{
  expect((await ask('Công nợ phòng A-01')).sources.map(s=>s.id)).toEqual(['BILL-1']);
  expect((await ask('Công nợ phòng AB-999')).sources).toEqual([]);
});
it('requires clarification for duplicate codes and supports an explicit property',async()=>{
  const answer=await ask('Công nợ phòng 101');
  expect(answer.answer).toMatch(/cơ sở/);
  expect(answer.sources).toEqual([]);
  expect((await ask('Công nợ phòng 101',{propertyId:'two'})).sources.map(s=>s.id)).toEqual(['BILL-3']);
});
it('uses the room in the new question over old conversation history',async()=>{
  const answer=await ask('Còn phòng A-01 thì sao?',{history:[{role:'user',content:'Công nợ phòng 101'}]});
  expect(answer.sources.map(s=>s.id)).toEqual(['BILL-1']);
});
it('matches an invoice ID as a whole, not a prefix',async()=>{
  const reply=await ask('Giải thích hóa đơn BILL-10');
  expect(reply.sources).toEqual([]);
});
