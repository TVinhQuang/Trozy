import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getOllamaStatus, ollamaConfig, ollamaJson } from '../../src/ai/ollama.mjs';

describe('Kết nối bộ trợ lý Ollama trên máy', () => {
  let fetchLocal;
  const prompt = { system: 'Trả JSON', prompt: 'Tổng tiền?', schema: { type: 'object' } };
  const answer = { done: true, message: { content: '{"amount":3000}' } };
  beforeEach(() => {
    vi.stubEnv('OLLAMA_HOST', 'localhost:11434');
    vi.stubEnv('TROZY_AI_MODEL', 'local-model');
    vi.stubEnv('TROZY_AI_TIMEOUT_MS', '5000');
    fetchLocal = vi.fn();
    vi.stubGlobal('fetch', fetchLocal);
  });
  afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.useRealTimers(); });

  it('Nhận diện model đã cài theo tag latest, chỉ báo các model cục bộ', async () => {
    const models = [{name:'local-model:latest'}, {name:'elsewhere',remote_model:'remote'}, {name:'item-cloud'}, null];
    fetchLocal.mockResolvedValueOnce(Response.json({models}));
    expect(await getOllamaStatus()).toMatchObject({ available: true, modelInstalled: true, models: ['local-model:latest'] });
    expect(fetchLocal).toHaveBeenCalledWith('http://localhost:11434/api/tags', expect.objectContaining({ method:'GET' }));
    fetchLocal.mockResolvedValueOnce(Response.json({models:[]}));
    expect(await getOllamaStatus()).toMatchObject({ available: true, modelInstalled: false });
    fetchLocal.mockResolvedValueOnce(Response.json({models:null}));
    expect(await getOllamaStatus()).toMatchObject({ available: false, models: [] });
  });
  it('Cấu hình sai báo lỗi ngay cả khi kiểm tra trạng thái, không gửi yêu cầu', async () => {
    vi.stubEnv('TROZY_AI_MODEL', 'something:cloud');
    expect(await getOllamaStatus()).toMatchObject({available:false, modelInstalled:false});
    await expect(ollamaJson(prompt)).rejects.toMatchObject({code:'configuration'});
    expect(fetchLocal).not.toHaveBeenCalled();
  });
  it.each([[10,100], [2500,1600]])('Gửi đúng schema, vai trò và giới hạn token cho yêu cầu %i', async (requested, expected) => {
    fetchLocal.mockResolvedValueOnce(Response.json(answer));
    expect(await ollamaJson({...prompt,maxTokens:requested})).toEqual({amount:3000});
    const [[url, options]] = fetchLocal.mock.calls;
    expect(url).toBe('http://localhost:11434/api/chat');
    expect(JSON.parse(options.body)).toMatchObject({model:'local-model',stream:false,format:prompt.schema,
      messages:[{role:'system',content:prompt.system},{role:'user',content:prompt.prompt}],options:{num_predict:expected}});
  });
  it.each([
    ['thiếu model', () => new Response('',{status:404}), 'model_missing'],
    ['lỗi dịch vụ', () => new Response('',{status:503}), 'unavailable'],
    ['JSON ngoài hỏng', () => new Response('{'), 'invalid_json'],
    ['phản hồi lỗi', () => Response.json({error:'offline'}), 'invalid_json'],
    ['hết token', () => Response.json({...answer,done_reason:'length'}), 'incomplete'],
    ['thiếu phần cuối', () => Response.json({...answer,done:false}), 'incomplete'],
    ['JSON nội dung hỏng', () => Response.json({...answer,message:{content:'?'}}), 'invalid_json'],
    ['mảng thay cho object', () => Response.json({...answer,message:{content:'[]'}}), 'invalid_json'],
    ['khai báo quá dài', () => new Response(null,{headers:{'Content-Length':'300000'}}), 'response_size'],
    ['dữ liệu thực quá dài', () => new Response(new Uint8Array(192*1024+1)), 'response_size'],
  ])('Phân loại lỗi %s', async (_label, response, code) => {
    fetchLocal.mockResolvedValueOnce(response());
    await expect(ollamaJson(prompt)).rejects.toMatchObject({code});
  });
  it('Chặn thiếu schema và yêu cầu vượt giới hạn byte trước khi gửi', async () => {
    await expect(ollamaJson({...prompt,schema:null})).rejects.toMatchObject({code:'request'});
    await expect(ollamaJson({...prompt,prompt:'ế'.repeat(22000)})).rejects.toMatchObject({code:'request_size'});
    expect(fetchLocal).not.toHaveBeenCalled();
  });
  it('Phân biệt ngắt kết nối với quá thời gian chờ cấu hình', async () => {
    fetchLocal.mockRejectedValueOnce(new TypeError('offline'));
    await expect(ollamaJson(prompt)).rejects.toMatchObject({code:'unavailable'});
    vi.useFakeTimers();
    vi.stubEnv('TROZY_AI_TIMEOUT_MS','20');
    expect(ollamaConfig().timeoutMs).toBe(100);
    fetchLocal.mockImplementationOnce((_url, {signal}) => new Promise((_resolve, reject) => {
      signal.addEventListener('abort', () => reject(new Error('aborted')), {once:true});
    }));
    const timedOut = expect(ollamaJson(prompt)).rejects.toMatchObject({code:'timeout'});
    await vi.advanceTimersByTimeAsync(100);
    await timedOut;
  });
});
