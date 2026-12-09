import { EventEmitter } from 'node:events';
import { existsSync } from 'node:fs';
import { PassThrough } from 'node:stream';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createMeterReader, meterReaderModelDigests, meterReaderStatus } from '../../src/ai/meter-reader.mjs';
import { image } from '../fixtures/manual-meter-fixture.mjs';
import { corners, ready } from '../fixtures/meter-readout.mjs';

describe('Giao thức xử lý ảnh giữa Node và tiến trình OCR', () => {
  const input = { mode:'auto', utility:'water', bytes:image, mime:'image/png' };
  const capabilities = () => ({ automaticAvailable:true, readerAvailable:true, locatorAvailable:true });
  beforeEach(() => vi.stubEnv('TROZY_METER_READER_ENABLED','false'));
  afterEach(() => vi.unstubAllEnvs());
  function processDouble(onRequest) {
    const requests = [], directories = [];
    function spawnImpl(_exe, _args, options) {
      const child = Object.assign(new EventEmitter(), {
        stdout:new PassThrough(), stderr:new PassThrough(), stdin:new PassThrough(), killed:false,
        kill() { child.killed = true; queueMicrotask(() => child.emit('close',1)); },
      });
      directories.push(options.env.TMP);
      let data = '';
      child.stdin.on('data', chunk => { data += chunk.toString(); });
      child.stdin.on('end', () => {
        const payload = JSON.parse(data);
        requests.push(payload);
        onRequest(payload, child);
      });
      return child;
    }
    return { spawnImpl, requests, directories };
  }
  function reply(child, text) {
    const middle = Math.floor(text.length/2);
    child.stdout.write(text.slice(0,middle));
    child.stdout.end(text.slice(middle));
    child.emit('close',0);
  }
  it.each(['water','electric'])('Truyền khung camera, nhận JSON qua nhiều khối và dọn thư mục đọc %s', async utility => {
    const proc = processDouble((payload, child) => reply(child,JSON.stringify({ok:true,result:ready(payload)})));
    const service = createMeterReader({spawnImpl:proc.spawnImpl,status:capabilities});
    const guideBox = {left:.2,top:.2,width:.5,height:.3};
    const response = await service.run({...input, utility, guideBox});
    expect(proc.requests).toEqual([{protocol:1,mode:'auto',utility,profile:null,image:image.toString('base64'),guideBox}]);
    expect(response.reading).toMatchObject({integerValue:13010,unit:utility === 'water' ? 'm3' : 'kWh'});
    expect(existsSync(proc.directories[0])).toBe(false);
  });
  it.each([
    ['ảnh không đọc được',JSON.stringify({ok:false,code:'invalid_image'}),422],
    ['đầu ra bị cắt','{"ok":',503],
    ['thiếu thông tin model',JSON.stringify({ok:true,result:{width:100,height:100,warnings:[]}}),503],
    ['đầu ra quá dài','x'.repeat(192*1024+1),503],
  ])('Dọn tiến trình khi %s và tiếp nhận được yêu cầu đọc mới', async (_label, text, status) => {
    let attempts = 0;
    const proc = processDouble((payload,child) => reply(child,++attempts === 1 ? text : JSON.stringify({ok:true,result:ready(payload)})));
    const service = createMeterReader({spawnImpl:proc.spawnImpl,status:capabilities});
    await expect(service.run(input)).rejects.toMatchObject({status});
    await expect(service.run(input)).resolves.toMatchObject({status:'ready'});
    expect(proc.directories.every(dir => !existsSync(dir))).toBe(true);
  });
  it('Đang đọc thì báo bận, người dùng hủy chỉ kết thúc lượt đọc hiện hành', async () => {
    let started;
    const running = new Promise(resolve => { started = resolve; });
    const proc = processDouble(started);
    const service = createMeterReader({spawnImpl:proc.spawnImpl,status:capabilities});
    const controller = new AbortController();
    const cancelled = expect(service.run(input,{signal:controller.signal})).rejects.toMatchObject({status:499});
    await running;
    await expect(service.run(input)).rejects.toMatchObject({status:429});
    controller.abort();
    await cancelled;
    expect(existsSync(proc.directories[0])).toBe(false);
  });
  it('Loại ảnh sai, vùng số thiếu và bộ đọc bị tắt được báo trước khi tạo tiến trình', async () => {
    const spawnImpl = vi.fn();
    const service = createMeterReader({spawnImpl});
    expect(meterReaderStatus('water').automaticAvailable).toBe(false);
    await expect(service.run(input)).rejects.toMatchObject({status:503});
    await expect(service.run({...input,mime:'image/jpeg'})).rejects.toMatchObject({status:415});
    await expect(service.run({...input,guideBox:{left:1,top:0,width:1,height:1}})).rejects.toMatchObject({status:400});
    await expect(service.run({...input,mode:'read',digits:4,decimals:4,corners})).rejects.toMatchObject({status:400});
    await expect(service.run({...input,mode:'locate',profile:{digits:3,decimals:3}})).rejects.toMatchObject({status:400});
    expect(spawnImpl).not.toHaveBeenCalled();
  });
  it.each(['electric','water'])('Tìm vùng trên đồng hồ %s và chuyển đúng tọa độ đã chọn sang lượt đọc', async utility => {
    const profile = {digits:6,decimals:1};
    const proc = processDouble((payload,child) => {
      const result = payload.mode === 'locate' ? {
        width:240,height:90,status:'selected',warnings:[],candidates:[{corners,confidence:.91}],
        modelDigest:meterReaderModelDigests(utility).locatorDigest,
      } : ready({...payload,profile:{digits:payload.digits,decimals:payload.decimals}});
      reply(child,JSON.stringify({ok:true,result}));
    });
    const service = createMeterReader({spawnImpl:proc.spawnImpl,status:capabilities});
    const located = await service.run({...input,utility,mode:'locate',profile});
    const result = await service.run({...input,utility,mode:'read',corners:located.candidates[0].corners,...profile});
    expect(proc.requests[0]).toMatchObject({mode:'locate',profile});
    expect(proc.requests[1]).toMatchObject({mode:'read',corners,digits:6,decimals:1});
    expect(result.reading).toMatchObject({digits:'130104',integerValue:13010});
  });
  it.each([['electric','paddleocr'],['water','visionstate']])('Báo khả năng tự động theo bộ định vị và bộ đọc %s đã cài', (utility,engine) => {
    vi.stubEnv('TROZY_METER_READER_ENABLED','true');
    const status = meterReaderStatus(utility);
    expect(status).toMatchObject({engine,available:status.readerAvailable,mechanicalOnly:true});
    expect(status.automaticAvailable).toBe(status.readerAvailable && status.locatorAvailable);
    expect(status.message).toContain(status.readerAvailable ? 'Đối chiếu' : 'nhập tay');
  });
});
