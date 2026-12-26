import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createMeterAutomaticService } from '../../src/backend/meter-automatic.mjs';
import { createMeterReaderService } from '../../src/backend/meter-reader-service.mjs';
import { fixture } from '../fixtures/manual-meter-fixture.mjs';

describe('Hàng đợi đọc ảnh của chủ trọ', () => {
  let testData, reader, queue, closeStore;
  beforeEach(() => {
    vi.useFakeTimers();
    testData = fixture({ after: cleanup => { closeStore = cleanup; } });
    reader = createMeterReaderService(testData.store,{visionEnabled:()=>true});
    vi.spyOn(reader, 'automatic');
    queue = createMeterAutomaticService(testData.store, reader, { maxAttempts: 1, retryMs: 1000 });
  });
  afterEach(async () => {
    await queue.close();
    closeStore();
    vi.useRealTimers();
  });

  function submit() {
    const request = testData.request('water');
    const receipt = testData.service.submitPhotos(testData.tenant, request);
    queue.enqueue(receipt.id);
    return { id: receipt.id, fileId: request.photos[0].fileId };
  }


  it.each([[422, 'retake', /chụp lại/i], [409, 'needs_review', /thay đổi/i], [503, 'unavailable', /chưa sẵn sàng/i]])(
    'Lỗi bộ đọc %i giữ cả ảnh lẫn dữ liệu nghiệp vụ và trả về %s', async (status, expected, reason) => {
      const { store, owner } = testData;
      reader.automatic.mockRejectedValue(Object.assign(new Error('test reader'), { status }));
      const readings = store.list('readings'), invoices = store.list('invoices');
      const { id, fileId } = submit();
      expect(queue.get(owner, id, fileId).status).toBe('queued');
      await vi.advanceTimersByTimeAsync(20);
      expect(queue.get(owner, id, fileId)).toMatchObject({ status: expected, proposal: null, reason: expect.stringMatching(reason) });
      expect(store.get('meterSubmissions', id)).toMatchObject({ status: 'pending', photos: [{ fileId }] });
      expect(store.list('readings')).toEqual(readings);
      expect(store.list('invoices')).toEqual(invoices);
    });

  it('Gemini trả 429 thì dừng đúng hạn và chỉ xếp lại khi chủ trọ yêu cầu', async () => {
    const { owner } = testData;
    reader.automatic.mockRejectedValueOnce(Object.assign(new Error('busy'), { status: 429 }))
      .mockRejectedValueOnce(Object.assign(new Error('unavailable'), { status: 503 }));
    const { id, fileId } = submit();
    await vi.advanceTimersByTimeAsync(50);
    expect(queue.get(owner,id,fileId).status).toBe('unavailable');
    expect(queue.retry(owner,id,{fileId,version:1}).status).toBe('queued');
    expect(queue.revision(owner)).toHaveLength(1);
    expect(reader.automatic).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1000);
    expect(reader.automatic).toHaveBeenCalledTimes(2);
    expect(queue.get(owner, id, fileId)).toMatchObject({ status: 'unavailable', proposal: null });
  });

  it('Gửi lại khi đang chờ chỉ có một tác vụ và đúng một lượt gọi',async()=>{
    const {id,fileId}=submit();
    const {store,owner}=testData;
    const revision=queue.revision(owner);
    queue.enqueue(id);
    expect(queue.revision(owner)).toEqual(revision);
    expect(queue.retry(owner,id,{fileId,version:1}).status).toBe('queued');
    expect(queue.get(owner,id).fileId).toBe(fileId);
    reader.automatic.mockRejectedValueOnce(Object.assign(new Error('offline'),{status:503}));
    await vi.advanceTimersByTimeAsync(50);
    expect(reader.automatic).toHaveBeenCalledOnce();
    expect(store.db.prepare('SELECT attempts FROM meter_reader_jobs').get().attempts).toBe(1);
  });

  it('Tắt Gemini trước khi bắt đầu giữ ảnh để nhập tay',async()=>{
    const {id}=submit();
    vi.spyOn(reader,'enabled').mockReturnValue(false);
    await vi.advanceTimersByTimeAsync(50);
    expect(queue.get(testData.owner,id).status).toBe('unavailable');
    expect(reader.automatic).not.toHaveBeenCalled();
    expect(testData.store.get('meterSubmissions',id).status).toBe('pending');
  });

  it('Sau khi hết lượt thử thì không gọi thêm dù hàng đợi còn tác vụ',async()=>{
    const {id}=submit();
    testData.store.db.prepare('UPDATE meter_reader_jobs SET attempts=1').run();
    await vi.advanceTimersByTimeAsync(50);
    expect(reader.automatic).not.toHaveBeenCalled();
    expect(queue.get(testData.owner,id).status).toBe('unavailable');
  });

  it('Ảnh cũ chưa có tác vụ có thể được chủ yêu cầu đọc, người thuê không thể đọc',()=>{
    const {service,tenant,owner,request}=testData;
    const photo=request('water'),fileId=photo.photos[0].fileId;
    const {id}=service.submitPhotos(tenant,photo);
    expect(queue.get(owner,id)).toMatchObject({fileId,status:'unavailable',proposal:null});
    expect(()=>queue.retry(tenant,id,{fileId,version:1})).toThrow(/chủ nhà/);
    expect(()=>queue.retry(owner,id,{fileId,version:2})).toThrow(/thay đổi/);
    expect(queue.retry(owner,id,{fileId,version:1}).status).toBe('queued');
  });
});
