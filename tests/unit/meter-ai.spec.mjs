import { beforeEach, describe, expect, it, vi } from 'vitest';
import { meterWorkflow, meterSubmissionUsage } from '../../src/backend/meter-workflow.mjs';
import { meterPhotoExpiry } from '../../src/shared/file-policy.mjs';
import { validMeterLayout } from '../../src/backend/meter-profile.mjs';
import { analyzeUtilities } from '../../src/ai/anomalies.mjs';
import { classifyMaintenance } from '../../src/ai/maintenance-engine.mjs';
import { answerQuestion } from '../../src/ai/copilot-engine.mjs';
import { validateResult } from '../../src/backend/ai-scope.mjs';
import { dataFor } from '../../src/backend/domain.mjs';
import { fixture, owner, renter, scope } from './fixture.mjs';

describe('Ảnh điện nước, cảnh báo và trợ lý', () => {
  let store, workflow;
  const input = utility => ({ roomId: 'r1', period: '2026-12', utility, photos: [{ fileId: utility }] });
  const decision = (value, version = 1) => ({ decision: 'approve', imageChecked: true, value, version, note: 'Đã đối chiếu với ảnh gốc.' });
  beforeEach(() => {
    store = fixture();
    workflow = meterWorkflow(store, { validateReaderProposalForReview: () => null });
    for (const utility of ['electric', 'water']) {
      store.put('files', { id: utility, property_id: 'p1', room_id: 'r1', owner_id: owner.id, uploader_id: renter.id,
        tenant_id: renter.tenant_id, purpose: 'meter', raster_type: 'image/png', content_hash: utility });
    }
  });
  it('UC27–29 · hai ảnh do người thuê gửi, chủ tự xác minh từng loại rồi mới chốt', () => {
    const electricity = workflow.submitPhotos(renter, input('electric'));
    const water = workflow.submitPhotos(renter, input('water'));
    expect(electricity).toMatchObject({ status: 'pending', photos: [{ fileId: 'electric' }] });
    expect(store.list('readings')).toHaveLength(1);
    const first = workflow.review(owner, electricity.id, decision(1532));
    expect(first.reading).toMatchObject({ confirmed: false, electricNew: 1532 });
    const last = workflow.review(owner, water.id, decision(135));
    expect(last.reading).toMatchObject({ confirmed: true, waterNew: 135, electricNew: 1532 });
    expect(store.list('invoices')).toHaveLength(0);
  });
  it('KT-07 · từ chối ảnh có lý do, cho gửi lại, giữ chỉ số đã chốt', () => {
    const original = workflow.submitPhotos(renter, input('electric'));
    const note = 'Mặt số bị nhòe, vui lòng chụp lại.';
    expect(workflow.review(owner, original.id, { decision: 'reject', version: 1, note }).submission.reviewNote).toBe(note);
    const tenantView = dataFor(store, renter).meterSubmissions.find(row => row.id === original.id);
    expect(tenantView.status).toBe('rejected');
    expect(workflow.submitPhotos(renter, input('electric')).id).not.toBe(original.id);
    expect(store.list('readings')).toHaveLength(1);
  });
  it('UC27 · trả lý do chụp lại cho người gửi qua phiếu hoặc thông báo cá nhân', () => {
    const original = workflow.submitPhotos(renter, input('electric'));
    const note = 'Mặt số bị nhòe, vui lòng chụp lại.';
    workflow.review(owner, original.id, { decision: 'reject', version: 1, note });
    const view = dataFor(store, renter);
    expect(JSON.stringify([view.meterSubmissions, view.notifications])).toContain(note);
  });
  it.each([
    ['chưa xem ảnh', { imageChecked: false }, 400], ['giá trị âm', { value: -1 }, 400],
    ['số vượt 9 chữ số', { value: 1000000000 }, 400], ['phiên bản cũ', { version: 0 }, 409],
  ])('UC27 · bác %s trước khi cập nhật', (_, patch, status) => {
    const row = workflow.submitPhotos(renter, input('electric'));
    expect(() => workflow.review(owner, row.id, { ...decision(1532), ...patch })).toThrow(expect.objectContaining({ status }));
    expect(store.get('meterSubmissions', row.id).status).toBe('pending');
    expect(store.list('readings')).toHaveLength(1);
  });
  it('UC28 · người thuê chỉ gửi ảnh, không thể tự nhập kết quả chốt', () => {
    expect(() => workflow.submitPhotos(renter, { ...input('water'), value: 500 })).toThrow();
    expect(store.list('meterSubmissions')).toHaveLength(0);
  });
  it.each([[1522, 'available', 0], [1532, 'available', 10], [1500, 'decreased', null]])(
    'UC28 · xem trước đề xuất %i chỉ so với số đã chốt', (integerValue, status, consumption) => {
      const result = meterSubmissionUsage(store, { ...scope, ...input('electric') }, { status: 'ready', reading: { integerValue } });
      expect(result).toMatchObject({ status, consumption, previousValue: 1522 });
      expect(store.list('readings')).toHaveLength(1);
    });
  it.each([[6, 1, true], [1, 0, true], [0, 0, false], [12, 4, true], [12, 0, false], [6, 6, false], [3.5, 1, false]])(
    'UC28 · bố cục %i chữ số, %i số lẻ', (digits, decimals, expected) => expect(validMeterLayout(digits, decimals)).toBe(expected));
  it.each([['2024-01-30T20:00:00Z', '2024-02-28T20:00:00Z'], ['2025-01-30T20:00:00Z', '2025-02-27T20:00:00Z']])(
    'Ảnh hết hạn cùng giờ Việt Nam một tháng sau, kể cả năm nhuận %s', (uploaded, expected) => {
      expect(meterPhotoExpiry(uploaded)).toBe(Date.parse(expected) / 1000);
    });
  it('UC69/70 · dữ liệu một tháng được ghi là thiếu lịch sử để so sánh', () => {
    const data = dataFor(store, owner);
    const result = analyzeUtilities({ data, input: { roomId: 'r1', period: '2026-11' } });
    expect(result.summary).toMatchObject({ insufficientHistory: 1, alertCount: 0, readingsAnalyzed: 1 });
  });
  it('UC46 · kết quả từ mô hình lỗi dùng phân loại dự phòng và đòi người duyệt', async () => {
    const provider = { llmJson: vi.fn().mockRejectedValue(new Error('offline')), isProviderError: () => false };
    const result = await classifyMaintenance({ input: { description: 'Vòi nước bị rò rỉ liên tục' } }, provider);
    expect(provider.llmJson).toHaveBeenCalledOnce();
    expect(validateResult('B04', result, {})).toMatchObject({ category: 'Nước', requiresConfirmation: true });
    expect(result.warnings.length).toBeGreaterThan(0);
  });
  it.each(['', 'quá ngắn', 'x'.repeat(2001)])('UC46 · bác mô tả ngoài giới hạn (%#)', async description => {
    await expect(classifyMaintenance({ input: { description } })).rejects.toMatchObject({ status: 400 });
  });
  it('UC72 · công nợ loại hóa đơn nháp và trừ phần đã trả', async () => {
    store.put('invoices', { ...scope, id: 'issued', status: 'issued', total: 4000000, paid: 125000, period: '2026-11' });
    store.put('invoices', { ...scope, id: 'draft', status: 'draft', total: 999, paid: 0, period: '2026-11' });
    const result = await answerQuestion({ user: owner, data: dataFor(store, owner), input: { question: 'Công nợ còn phải thu tháng 11/2026?' } });
    expect(result.answer).toContain('3.875.000');
    expect(result.sources.map(row => row.id)).toContain('issued');
    expect(result.sources.map(row => row.id)).not.toContain('draft');
  });
  it('UC73 · soạn nháp không gửi thông báo và giữ giờ người dùng cung cấp', async () => {
    const data = dataFor(store, owner);
    const result = await answerQuestion({ user: owner, data, input: { question: 'Soạn thông báo vệ sinh lúc 08:00 ngày 12/12' } });
    expect(result.draft.body).toContain('08:00');
    expect(data.notifications).toEqual([]);
  });
  it.each([
    ['Ngày 29/10 cắt nước từ 09:00 đến 11:00.', 'gemini'],
    ['Ngày 29/10 cắt nước từ 09:30 đến 11:00.', 'local'],
    ['Ngày 29/10 cắt nước từ 11:00 đến 09:00.', 'local'],
    ['Ngày 30/10 cắt nước từ 09:00 đến 11:00.', 'local'],
    ['Ngày 29/10 cắt nước từ 09:00 đến 11:00. Phí 29 đồng.', 'local'],
    ['Ngày 29/10 cắt nước từ 09:00 đến 11:00. Phí 29đ.', 'local'],
  ])('UC73 · đối chiếu lịch trong nháp %s', async (body, engine) => {
    const question = 'Soạn thông báo cắt nước ngày 29/10 từ 9h đến 11h.';
    const provider = { llmJson: async () => ({ engine: 'gemini', model: 'test', data: { title: 'Cắt nước', kind: 'maintenance', body } }), isProviderError: () => false };
    const result = await answerQuestion({ user: owner, data: dataFor(store, owner), input: { question } }, provider);
    expect(result.engine).toBe(engine);
    expect(result.draft.body).toContain(engine === 'gemini' ? body : '29/10 từ 9h đến 11h');
    expect(store.list('notifications')).toEqual([]);
  });
  it('UC73 · số ngày trong yêu cầu không thể trở thành một khoản phí trong tiêu đề', async () => {
    const question = 'Soạn thông báo cắt nước ngày 29/10 từ 9h đến 11h.';
    const data = { title: 'Phí 29 đồng', kind: 'maintenance', body: 'Ngày 29/10 cắt nước từ 09:00 đến 11:00.' };
    const provider = { llmJson: async () => ({ engine: 'gemini', data }), isProviderError: () => false };
    const result = await answerQuestion({ user: owner, data: dataFor(store, owner), input: { question } }, provider);
    expect(result.engine).toBe('local');
    expect(result.draft.title).not.toContain('đồng');
  });
});
