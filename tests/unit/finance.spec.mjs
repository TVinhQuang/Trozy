import { beforeEach, describe, expect, it } from 'vitest';
import { creditAccounts, performAction } from '../../src/backend/domain.mjs';
import { receiptDocument } from '../../src/backend/business-documents.mjs';
import { fixture, owner, renter, revise, scope } from './fixture.mjs';

describe('Thu tiền, công nợ, biên nhận và cọc | UC34–UC44', () => {
  let store;
  beforeEach(() => {
    store = fixture();
    store.put('invoices', { ...scope, id: 'bill', status: 'issued', period: '2026-11', total: 4000000, paid: 0, version: 1 });
  });
  const pay = (amount, changes = {}) => performAction(store, owner, 'payment-record',
    { invoiceId: 'bill', amount, method: 'transfer', date: '2026-11-05', ...changes });
  const deposit = (type, amount, changes = {}) => performAction(store, owner, 'deposit-record',
    { contractId: 'c1', type, amount, date: '2026-11-05', ...changes });

  it('Sửa khoản thu vượt tiền hóa đơn cập nhật một bút toán và đúng phiên bản biên nhận', () => {
    const receipt = pay(4050000);
    const correction = {id:receipt.id,date:'2026-11-06',amount:3900000,reason:'Đã kiểm tra sổ quỹ thực tế.',
      requestId:'correction-1',expectedRevision:0,expectedPaid:4000000,expectedTotal:4000000};
    const act = updates => performAction(store,owner,'payment-correct',{...correction,...updates});
    const result = act();
    expect(result).toMatchObject({amount:3900000,appliedAmount:3900000,creditAmount:0,
      corrections:[{before:{amount:4050000,creditAmount:50000},after:{amount:3900000,date:'2026-11-06'}}]});
    expect(act().corrections).toHaveLength(1);
    expect(() => act({amount:3899000})).toThrow(/một điều chỉnh khác/);
    expect(store.get('invoices','bill').paid).toBe(3900000);
    expect(store.list('transactions')).toEqual([expect.objectContaining({sourceId:receipt.id,amount:3900000,date:'2026-11-06'})]);
    expect(receiptDocument(store,owner,receipt.id).version).toBe(2);
  });
  it('Đã hoàn một phần số dư thì không thể sửa giảm biên nhận dưới số tiền đã phân bổ hoặc hoàn', () => {
    const receipt = pay(4150000);
    const refund = performAction(store,owner,'credit-refund',{creditId:receipt.id,amount:100000,note:'Khách nhận lại tiền dư'});
    expect(refund.entries).toEqual([expect.objectContaining({creditSourceId:receipt.id,creditAmount:-100000})]);
    expect(() => performAction(store,owner,'payment-correct',{id:receipt.id,amount:4050000,date:'2026-11-05',
      reason:'Đối chiếu biên nhận gốc',requestId:'correction-2',expectedRevision:0,expectedPaid:4000000,expectedTotal:4000000})).toThrow(/không đủ/);
    expect(creditAccounts(store,owner.id)[0].balance).toBe(50000);
    expect(store.get('payments',receipt.id).amount).toBe(4150000);
    expect(store.list('transactions').map(t => [t.type,t.amount])).toEqual([['income',4150000],['expense',100000]]);
  });
  it('Hoàn một phần tiền đã phân bổ mở lại số còn phải thu và giữ bút toán thu gốc', () => {
    const receipt = pay(200000);
    const result = performAction(store,owner,'payment-refund',{invoiceId:'bill',amount:75000,method:'cash',note:'Hoàn phần đã thu nhầm'});
    expect(result.invoice.paid).toBe(125000);
    expect(result.entries[0]).toMatchObject({refundSource:'invoice',appliedAmount:-75000,creditAmount:0});
    expect(store.list('transactions')).toEqual([expect.objectContaining({sourceId:receipt.id,amount:200000}),
      expect.objectContaining({sourceId:result.entries[0].id,amount:75000,type:'expense'})]);
  });

  it.each([
    [125000, 3875000, 0], [4000000, 0, 0], [4000001, 0, 1],
  ])('UC37 · ghi thu %i khớp cả số dư, sổ thu và khoản trả dư', (amount, remaining, credit) => {
    const payment = pay(amount);
    const bill = store.get('invoices', 'bill');
    expect(bill.total - bill.paid).toBe(remaining);
    expect(payment).toMatchObject({ appliedAmount: amount - credit, creditAmount: credit });
    expect(store.list('transactions')).toEqual([expect.objectContaining({ sourceId: payment.id, amount, type: 'income' })]);
    expect(creditAccounts(store, owner.id).reduce((sum, row) => sum + row.balance, 0)).toBe(credit);
  });
  it('UC37 · gửi lại cùng mã ghi thu chỉ tạo một giao dịch, một biên nhận', () => {
    const first = pay(125000, { requestId: 'receipt-1' });
    expect(pay(125000, { requestId: 'receipt-1' }).id).toBe(first.id);
    expect(store.list('payments')).toHaveLength(1);
    expect(store.list('transactions')).toHaveLength(1);
    expect(store.get('invoices', 'bill').paid).toBe(125000);
  });
  it.each([
    ['số tiền bằng 0', 0, {}, 400], ['âm', -1, {}, 400], ['lẻ đồng', 1.5, {}, 400],
    ['số dư cũ', 1, { expectedBalance: 3999999 }, 409], ['phiên bản cũ', 1, { expectedVersion: 0 }, 409],
    ['ngày không có thật', 1, { date: '2026-02-30' }, 400], ['phương thức lạ', 1, { method: 'other' }, 400],
  ])('UC37 · %s bị từ chối trước khi ghi sổ', (_, amount, changes, status) => {
    expect(() => pay(amount, changes)).toThrow(expect.objectContaining({ status }));
    expect(store.list('payments')).toHaveLength(0);
    expect(store.list('transactions')).toHaveLength(0);
    expect(store.get('invoices', 'bill').paid).toBe(0);
  });
  it.each(['draft', 'cancelled'])('UC37 · không ghi thu hóa đơn %s', status => {
    revise(store, 'invoices', 'bill', { status });
    expect(() => pay(1)).toThrow(/phát hành/);
  });
  it('UC37 · phân bổ tiền dư cho hóa đơn thứ hai không làm tăng thực thu lần hai', () => {
    const paid = pay(4050000);
    store.put('invoices', { ...store.get('invoices', 'bill'), id: 'bill2', total: 100000, paid: 0 });
    performAction(store, owner, 'credit-apply', { invoiceId: 'bill2', creditId: paid.id, amount: 50000 });
    expect(store.get('invoices', 'bill2').paid).toBe(50000);
    expect(creditAccounts(store, owner.id)[0].balance).toBe(0);
    expect(store.list('transactions')).toHaveLength(1);
  });
  it('UC37 · biên nhận thực thu thuộc đúng hóa đơn và đúng số tiền', () => {
    const payment = pay(125000);
    const pdf = receiptDocument(store, renter, payment.id);
    expect(pdf.version).toBe(1);
    expect(JSON.stringify(pdf.definition.content)).toContain('125.000');
    expect(JSON.stringify(pdf.definition.content)).toContain('bill');
  });
  it.each(['confirm', 'reject'])('KT-10 · báo chuyển 125.000 đ, chủ xử lý %s', decision => {
    const report = performAction(store, renter, 'payment-report-transfer', { invoiceId: 'bill', amount: 125000, requestId: 'transfer-1' });
    expect(report.status).toBe('pending');
    expect(store.get('invoices', 'bill').paid).toBe(0);
    expect(store.list('transactions')).toHaveLength(0);
    const act = () => performAction(store, owner, 'payment-' + decision + '-transfer', { id: report.id, reason: 'Chưa thấy tiền' });
    if (decision === 'confirm') {
      expect(act().appliedAmount).toBe(125000);
      expect(act().id).toBe(report.id);
      expect(store.get('invoices', 'bill').paid).toBe(125000);
      expect(store.list('transactions')).toHaveLength(1);
    } else {
      expect(act().rejectionReason).toBe('Chưa thấy tiền');
      expect(store.get('invoices', 'bill').paid).toBe(0);
      expect(store.list('transactions')).toHaveLength(0);
    }
  });
  it.each(['pending', 'rejected'])('UC37 · khoản báo chuyển %s chưa có biên nhận', status => {
    store.put('payments', { ...scope, id: 'pending', invoiceId: 'bill', status });
    expect(() => receiptDocument(store, owner, 'pending')).toThrow(expect.objectContaining({ status: 404 }));
  });
  it('Cọc · nhận đúng trần hợp đồng rồi hoàn một phần', () => {
    deposit('receipt', 3500000);
    deposit('refund', 500000);
    expect(store.list('deposits').map(row => [row.type, row.amount])).toEqual([['receipt', 3500000], ['refund', 500000]]);
    expect(store.list('payments')).toHaveLength(0);
  });
  it.each([
    ['receipt', 3500001, 'vượt tiền cọc'], ['refund', 1, 'vượt số cọc'], ['receipt', 0, 'hợp lệ'],
  ])('Cọc · chặn %s %i', (type, amount, message) => {
    expect(() => deposit(type, amount)).toThrow(message);
    expect(store.list('deposits')).toHaveLength(0);
  });
  it('Cọc · khấu trừ cần có lý do và giữ số đã nhận khi thao tác bị từ chối', () => {
    deposit('receipt', 100000);
    expect(() => deposit('deduction', 100)).toThrow(/Lý do/);
    expect(store.list('deposits')).toHaveLength(1);
  });
});
