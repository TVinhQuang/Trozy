import { expect, it, vi } from 'vitest';
import { createGeminiClient } from '../../src/ai/gemini.mjs';

const meter = { utility: 'water', mime: 'image/png', bytes: Buffer.from('fixture'), width: 300, height: 100 };
const clear = { readable: true, uncertain: false, reading: 123, unit: 'm3', reason: 'Đủ phần nguyên' };

function visionFixture(data) {
  const fetchImpl = vi.fn(async () => Response.json({
    candidates: [{ finishReason: 'STOP', content: { parts: [{ text: JSON.stringify(data) }] } }],
  }));
  return { client: createGeminiClient({ env: () => ({ GEMINI_API_KEY: 'fixture', GEMINI_MODELS: 'm1' }), fetchImpl }), fetchImpl };
}

it.each([
  ['water', 'm3', 0], ['electric', 'kWh', 999999999],
])('UC28 · giữ phần nguyên ở biên cho %s', async (utility, unit, reading) => {
  const { client } = visionFixture({ ...clear, unit, reading });
  const proposal = await client.geminiVisionMeter({ ...meter, utility });
  expect(proposal).toMatchObject({ status: 'ready', reading: { unit, integerValue: reading, fractionalDigits: '' } });
});

it.each([
  { readable: false }, { uncertain: true }, { uncertain: undefined }, { uncertain: 'false' },
  { unit: 'kWh' }, { reading: 123.5 }, { reading: -1 }, { reading: 1000000000 }, { reading: '123' },
])('UC28 · dữ liệu mô hình thiếu căn cứ phải chuyển chủ trọ xem lại (%j)', async override => {
  const { client } = visionFixture({ ...clear, ...override });
  const proposal = await client.geminiVisionMeter(meter);
  expect(proposal).toMatchObject({ status: 'needs_review', reading: null, confidence: 0 });
  expect(proposal.warnings.length).toBeGreaterThan(0);
});

it.each([
  [{ bytes: Buffer.alloc(0) }, 400], [{ mime: 'image/gif' }, 415], [{ utility: 'other' }, 400],
])('UC28 · đầu vào sai bị chặn trước khi gọi mô hình (%#)', async (override, status) => {
  const { client, fetchImpl } = visionFixture(clear);
  await expect(client.geminiVisionMeter({ ...meter, ...override })).rejects.toMatchObject({ code: 'request', status });
  expect(fetchImpl).not.toHaveBeenCalled();
});

const env={GEMINI_API_KEY:'fixture',GEMINI_MODELS:'vision'};
const service=fetchImpl=>createGeminiClient({env:()=>env,fetchImpl});
const completion=parts=>({candidates:[{finishReason:'STOP',content:{parts}}]});

it.each([
 [{},'incomplete'],
 [completion([]),'incomplete'],
 [completion([null,{}]),'incomplete'],
 [completion([{thought:true,text:JSON.stringify(clear)}]),'incomplete'],
 [completion([{text:'x'.repeat(32001)}]),'incomplete'],
 [completion([{text:'[]'}]),'invalid_json'],
 [completion([{text:'```json\nnot valid'}]),'invalid_json'],
])('UC28 · không tin phản hồi thiếu kết quả cuối cùng (%#)',async(payload,code)=>{
 await expect(service(async()=>Response.json(payload)).geminiVisionMeter(meter)).rejects.toMatchObject({code});
});

it('UC28 · nhận JSON có hàng rào Markdown và bỏ phần suy luận của mô hình',async()=>{
 const parts=[{thought:true,text:'private'},{text:'```json\n'+JSON.stringify(clear)+'\n```'}];
 const result=await service(async()=>Response.json(completion(parts))).geminiVisionMeter(meter);
 expect(result.reading.integerValue).toBe(123);
 expect(JSON.stringify(result)).not.toContain('private');
});

it.each([
 ()=>new Response('ok',{headers:{'content-length':'300000'}}),
 ()=>new Response('a'.repeat(300000)),
 ()=>({ok:true,text:async()=>'x'.repeat(300000)}),
])('UC28 · hạn chế kích thước phản hồi dù máy chủ không khai báo trước (%#)',async response=>{
 await expect(service(response).geminiVisionMeter(meter)).rejects.toMatchObject({code:'response_size'});
});

it.each([
 ['',''],['','not-a-date'],['','2099-01-01T00:00:00Z'],['{"retryDelay":"5.5s"}',''],['{"retryDelay":"0s"}','']
])('UC28 · hết hạn mức thì ngừng gọi cho tới khi hồi phục (%#)',async(body,retry)=>{
 const run=vi.fn(async()=>new Response(body,{status:429,headers:{'retry-after':retry}}));
 const client=service(run);
 await expect(client.geminiVisionMeter(meter)).rejects.toMatchObject({status:429});
 await expect(client.geminiVisionMeter(meter)).rejects.toMatchObject({status:429});
 expect(run).toHaveBeenCalledOnce();
});

it.each(['before','during'])('UC28 · hủy khi đóng dịch vụ ở thời điểm %s',async phase=>{
 const controller=new AbortController();
 if(phase==='before')controller.abort();
 const send=vi.fn(async()=>{controller.abort();throw new Error('cancel');});
 await expect(service(send).geminiVisionMeter({...meter,signal:controller.signal})).rejects.toMatchObject({status:499});
 expect(send).toHaveBeenCalledTimes(phase==='before'?0:1);
});

it('UC28 · không dùng lại đề xuất khi hết thời gian hoặc yêu cầu bị từ chối',async()=>{
 const hung=service((_url,{signal})=>new Promise((_resolve,reject)=>signal.addEventListener('abort',()=>reject(new Error('timeout')))));
 await expect(hung.geminiVisionMeter({...meter,timeoutMs:120})).rejects.toMatchObject({status:504});
 await expect(service(()=>new Response('bad request',{status:400})).geminiVisionMeter(meter)).rejects.toMatchObject({status:400});
});

it('UC28 · kiểm tra cấu hình dùng chung trước khi gửi dữ liệu',async()=>{
 const {geminiConfig,toGeminiSchema}=await import('../../src/ai/gemini.mjs');
 expect(geminiConfig({...env,GEMINI_MODELS:'models/vision,vision',TROZY_GEMINI_TIMEOUT_MS:'NaN',TROZY_GEMINI_COOLDOWN_MS:'x',TROZY_GEMINI_API_MODE:'vertex'}))
  .toMatchObject({models:['vision'],timeoutMs:45000,cooldownMs:65000,apiMode:'vertex'});
 expect(()=>geminiConfig({...env,GEMINI_MODELS:'invalid/name'})).toThrow();
 expect(toGeminiSchema([null,{type:'integer'}])).toEqual([null,{type:'integer'}]);
 const client=service(()=>{throw Error('no fetch')});
 await expect(client.geminiJson({})).rejects.toMatchObject({status:400});
 await expect(client.geminiJson({system:'',schema:{},prompt:'x'.repeat(150000)})).rejects.toMatchObject({code:'request_size'});
});
