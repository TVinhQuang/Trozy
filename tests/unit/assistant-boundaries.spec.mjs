import { afterEach, describe, expect, it, vi } from 'vitest';
import { workerGemini } from '../../src/ai/llm.mjs';
import { classifyMaintenance } from '../../src/ai/maintenance-engine.mjs';
import { scopeInput, validateResult } from '../../src/backend/ai-scope.mjs';
import { fixture, owner, scope } from './fixture.mjs';

describe('Phạm vi dữ liệu và gợi ý của trợ lý', () => {
  afterEach(() => vi.unstubAllGlobals());
  function twoRooms() {
    const store = fixture();
    store.put('properties',{id:'p2',ownerId:owner.id});
    store.put('rooms',{id:'r2',propertyId:'p2',ownerId:owner.id});
    store.put('rooms',{id:'r3',propertyId:'p1',ownerId:owner.id});
    store.put('assets',{...scope,id:'fan',name:'Quạt'});
    store.put('assets',{...scope,id:'lamp',roomId:'r3'});
    store.put('invoices',{...scope,id:'room-one-invoice',period:'2026-11'});
    store.put('invoices',{...scope,id:'room-three-invoice',roomId:'r3',period:'2026-11'});
    return store;
  }
  it('Chọn cơ sở và phòng giới hạn phòng, tài sản, hóa đơn và giữ đúng lịch sử hội thoại', () => {
    const store = twoRooms();
    const query = {propertyId:'p1',roomId:'r1',period:'2026-11',question:'  Phòng có gì? ',history:[{role:'user',content:'  Phòng 101 '},{role:'assistant',content:'Đã chọn.'}]};
    const {data,input} = scopeInput(store,owner,'B01',query);
    expect(data.properties.map(r => r.id)).toEqual(['p1']);
    expect(data.rooms.map(r => r.id)).toEqual(['r1']);
    expect(data.assets.map(r => r.id)).toEqual(['fan']);
    expect(data.invoices.map(r => r.id)).toEqual(['room-one-invoice']);
    expect(input).toMatchObject({question:'Phòng có gì?',history:[{role:'user',content:'Phòng 101'},{role:'assistant',content:'Đã chọn.'}]});
    expect(query.history[0].content).toBe('  Phòng 101 ');
    expect(() => scopeInput(store,owner,'B01',{...query,history:[{role:'unknown',content:'Hi'}]})).toThrow(/Lịch sử/);
    expect(() => scopeInput(store,owner,'B01',{...query,propertyId:'p2'})).toThrow(/cơ sở/);
    expect(() => scopeInput(store,owner,'B01',{...query,period:'2026-13'})).toThrow(/YYYY-MM/);
  });
  it('Phiếu bảo trì yêu cầu tài sản thuộc phòng và gợi ý hợp lệ phải chờ chủ nhà xác nhận', () => {
    const store = twoRooms();
    const query = {description:' Quạt trần có tiếng ồn ',title:' Quạt trần ',roomId:'r1',assetId:'fan'};
    expect(scopeInput(store,owner,'B04',query).input).toMatchObject({title:'Quạt trần',description:'Quạt trần có tiếng ồn'});
    expect(() => scopeInput(store,owner,'B04',{...query,roomId:'r3'})).toThrow(/Tài sản/);
    const proposal = {feature:'B04',category:'Thiết bị',priority:'normal',confidence:85};
    expect(validateResult('B04',proposal,{}).requiresConfirmation).toBe(true);
    expect(() => validateResult('B04',{...proposal,confidence:null},{})).toThrow(/Phân loại/i);
  });
  it('Nguồn trích dẫn chỉ xuất hiện một lần, thông báo nháp chỉ nhắm đến phòng trong phạm vi', () => {
    const {data} = scopeInput(twoRooms(),owner,'B01',{roomId:'r1',question:'Thông tin phòng'});
    const source = {collection:'rooms',id:'r1',label:'Phòng 101',excerpt:'x'.repeat(1001)};
    const result = {feature:'B01',answer:'Phòng 101',sources:[source,source,null,{...source,id:'r2'},{collection:'absent',id:'r1'}],
      draft:{title:'Nhắc việc',body:'Kiểm tra quạt',roomIds:['r1','r2']}};
    const filtered = validateResult('B01',result,data);
    expect(filtered.sources).toEqual([{...source,page:'rooms',excerpt:'x'.repeat(1000)}]);
    expect(filtered.draft.roomIds).toEqual(['r1']);
    expect(validateResult('B01',{...result,draft:{title:0}},data)).not.toHaveProperty('draft');
  });
  it('Model có thể gợi ý tiêu đề nhưng ưu tiên của phiếu có tia lửa vẫn là khẩn cấp', async () => {
    const input = {description:'Ổ cắm bốc khói và có tia lửa.',assetId:'fan',roomId:'r1'};
    const data = {rooms:[{id:'r1'}],assets:[{id:'fan',roomId:'r1',name:'Quạt trần'}]};
    const answer = {category:'Khác',priority:'low',confidence:81.5,suggestedTitle:' Kiểm tra ổ cắm ',reasons:['Đã nhận mô tả'],suggestedSteps:['Bước do model đề xuất']};
    const model = {llmJson:vi.fn().mockResolvedValue({data:answer,engine:'gemini',model:'test'}),isProviderError:() => false};
    const result = await classifyMaintenance({user:owner,data,input},model);
    expect(result).toMatchObject({engine:'gemini',category:'Điện',priority:'urgent',confidence:82,suggestedTitle:'Kiểm tra ổ cắm',requiresConfirmation:true});
    expect(result.suggestedSteps).not.toContain(answer.suggestedSteps[0]);
    expect(JSON.parse(model.llmJson.mock.calls[0][0].prompt).asset).toContain('Quạt trần');
    model.llmJson.mockResolvedValueOnce({data:{...answer,reasons:[null]}});
    expect(await classifyMaintenance({user:owner,data,input},model)).toMatchObject({engine:'rules',priority:'urgent'});
  });
  it('Worker gửi yêu cầu văn bản và ảnh hợp đồng qua cùng cấu hình Gemini, dừng gọi khi tắt', async () => {
    const env = {GEMINI_API_KEY:'unit-key',GEMINI_MODELS:'fixture'};
    const fetch = vi.fn().mockImplementation(async () => Response.json({candidates:[{finishReason:'STOP',content:{parts:[{text:'{"room":"101"}'}]}}]}));
    vi.stubGlobal('fetch',fetch);
    const options = {system:'Trích trường',prompt:'Số phòng',schema:{type:'object',properties:{room:{type:'string'}}}};
    const provider = workerGemini(env);
    expect(provider.getStatus().available).toBe(true);
    expect(await provider.llmJson(options)).toMatchObject({engine:'gemini',model:'fixture',data:{room:'101'}});
    const bytes = Buffer.from('sample');
    expect(await provider.contractFields({...options,bytes,mime:'image/png'})).toMatchObject({data:{room:'101'}});
    expect(JSON.parse(fetch.mock.calls[1][1].body).contents[0].parts).toContainEqual({inlineData:{mimeType:'image/png',data:bytes.toString('base64')}});
    env.TROZY_AI_ENABLED = 'false';
    expect(provider.getStatus()).toMatchObject({available:false,modelInstalled:false});
    for (const method of ['llmJson','contractFields']) await expect(provider[method](options)).rejects.toMatchObject({code:'disabled',status:503});
    expect(fetch).toHaveBeenCalledTimes(2);
  });
  it('Nhà cung cấp mở rộng chỉ nhận bản sao dữ liệu, tệp và tham số đã cấp quyền', async () => {
    vi.resetModules();
    const {registerExtension,extensionCapabilities,runExtension} = await import('../../src/backend/extensions.mjs');
    const input = {user:{id:'owner'},data:{rooms:['r1']},input:{roomId:'r1'},file:{bytes:Buffer.from('abc'),type:'text/plain'}};
    expect(extensionCapabilities().B05).toBe(false);
    await expect(runExtension('B05',input)).rejects.toMatchObject({status:501});
    expect(() => registerExtension('B03',() => {})).toThrow(TypeError);
    registerExtension('B05',copy => {
      copy.data.rooms.pop();
      copy.user.id = 'changed';
      copy.input.roomId = 'changed';
      copy.file.bytes[0] = 0;
      return copy.file.type;
    });
    expect(extensionCapabilities().B05).toBe(true);
    expect(await runExtension('B05',input)).toBe('text/plain');
    expect(input).toMatchObject({user:{id:'owner'},data:{rooms:['r1']},input:{roomId:'r1'},file:{bytes:Buffer.from('abc')}});
  });
});
