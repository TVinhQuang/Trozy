import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { collections } from '../../src/frontend/types.ts';
import { AppContext } from '../../src/frontend/context.tsx';
import { CorePages, invoiceState } from '../../src/frontend/pages/Core.tsx';
import { TenancyPages } from '../../src/frontend/pages/Tenancy.tsx';
import { OperationsPages } from '../../src/frontend/pages/Operations.tsx';
import { AssistantPage } from '../../src/frontend/pages/Assistant.tsx';
import { api } from '../../src/frontend/api.ts';
import { buildRoomSummaries } from '../../src/frontend/room-summary.ts';
import { createRoomWorkbook } from '../../src/frontend/room-export.ts';
import { fixture, owner, renter, scope } from './fixture.mjs';

const sampleData = () => {
  const store = fixture();
  return Object.fromEntries(collections.map(name => [name, store.list(name)]));
};

describe('Màn hình nghiệp vụ với dữ liệu và API thay thế', () => {
  const pages = [
    [CorePages, 'rooms', owner, 'Quản lý phòng trọ'], [CorePages, 'rooms', renter, 'Phòng của tôi'],
    [CorePages, 'invoices', owner, 'Hóa đơn & thu tiền'], [CorePages, 'invoices', renter, 'Hóa đơn của tôi'],
    [TenancyPages, 'properties', owner, 'Cơ sở nhà trọ'], [TenancyPages, 'tenants', owner, 'Người thuê'],
    [TenancyPages, 'contracts', renter, 'Hợp đồng thuê'],
    [TenancyPages, 'services', owner, 'Dịch vụ & phụ phí'], [TenancyPages, 'handovers', owner, 'Bàn giao & trả phòng'],
    [TenancyPages, 'vehicles', renter, 'Phương tiện & chỗ đỗ'], [TenancyPages, 'amenities', renter, 'Tiện ích dùng chung'],
    [OperationsPages, 'assets', owner, 'Tài sản & thiết bị'], [OperationsPages, 'settings', owner, 'Cài đặt'],
    [CorePages, 'readings', owner, 'Chỉ số điện nước'], [CorePages, 'readings', renter, 'Điện nước phòng của tôi'],
    [CorePages, 'payments', owner, 'Thanh toán & số dư'], [CorePages, 'reports', owner, 'Báo cáo tổng hợp'],
    [CorePages, 'profile', renter, 'Tài khoản của tôi'],
    [TenancyPages, 'deposits', owner, 'Tiền cọc & hoàn cọc'], [TenancyPages, 'transactions', owner, 'Sổ thu chi'],
    [OperationsPages, 'issues', renter, 'Bảo trì & sự cố'], [OperationsPages, 'notifications', owner, 'Thông báo'],
    [OperationsPages, 'tickets', renter, 'Yêu cầu hỗ trợ'], [OperationsPages, 'documents', renter, 'Tài liệu & nội quy'],
    [OperationsPages, 'insights', owner, 'Tiêu thụ điện nước'], [AssistantPage, 'assistant', owner, 'Trợ lý Trozy'],
  ];
  for (const [Component, page, actor, title] of pages) {
    it(page + ' · ' + actor.role + ' · ' + title, () => {
      const user = { ...actor, tenantId: actor.tenant_id, email: 'test@example.test' };
      const data = sampleData();
      const context = { user, data, page, propertyId: 'p1', bootstrap: { user, data, capabilities: {} },
        action: vi.fn(), mutate: vi.fn(), refresh: vi.fn(), navigate: vi.fn(), notify: vi.fn(), remove: vi.fn() };
      const html = renderToStaticMarkup(createElement(AppContext.Provider, { value: context }, createElement(Component, { page })));
      const heading = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/)?.[1].replaceAll('&amp;', '&');
      expect(heading).toContain(title);
      expect(html).not.toContain('NaN');
      expect(context.mutate).not.toHaveBeenCalled();
    });
  }
  it('Hồ sơ người thuê hiển thị đúng cơ sở và phòng trước khi hợp đồng được kích hoạt', () => {
    const user = { ...renter, tenantId: renter.tenant_id };
    const data = sampleData();
    data.contracts = [];
    data.tenants.push({ id: 'other', name: 'Hồ sơ đối chứng', roomId: 'other-room' });
    const context = { user, data, propertyId: '', bootstrap: { user, data, capabilities: {} } };
    const html = renderToStaticMarkup(createElement(AppContext.Provider, { value: context },
      createElement(TenancyPages, { page: 'tenants' })));
    expect(html).toContain('An Nhiên');
    expect(html).toContain('101');
    expect(html).toContain('Xem chi tiết lưu trú');
    expect(html).not.toContain('Hồ sơ đối chứng');
  });
  it.each([
    ['draft', 100, 0, 'draft'], ['cancelled', 100, 0, 'cancelled'], ['issued', 0, 0, 'no_amount_due'],
    ['issued', 100, 100, 'paid'], ['issued', 100, 50, 'partial'], ['issued', 100, 0, 'unpaid'],
  ])('Hóa đơn %s · tổng %i · đã trả %i', (status, total, paid, expected) => {
    expect(invoiceState({ status, total, paid, dueDate: '2999-01-01' })).toBe(expected);
  });
  it('Phòng 101 · tổng hợp chỉ lấy công nợ đã phát hành và chỉ số đã xác nhận', async () => {
    const data = sampleData();
    data.invoices = [
      { ...scope, id: 'a', status: 'issued', total: 4000000, paid: 125000, dueDate: '2026-11-05' },
      { ...scope, id: 'b', status: 'draft', total: 9000000, paid: 0, dueDate: '2026-11-05' },
    ];
    data.readings.push({ ...scope, period: '2026-12', electricNew: 9999, confirmed: false });
    const rows = buildRoomSummaries(data, data.rooms, '2026-11-30');
    expect(rows[0]).toMatchObject({ code: '101', roomDebt: 3875000, overdueDebt: 3875000, electricReading: 1522 });
    const workbook = await createRoomWorkbook(rows, { exportedAt: new Date('2026-11-30T00:00:00Z') });
    const sheet = workbook.getWorksheet('Tổng hợp phòng');
    expect(sheet.getRow(2).getCell('debt').value).toBe(3875000);
    expect(sheet.getRow(2).getCell('electric').value).toBe(1522);
  });
  it('API · chuyển đúng đường dẫn, trả nguyên kết quả thành công', async () => {
    const fetch = vi.fn().mockResolvedValue(Response.json({ ok: true }));
    vi.stubGlobal('fetch', fetch);
    await expect(api('/health')).resolves.toEqual({ ok: true });
    expect(fetch).toHaveBeenCalledWith('/api/health', expect.objectContaining({ credentials: 'same-origin' }));
  });
  it.each([401, 404, 409, 500])('API · bảo toàn mã %i và nội dung lỗi do server trả', async status => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ error: 'Lỗi thử' }, { status })));
    await expect(api('/fixture')).rejects.toMatchObject({ status, message: 'Lỗi thử' });
  });
  it('API · mất mạng hiển thị trạng thái riêng', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('offline')));
    await expect(api('/fixture')).rejects.toMatchObject({ status: 0 });
  });
});
