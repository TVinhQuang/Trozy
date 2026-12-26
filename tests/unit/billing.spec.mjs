import { beforeEach, describe, expect, it, vi } from 'vitest';
import { calculateInvoice, deleteRecord, generatePeriodInvoices, performAction, updateRecord, visible } from '../../src/backend/domain.mjs';
import { invoiceDocument } from '../../src/backend/business-documents.mjs';
import { invoiceLines } from '../../src/shared/invoice-lines.mjs';
import { meterConsumption } from '../../src/shared/meter-consumption.mjs';
import { periodRent } from '../../src/shared/contract-rent.mjs';
import { billing, fixture, owner, renter, revise, scope } from './fixture.mjs';

describe('Hóa đơn, giá thuê và điện nước | UC26–UC35', () => {
  let store;
  beforeEach(() => { store = fixture(); });
  const preview = (changes = {}) => calculateInvoice(store, owner, { ...billing, ...changes });
  const service = (changes = {}) => store.put('services', {
    id: 's1', ownerId: owner.id, propertyId: 'p1', name: 'Internet', unit: 'room',
    active: true, rate: 100000, ...changes,
  });

  it('UC32 · tổng nháp 4.000.000 có năm dòng tiền và chưa ghi hóa đơn', () => {
    service();
    service({ id: 's2', name: 'Vệ sinh', rate: 30000 });
    const bill = preview();
    expect(bill.items.map(({ name, amount }) => [name, amount])).toEqual([
      ['Tiền phòng', 3500000], ['Điện', 280000], ['Nước', 90000], ['Internet', 100000], ['Vệ sinh', 30000],
    ]);
    expect(bill).toMatchObject({ total: 4000000, paid: 0 });
    expect(store.list('invoices')).toEqual([]);
  });

  it.each([
    ['giữ nguyên', 1442, 0], ['một kWh', 1443, 3500], ['80 kWh', 1522, 280000],
  ])('UC27/32 · điện %s', (_, closing, amount) => {
    revise(store, 'readings', 'm1', { electricNew: closing });
    expect(preview().items.find(line => line.name === 'Điện').amount).toBe(amount);
  });
  it('UC27/32 · từ chối chỉ số đi lùi', () => {
    revise(store, 'readings', 'm1', { electricNew: 1441 });
    expect(preview).toThrow(/nhỏ hơn/);
  });
  it('UC32 · chưa chốt ảnh và số thì chưa lập được nháp tính theo đồng hồ', () => {
    revise(store, 'readings', 'm1', { confirmed: false });
    expect(preview).toThrow(/chốt chỉ số/);
  });
  it.each(['2026-00', '2026-13', '11/2026'])('UC32 · từ chối kỳ %s', period => {
    expect(() => preview({ period })).toThrow(/YYYY-MM/);
  });
  it('UC32 · tính theo người đang ở và phí cố định, không đòi chốt công tơ', () => {
    revise(store, 'tenants', 't1', { memberProfiles: [{ status: 'active' }, { status: 'pending' }, { status: 'left' }] });
    revise(store, 'readings', 'm1', { confirmed: false });
    store.put('settings', { ...scope, id: 'settings', electricMethod: 'person', electricPersonRate: 50000, waterMethod: 'fixed', waterFixedFee: 70000 });
    expect(preview().total).toBe(3670000);
  });
  it('UC32 · thay công tơ không làm mất sản lượng trước khi thay', () => {
    revise(store, 'readings', 'm1', { electricOld: 0, electricNew: 30,
      meterBreakdown: [{ utility: 'electric', oldOpening: 1442, oldClosing: 1492, newOpening: 0 }] });
    expect(preview().items.find(line => line.name === 'Điện')).toMatchObject({ quantity: 80, amount: 280000 });
  });
  it('UC32 · hợp đồng sai kỳ và vai người thuê không thể tạo hóa đơn', () => {
    expect(() => preview({ period: '2027-01' })).toThrow(/hợp đồng/);
    expect(() => calculateInvoice(store, renter, billing)).toThrow(expect.objectContaining({ status: 403 }));
  });
  it.each([
    ['đúng phòng', { roomIds: ['r1'] }, 100000], ['phòng khác', { roomIds: ['r2'] }, 0],
    ['hợp đồng khác', { contractIds: ['c2'] }, 0], ['ngừng từ tháng lập', { discontinuedAt: '2026-11-01' }, 0],
    ['có hiệu lực từ tháng lập', { effectiveFrom: '2026-11-01' }, 100000],
    ['chưa có hiệu lực', { effectiveFrom: '2026-12-01' }, 0],
  ])('UC30/32 · dịch vụ %s', (_, data, expectedFee) => {
    service(data);
    expect(preview().serviceFee).toBe(expectedFee);
  });
  it('UC32 · dùng giá dịch vụ của kỳ cũ khi đã có lịch sử đổi giá', () => {
    service({ effectiveFrom: '2026-12-01', rate: 120000, rateHistory: [{ effectiveFrom: '2026-01-01', rate: 80000 }] });
    expect(preview().serviceFee).toBe(80000);
  });
  it('UC32 · biểu mẫu không thể đưa dịch vụ tương lai vào kỳ đang lập', () => {
    service({ effectiveFrom: '2026-12-01' });
    const items = [{ serviceId: 's1', name: 'Internet', quantity: 1, rate: 100000 }];
    expect(() => preview({ serviceItems: items })).toThrow(/chưa có hiệu lực/);
    expect(store.list('invoices')).toEqual([]);
  });
  it('UC32 · giữ đơn giá nhập tay cho dịch vụ hợp lệ và khoản tùy chỉnh', () => {
    service({ effectiveFrom: '2026-12-01', rateHistory: [{ effectiveFrom: '2026-09-01', rate: 80000 }] });
    const bill = preview({ serviceItems: [
      { serviceId: 's1', name: 'Internet', quantity: 2, rate: 70000 },
      { name: 'Phí thỏa thuận', quantity: 1, rate: 5000 },
    ] });
    expect(bill.serviceFee).toBe(145000);
  });
  it('UC32 · chỉ thu tiền xe đã xác nhận', () => {
    for (const status of ['active', 'pending', 'inactive']) {
      store.put('vehicles', { ...scope, id: status, status, plate: status, fee: 25000 });
    }
    expect(preview().serviceItems.map(item => [item.serviceId, item.amount])).toEqual([['vehicle:active', 25000]]);
  });

  it('UC26/32 · cấu hình đầu tiên có ngày tương lai không thay phương thức của kỳ trước', () => {
    store.put('settings', { id: 'settings', ...scope, effectiveFrom: '2026-12-01',
      electricMethod: 'fixed', electricFixedFee: 90000, waterMethod: 'person', waterPersonRate: 20000 });
    expect(preview()).toMatchObject({ electricMethod: 'meter', waterMethod: 'meter', total: 3870000 });
    revise(store, 'readings', 'm1', { confirmed: false });
    expect(preview).toThrow(/chốt chỉ số/);
    expect(preview({ period: '2026-12' })).toMatchObject({ electricMethod: 'fixed', total: 3610000 });
  });

  it('UC31 · danh mục theo hợp đồng chỉ lấy lượt thuê đang ở', () => {
    store.put('contracts', { ...store.get('contracts', 'c1'), id: 'ended', status: 'ended' });
    const fee = service({ contractIds: ['ended'] });
    expect(visible(store, renter, 'services', fee)).toBe(false);
    expect(visible(store, renter, 'services', { ...fee, contractIds: ['c1'] })).toBe(true);
  });

  it('UC60/32 · dừng gửi xe giữ phí kỳ hiện tại, bỏ cả phí xe và số xe từ kỳ sau', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-11-20T05:00:00Z'));
    try {
      store.put('vehicles', { ...scope, id: 'bike', plate: '59-A', type: 'motorbike', status: 'active', fee: 25000 });
      for (let attempt=0; attempt<2; attempt++) deleteRecord(store, renter, 'vehicles', 'bike');
      expect(store.get('vehicles','bike').discontinuedFrom).toBe('2026-12');
      service({ unit: 'vehicle', rate: 5000 });
      expect(preview().serviceFee).toBe(30000);
      store.put('readings', { ...store.get('readings','m1'), id: 'dec', period: '2026-12',
        electricOld: 1522, electricNew: 1522, waterOld: 132, waterNew: 132 });
      expect(preview({ period: '2026-12' }).serviceFee).toBe(0);
      expect(() => preview({ period: '2026-12', serviceItems: [
        { serviceId: 'vehicle:bike', name: 'Gửi xe', rate: 25000 },
      ] })).toThrow(/phương tiện|gửi xe/i);
    } finally { vi.useRealTimers(); }
  });

  it('UC60 · chủ trọ ngừng xe trên biểu mẫu và người thuê hủy đăng ký đang chờ', () => {
    store.put('vehicles', { ...scope, id: 'bike', plate: '59-A', type: 'motorbike', status: 'active', fee: 25000 });
    expect(updateRecord(store, owner, 'vehicles', 'bike', { status: 'inactive' }).discontinuedFrom).toMatch(/^\d{4}-\d\d$/);
    store.put('vehicles', { ...scope, id: 'other', plate: '59-B', type: 'motorbike', status: 'pending', fee: 0 });
    deleteRecord(store, renter, 'vehicles', 'other');
    expect(store.get('vehicles','other').status).toBe('inactive');
  });

  it('UC60 · xe mới được duyệt tháng 12 không xuất hiện khi lập lại kỳ tháng 11', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-02T05:00:00Z'));
    try {
      store.put('vehicles',{...scope,id:'new',plate:'59-A',type:'motorbike',status:'pending',fee:0});
      updateRecord(store,owner,'vehicles','new',{status:'active',fee:25000});
      expect(preview().serviceItems).toEqual([]);
    } finally { vi.useRealTimers(); }
  });

  it('UC33/60 · điều chỉnh tiền thuê giữ các dòng xe của hóa đơn đã phát hành', () => {
    const bike = { ...scope, id:'old-bike', type:'motorbike', plate:'59-A', status:'active', fee:25000 };
    store.put('vehicles',bike);
    const bill = performAction(store,owner,'invoice-issue',billing);
    revise(store,'vehicles',bike.id,{status:'inactive'});
    store.put('vehicles',{...bike,id:'new-bike',plate:'59-B',fee:50000});
    const adjusted = performAction(store,owner,'invoice-adjust',{id:bill.id,rent:3400000,reason:'Điều chỉnh tiền thuê phòng'});
    expect(adjusted.serviceItems.map(line=>[line.serviceId,line.amount])).toEqual([['vehicle:old-bike',25000]]);
    expect(adjusted.total).toBe(bill.total-100000);
  });
  it('UC32 · không chấp nhận dòng dịch vụ trùng trong một hóa đơn', () => {
    service();
    const item = { serviceId: 's1', name: 'Internet', rate: 100000 };
    expect(() => preview({ serviceItems: [item, item] })).toThrow(/một lần/);
  });
  const addendum = { effectiveDate: '2026-11-15', previousRent: 3500000, rent: 4000000 };
  it.each([['2026-10', 3500000], ['2026-11', null], ['2026-12', 4000000]])('UC21 · giá kỳ %s', (period, rent) => {
    expect(periodRent({ rent: 4000000, addenda: [addendum] }, period)).toBe(rent);
  });
  it('UC32-TC07 · phụ lục giữa kỳ đòi thỏa thuận và tôn trọng 1.800.000 đã nhập', () => {
    revise(store, 'contracts', 'c1', { rent: 4000000, addenda: [addendum] });
    expect(preview).toThrow(/thỏa thuận/);
    expect(preview({ rent: 1800000 }).total).toBe(2170000);
  });
  it('UC32 · tổng bằng 0 hợp lệ, tổng âm bị từ chối', () => {
    expect(preview({ adjustment: -3870000 }).total).toBe(0);
    expect(() => preview({ adjustment: -3870001 })).toThrow(/Tổng hóa đơn/);
  });
  it('UC32 · chạy lại theo cơ sở nhận đúng ID nháp cũ', () => {
    const input = { propertyId: 'p1', period: billing.period };
    const first = generatePeriodInvoices(store, owner, input).results;
    expect(first).toEqual([{ roomId: 'r1', id: expect.any(String), status: 'created' }]);
    expect(generatePeriodInvoices(store, owner, input).results).toEqual([{ ...first[0], status: 'existing' }]);
    expect(store.list('invoices')).toHaveLength(1);
  });
  it('UC34 · hóa đơn quyết toán rỗng không sinh thêm tiền phòng', () => {
    expect(invoiceLines({ settlementId: 'settlement' })).toEqual([]);
  });
  it('UC33/34 · phát hành, điều chỉnh và thể hiện cả phiên bản lẫn số tiền trên chứng từ', () => {
    const bill = performAction(store, owner, 'invoice-issue', billing);
    const adjusted = performAction(store, owner, 'invoice-adjust', { id: bill.id, reason: 'Giảm theo thỏa thuận', adjustment: -100000 });
    expect(adjusted).toMatchObject({ version: 2, total: 3770000, versions: [{ version: 1, total: 3870000 }] });
    const pdf = invoiceDocument(store, renter, bill.id);
    expect(pdf.version).toBe(2);
    expect(JSON.stringify(pdf.definition.content)).toContain('3.770.000');
    expect(JSON.stringify(pdf.definition.content)).toContain('Giảm theo thỏa thuận');
    expect(JSON.stringify(pdf.definition.content)).toMatch(/từ 3\.870\.000.*đến 3\.770\.000/);
    expect(pdf.definition.content.at(-1)).toContain('\nTổng tiền từ 3.870.000\u00a0₫ đến 3.770.000\u00a0₫');
  });
  it.each([['roomId', 'r2'], ['period', '2026-12']])('UC33 · không thể dời %s khi điều chỉnh', (key, value) => {
    const bill = performAction(store, owner, 'invoice-issue', billing);
    expect(() => performAction(store, owner, 'invoice-adjust', { id: bill.id, reason: 'Điều chỉnh thử', [key]: value })).toThrow(/Không chuyển/);
    expect(store.get('invoices', bill.id).version).toBe(1);
  });
  it('UC33 · chặn phát hành trùng, hủy khi chưa thu và giữ lý do', () => {
    const bill = performAction(store, owner, 'invoice-issue', billing);
    expect(() => performAction(store, owner, 'invoice-issue', billing)).toThrow(expect.objectContaining({ status: 409 }));
    expect(store.list('invoices')).toHaveLength(1);
    const cancelled = performAction(store, owner, 'invoice-cancel', { id: bill.id, reason: 'Lập sai tháng' });
    expect(cancelled).toMatchObject({ status: 'cancelled', cancelReason: 'Lập sai tháng' });
  });
  it('UC34 · hiển thị lại hóa đơn cũ tính đúng tiền dịch vụ và giảm trừ', () => {
    const lines = invoiceLines({ rent: 3500000, serviceFee: 130000, electricOld: 1442, electricNew: 1522,
      electricRate: 3500, waterOld: 126, waterNew: 132, waterRate: 15000, adjustment: -10000 });
    expect(lines.map(line => line.amount)).toEqual([3500000, 280000, 90000, 130000, -10000]);
  });
  it.each([null, '', 'không rõ'])('UC69 · không suy diễn chỉ số còn thiếu (%s) là số 0', value => {
    expect(meterConsumption({ electricNew: value, electricOld: 0 }, 'electric')).toBeNaN();
  });
});
