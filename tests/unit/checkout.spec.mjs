import { beforeEach, describe, expect, it } from 'vitest';
import { performAction } from '../../src/backend/domain.mjs';
import { fixture, owner, renter, revise, scope } from './fixture.mjs';

describe('Trả phòng và quyết toán cọc', () => {
  let store;
  beforeEach(() => { store = fixture(); });
  const act = (name, input, actor = owner) => performAction(store, actor, name, input);
  const terminate = () => act('contract-end', { id: 'c1', endDate: '2026-11-30', reason: 'Hai bên thống nhất trả phòng' });
  const damage = (damageId, amount) => ({ damageId, amount, label: 'Sửa cửa', reason: 'Đã đối chiếu hư hỏng' });
  const propose = (deductions = []) => act('deposit-settlement-create', { contractId: 'c1', deductions });
  const accept = id => act('deposit-settlement-respond', { id, decision: 'accept' }, renter);

  function prepareSettlement() {
    act('deposit-record', { contractId: 'c1', type: 'receipt', amount: 1000000, date: '2026-01-01' });
    const { moveOutId } = terminate();
    revise(store, 'handovers', moveOutId, { status: 'confirmed', tenantAcceptedAt: '2026-11-30T10:00:00Z', inspectionPending: false });
    store.put('invoices', { ...scope, id: 'last', period: '2026-11', contractId: 'c1', finalInvoice: true, status: 'issued', total: 0, paid: 0 });
  }

  it('Chấp thuận trả phòng hai lần chỉ mở một biên bản, chốt danh sách tài sản của phòng và giải quyết đúng phiếu', () => {
    const desk = { ...scope, id: 'desk', code: 'B1', name: 'Bàn', status: 'active' };
    store.put('assets', desk);
    store.put('assets', { ...desk, id: 'old', status: 'retired' });
    store.put('assets', { ...desk, id: 'other', roomId: 'r2' });
    const ticket = { ...scope, id: 'request', category: 'move_out', status: 'open' };
    store.put('tickets', ticket);
    store.put('tickets', { ...ticket, id: 'unrelated', category: 'renew' });
    const first = terminate();
    expect(terminate().moveOutId).toBe(first.moveOutId);
    expect(store.list('handovers')).toEqual([expect.objectContaining({
      id: first.moveOutId, type: 'move_out', inspectionPending: true,
      assetSnapshot: [{ id: 'desk', code: 'B1', name: 'Bàn', status: 'active' }],
    })]);
    expect(store.get('rooms', 'r1').status).toBe('handover');
    expect(store.get('tickets', 'request')).toMatchObject({ status: 'resolved', contractId: 'c1', messages: [expect.objectContaining({ authorId: owner.id })] });
    expect(store.get('tickets', 'unrelated').status).toBe('open');
  });

  it.each([
    ['hóa đơn cuối chưa phát hành', 'invoices', 'last', { finalInvoice: true, status: 'draft', total: 0, paid: 0 }, /phát hành hóa đơn cuối/],
    ['hóa đơn kỳ cũ còn nợ', 'invoices', 'old', { status: 'issued', total: 150000, paid: 149999 }, /tất toán/],
    ['báo chuyển đang chờ', 'payments', 'report', { invoiceId: 'last', kind: 'transfer_report', status: 'pending' }, /đối soát/],
    ['phí hư hỏng đang chờ', 'charges', 'charge', { sourceId: 'damage' }, /phí hư hỏng/],
  ])('Chặn quyết toán khi %s, giữ nguyên cọc đã thu', (_, table, id, record, message) => {
    prepareSettlement();
    store.put(table, { ...scope, id, contractId: 'c1', ...record });
    expect(() => propose()).toThrow(message);
    expect(store.list('depositSettlements')).toEqual([]);
    expect(store.list('deposits')).toEqual([expect.objectContaining({ type: 'receipt', amount: 1000000 })]);
  });

  it('Hai khoản khấu trừ chỉ lập hóa đơn cho phần vượt cọc, điều chỉnh xuống dưới cọc hủy nháp cũ', () => {
    prepareSettlement();
    const first = propose([damage('door', 700000), damage('shelf', 500000)]);
    expect(first).toMatchObject({ depositHeld: 1000000, deductionTotal: 1000000, refundAmount: 0, excessAmount: 200000 });
    expect(store.get('invoices', first.excessInvoiceId)).toMatchObject({ status: 'draft', total: 200000,
      items: [expect.objectContaining({ damageId: 'shelf', amount: 200000 })] });
    act('deposit-settlement-respond', { id: first.id, decision: 'dispute', note: 'Kiểm tra lại giá sửa kệ' }, renter);
    const revised = act('deposit-settlement-revise', { id: first.id, deductions: [damage('door', 700000)] });
    expect(revised).toMatchObject({ id: first.id, status: 'pending_tenant', excessAmount: 0, refundAmount: 300000 });
    expect(store.get('invoices', first.excessInvoiceId)).toMatchObject({ status: 'cancelled', total: 0, items: [] });
    expect(store.list('depositSettlements')).toHaveLength(1);
  });

  it('Cùng một hư hỏng xuất hiện hai lần bị từ chối trước khi ghi quyết toán hoặc phần vượt cọc', () => {
    prepareSettlement();
    expect(() => propose([damage('same', 800000), damage('same', 800000)])).toThrow(/đã được phân bổ/);
    expect(store.list('depositSettlements')).toEqual([]);
    expect(store.list('invoices').map(bill => bill.id)).toEqual(['last']);
  });

  it.each([[false, 'vacant'], [true, 'maintenance']])('Hoàn đúng một lần rồi đóng lượt thuê khi cần bảo trì = %s', (maintenance, roomStatus) => {
    prepareSettlement();
    revise(store, 'rooms', 'r1', { maintenanceDuringStay: maintenance });
    const { id } = propose([damage('door', 250000)]);
    const refund = amount => act('deposit-settlement-refund', { id, amount, method: 'cash', date: '2026-11-30' });
    const close = () => act('tenancy-close', { id: 'c1' });
    expect(() => close()).toThrow(/hoàn tất quyết toán/);
    expect(() => refund(750000)).toThrow(/người thuê xác nhận/);
    accept(id);
    expect(() => refund(750001)).toThrow(/số tiền đã thống nhất/);
    expect(store.list('transactions')).toEqual([]);
    expect(refund(750000)).toMatchObject({ status: 'refunded', refundAmount: 750000, refundMethod: 'cash' });
    expect(() => refund(750000)).toThrow();
    expect(store.list('transactions')).toEqual([expect.objectContaining({ sourceId: id, type: 'expense', amount: 750000 })]);
    expect(store.list('deposits').map(entry => [entry.type, entry.amount])).toEqual([
      ['receipt', 1000000], ['deduction', 250000], ['refund', 750000],
    ]);
    expect(close().status).toBe('ended');
    expect(store.get('tenants', 't1').status).toBe('left');
    expect(store.get('rooms', 'r1').status).toBe(roomStatus);
  });
});
