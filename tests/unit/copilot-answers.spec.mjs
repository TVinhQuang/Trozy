import { beforeEach, describe, expect, it, vi } from 'vitest';
import { answerQuestion } from '../../src/ai/copilot-engine.mjs';
import { dataFor } from '../../src/backend/domain.mjs';
import { fixture, owner, scope } from './fixture.mjs';

describe('Đối chiếu câu trả lời của trợ lý với sổ phòng', () => {
  let data;
  beforeEach(() => {
    const store = fixture();
    const put = (collection,id,fields) => store.put(collection,{...scope,id,...fields});
    put('invoices','nov',{period:'2026-11',status:'issued',total:900000,paid:125000,dueDate:'2026-11-25'});
    put('invoices','oct',{period:'2026-10',status:'issued',total:100000,paid:100000,dueDate:'2026-10-25'});
    put('invoices','draft',{period:'2026-11',status:'draft',total:1000000,paid:0,dueDate:'2026-11-25'});
    put('deposits','held',{type:'receipt',amount:500000});
    put('deposits','returned',{type:'refund',amount:150000});
    put('payments','receipt',{kind:'receipt',amount:125000,appliedAmount:125000,date:'2026-11-05'});
    put('issues','open',{status:'progress',title:'Đèn hỏng',priority:'normal'});
    put('issues','old',{status:'closed',title:'Ổ khóa đã sửa',priority:'normal'});
    put('documents','rules',{name:'Quy định giờ nghỉ',content:'Giữ yên lặng sau 22 giờ.',category:'rules',visibility:'all'});
    data = dataFor(store,owner);
  });
  const ask = (question,input={},provider) => answerQuestion({user:owner,data,input:{question,...input}},provider);
  it.each([
    ['Thiết bị hỏng ở phòng 101?', 'Đèn hỏng', ['open']],
    ['Tháng 11/2026 còn nợ bao nhiêu?', '775.000', ['nov']],
    ['Thực thu tháng 11/2026?', '125.000', ['receipt']],
    ['Giải thích hóa đơn mới nhất', '775.000', ['nov']],
    ['Cọc đang giữ bao nhiêu?', '350.000', ['held','returned']],
    ['Nội quy về giờ giấc?', 'Giữ yên lặng sau 22 giờ.', ['rules']],
    ['Thông tin hợp đồng phòng 101', '3.500.000', ['c1']],
  ])('%s', async (question,expected,sourceIds) => {
    const result = await ask(question);
    expect(result.answer).toContain(expected);
    expect(result.sources.map(s => s.id).sort()).toEqual([...sourceIds].sort());
  });
  it('Kỳ trong câu hỏi nối tiếp có thể thay đổi kỳ trước đó, giữ đúng khoản nợ', async () => {
    const result = await ask('Còn tháng 11/2026?',{history:[{role:'user',content:'Tháng 10/2026 còn nợ bao nhiêu?'}]});
    expect(result.answer).toContain('775.000');
    expect(result.sources.map(s => s.id)).toEqual(['nov']);
  });
  it('Bản nháp nhắc nợ chỉ chọn phòng có hóa đơn chưa thanh toán', async () => {
    const result = await ask('Soạn thông báo nhắc thanh toán tháng 11/2026');
    expect(result.draft).toMatchObject({kind:'invoice',roomIds:['r1'],body:expect.stringContaining('775.000')});
    expect(result.sources.map(s => s.id)).toEqual(['nov']);
  });
  it('Người thuê hỏi thông tin trong tài liệu, chỉ trả trích dẫn mà người đó được xem', async () => {
    const other = {id:'other',propertyId:'p1',roomId:'other-room',tenantId:'t2'};
    data.documents.push({...other,name:'Ghi chú riêng',category:'other',visibility:'landlord',content:'Tủ giày tại kho riêng.'});
    data.documents.push({...scope,id:'guide',name:'Sổ tay',category:'other',visibility:'all',content:'Tủ giày ở sảnh tầng 1.'});
    const provider = {isProviderError:() => false,llmJson:vi.fn().mockResolvedValue({engine:'gemini',model:'unit',
      data:{answer:'Tủ giày ở sảnh tầng 1.',sourceIds:['documents:guide'],suggestions:['Xem sổ tay']}})};
    const user = {id:'user101',role:'tenant',tenantId:'t1'};
    const result = await answerQuestion({user,data,input:{question:'Tủ giày đặt ở đâu?'}},provider);
    expect(result).toMatchObject({engine:'gemini',answer:'Tủ giày ở sảnh tầng 1.',suggestions:['Xem sổ tay']});
    expect(result.sources.map(s => s.id)).toEqual(['guide']);
    expect(provider.llmJson.mock.calls[0][0].prompt).not.toContain('kho riêng');
  });
  it('Lời dẫn của model bổ sung cho kết quả tra cứu nếu đúng nguồn, sai số liệu thì dùng kết quả tại máy', async () => {
    const provider = {getStatus:() => ({available:true}),isProviderError:() => false,llmJson:vi.fn()};
    const response = intro => ({engine:'gemini',model:'test',data:{intro,sourceIds:['invoices:nov']}});
    const input = 'Tháng 11/2026 còn nợ bao nhiêu?';
    provider.llmJson.mockResolvedValueOnce(response('Số tiền còn phải thu của kỳ này.'))
      .mockResolvedValueOnce(response('Số tiền còn thiếu là 999999.'));
    const valid = await ask(input,{},provider);
    expect(valid).toMatchObject({engine:'gemini',answer:expect.stringContaining('775.000')});
    const mismatch = await ask(input,{},provider);
    expect(mismatch.engine).toBe('local');
    expect(mismatch.answer).toContain('775.000');
    expect(mismatch.answer).not.toContain('999999');
  });
});
