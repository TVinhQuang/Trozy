import { describe, expect, it, vi } from 'vitest';
import { createGeminiClient } from '../../src/ai/gemini.mjs';

const request = {system:'Trả kết quả JSON',prompt:'Tổng số phòng?',schema:{type:'object',properties:{count:{type:'integer'}}}};
const candidate = text => Response.json({candidates:[{finishReason:'STOP',content:{parts:[{thought:true,text:'ghi chú'},{text}]}}]});
function provider(options = {}) {
  const fetchImpl = vi.fn();
  let time = Date.UTC(2026,10,1);
  const env = {GEMINI_API_KEY:'unit-a', GEMINI_MODELS:'first,second', ...options};
  const client = createGeminiClient({env:() => env, now:() => time, fetchImpl});
  return {client,fetchImpl,advance:ms => {time += ms;}};
}

describe('Phục hồi yêu cầu Gemini qua bộ chuyển đổi giả lập', () => {
  it.each([
    ['số giây',{'Retry-After':'3'},'',3],
    ['ngày HTTP',{'Retry-After':'Sun, 01 Nov 2026 00:00:05 GMT'},'',5],
    ['nội dung phản hồi',{},'{"retryDelay":"2.5s"}',2.5],
  ])('Hết hạn mức theo %s, chờ đủ thời gian trước khi dùng lại model', async (_source,headers,body,seconds) => {
    const {client,fetchImpl,advance} = provider({GEMINI_MODELS:'first'});
    fetchImpl.mockResolvedValueOnce(new Response(body,{status:429,headers}));
    await expect(client.geminiJson(request)).rejects.toMatchObject({code:'rate_limited',status:429});
    expect(client.getStatus()).toMatchObject({available:false,cooling:[{model:'first',retryInSeconds:Math.ceil(seconds)}]});
    advance(seconds*1000-1);
    await expect(client.geminiJson(request)).rejects.toMatchObject({attemptLog:[{outcome:'cooldown'}]});
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    advance(1);
    fetchImpl.mockResolvedValueOnce(candidate('{"count":3}'));
    expect(await client.geminiJson(request)).toMatchObject({model:'first',data:{count:3}});
    expect(client.getStatus().available).toBe(true);
  });
  it.each([
    [404,'404'],[503,'503'],[200,'incomplete'],[200,'invalid_json'],
  ])('Khôi phục sau %i (%s), lưu thứ tự thử và chỉ trả dữ liệu hoàn chỉnh', async (status,outcome) => {
    const {client,fetchImpl} = provider();
    const first = status !== 200 ? new Response(null,{status}) : outcome === 'incomplete'
      ? Response.json({candidates:[{finishReason:'MAX_TOKENS'}]}) : candidate('[');
    fetchImpl.mockResolvedValueOnce(first).mockResolvedValueOnce(candidate('Kết quả {"count":4}'));
    const result = await client.geminiJson(request);
    expect(result).toMatchObject({data:{count:4},attempts:2,model:'second'});
    expect(result.attemptLog.map(r => [r.model,r.outcome])).toEqual([['first',outcome],['second','ok']]);
  });
  it('Khóa bị từ chối trên model đầu được tạm dừng cho tất cả model', async () => {
    const {client,fetchImpl} = provider({GEMINI_API_KEYS:'unit-a,unit-b'});
    fetchImpl.mockResolvedValueOnce(new Response(null,{status:403})).mockResolvedValueOnce(candidate('{"count":2}'));
    const result = await client.geminiJson(request);
    expect(result.attemptLog.map(row => [row.keySlot,row.outcome])).toEqual([['#1','auth_403'],['#2','ok']]);
    expect(client.getStatus().cooling.map(s => s.model)).toEqual(['first','second']);
    client.resetRotation();
    expect(client.getStatus().cooling).toBeUndefined();
  });
  it('Một yêu cầu sai không cần gọi lại model khác, yêu cầu sau vẫn sử dụng được', async () => {
    const {client,fetchImpl} = provider();
    fetchImpl.mockResolvedValueOnce(new Response('invalid request',{status:400}));
    await expect(client.geminiJson(request)).rejects.toMatchObject({code:'bad_request',status:400});
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    fetchImpl.mockResolvedValueOnce(candidate('{"count":0}'));
    expect((await client.geminiJson(request)).data.count).toBe(0);
  });
  it('Hủy từ phía người dùng trong lúc gửi không kích hoạt lần thử tiếp theo', async () => {
    const {client,fetchImpl} = provider();
    const controller = new AbortController();
    fetchImpl.mockImplementationOnce((_url,{signal}) => new Promise((_resolve,reject) => {
      signal.addEventListener('abort',() => reject(new Error('cancelled')),{once:true});
      controller.abort();
    }));
    await expect(client.geminiJson({...request,signal:controller.signal})).rejects.toMatchObject({code:'aborted',status:499});
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });
});
