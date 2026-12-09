import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createMeterAutomaticService } from '../../src/backend/meter-automatic.mjs';
import { createMeterReaderService } from '../../src/backend/meter-reader-service.mjs';
import { fixture } from '../fixtures/manual-meter-fixture.mjs';

describe('Hàng đợi đọc ảnh của chủ trọ', () => {
  let testData, reader, queue, closeStore;
  const profile = { roomId: 'room_101', utility: 'water', digits: 6, decimals: 3, meterType: 'mechanical', confirmed: true };
  beforeEach(() => {
    vi.useFakeTimers();
    testData = fixture({ after: cleanup => { closeStore = cleanup; } });
    reader = createMeterReaderService(testData.store);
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

  it('Chỉ chủ được lưu bố cục, lưu lặp giữ phiên bản và sửa theo phiên bản cũ bị chặn', () => {
    const { owner, tenant } = testData;
    expect(() => queue.saveProfile(tenant, profile)).toThrow(/chủ nhà/);
    expect(queue.getProfile(owner, profile.roomId, profile.utility).profile).toBeNull();
    const first = queue.saveProfile(owner, profile).profile;
    expect(first).toMatchObject({ version: 1, engine: 'visionstate' });
    expect(queue.saveProfile(owner, { ...profile, version: 1 }).profile).toEqual(first);
    expect(queue.saveProfile(owner, { ...profile, version: 1, digits: 7 }).profile.version).toBe(2);
    expect(() => queue.saveProfile(owner, { ...profile, version: 1 })).toThrow(/đã thay đổi/);
    expect(queue.getProfile(owner, profile.roomId, 'electric').profile).toBeNull();
  });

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

  it('Bộ đọc đang bận không mất lượt thử và bấm thử lại trong lúc xếp hàng giữ một tác vụ', async () => {
    const { owner } = testData;
    reader.automatic.mockRejectedValueOnce(Object.assign(new Error('busy'), { status: 429 }))
      .mockRejectedValueOnce(Object.assign(new Error('unavailable'), { status: 503 }));
    const { id, fileId } = submit();
    await vi.advanceTimersByTimeAsync(50);
    expect(queue.retry(owner, id, { fileId, version: 1 }).status).toBe('queued');
    expect(queue.revision(owner)).toHaveLength(1);
    expect(reader.automatic).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1000);
    expect(reader.automatic).toHaveBeenCalledTimes(2);
    expect(queue.get(owner, id, fileId)).toMatchObject({ status: 'unavailable', proposal: null });
  });
});
