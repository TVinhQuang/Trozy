import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { applyDueTransfers, occupancyAction } from '../../src/backend/occupancy.mjs';
import { fixture, owner, renter, revise, scope } from './fixture.mjs';

describe('Chuyển phòng và lịch sử lưu trú', () => {
  let store;
  const date = '2026-11-01';
  const move = { tenantId: 't1', roomId: 'r2', people: ['t1', 'binh'], date, terms: 'Hai bên đã đồng ý chuyển phòng.' };
  const act = (step, input) => occupancyAction(store, owner, step, input);
  function confirm(input) {
    return act('confirm', { ...input, revision: act('preview', input).revision });
  }
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(date + 'T05:00:00Z'));
    store = fixture();
    revise(store, 'rooms', 'r1', { capacity: 2 });
    store.put('rooms', { ...store.get('rooms', 'r1'), id: 'r2', code: '102', status: 'vacant' });
    revise(store, 'tenants', 't1', { memberProfiles: [{ id: 'binh', name: 'Bình', status: 'active' }] });
    revise(store, 'contracts', 'c1', { terms: 'Điều khoản gốc', acceptedVersion: 1 });
  });
  afterEach(() => vi.useRealTimers());

  it.each([
    ['t1', 'r2', 'r1'], ['binh', 'r1', 'r2'],
  ])('Tách nhóm khi %s chuyển đi, hai hợp đồng gắn đúng người và phòng', (person, mainRoom, splitRoom) => {
    const input = { ...move, people: [person], otherContractId: 'split' };
    expect(() => act('preview', { ...move, people: [person] })).toThrow(/hợp đồng nháp/);
    store.put('contracts', { ...store.get('contracts', 'c1'), id: 'split', status: 'draft',
      tenantId: 'binh', roomId: splitRoom, startDate: date });
    const result = confirm(input);
    expect(result.status).toBe('completed');
    expect(store.get('tenants', 't1')).toMatchObject({ roomId: mainRoom, userId: renter.id, memberProfiles: [] });
    expect(store.get('tenants', 'binh')).toMatchObject({ name: 'Bình', roomId: splitRoom, status: 'active', moveInDate: date });
    expect(store.get('contracts', 'split')).toMatchObject({ status: 'active', roomId: splitRoom, tenantId: 'binh' });
    expect(store.get('contracts', 'c1')).toMatchObject({ roomId: mainRoom, version: 2, acceptedVersion: null,
      terms: 'Điều khoản gốc\n' + move.terms, versions: [expect.objectContaining({ roomId: 'r1' })] });
    expect(store.list('rooms').map(r => r.status)).toEqual(['occupied','occupied']);
    expect(act('list', { tenantId: 't1' }).records.map(r => r.id)).toEqual([result.id]);
  });

  it('Lịch đến hạn chuyển cả nhóm một lần và ghi lịch sử phòng cũ đang chờ bảo trì', () => {
    revise(store, 'rooms', 'r1', { maintenanceDuringStay: true });
    for (const visibility of ['tenant', 'landlord']) {
      store.put('documents', { ...scope, id: visibility, name: visibility, visibility });
    }
    const input = { ...move, date: '2026-11-02' };
    const scheduled = confirm(input);
    expect(() => confirm(input)).toThrow(/lịch chuyển đang chờ/);
    applyDueTransfers(store, renter);
    expect(store.get('tenants', 't1').roomId).toBe('r1');
    vi.setSystemTime(new Date('2026-11-02T05:00:00Z'));
    applyDueTransfers(store, renter);
    applyDueTransfers(store, owner);
    expect(store.get('rooms', 'r1').status).toBe('maintenance');
    expect(store.get('tenants', 't1')).toMatchObject({ roomId: 'r2', occupancyHistory: [
      expect.objectContaining({ id: scheduled.id, documentIds: ['tenant'], effectiveDate: input.date })] });
    expect(store.get('contracts', 'c1').roomPeriods).toEqual([
      { roomId: 'r1', propertyId: 'p1', from: '2026-01-01', until: input.date, version: 1 }]);
    expect(store.list('notifications')).toHaveLength(1);
  });

  it('Sửa hợp đồng sau khi đặt lịch yêu cầu đối chiếu lại và giữ phòng ban đầu', () => {
    const scheduled = confirm({ ...move, date: '2026-11-02' });
    revise(store, 'contracts', 'c1', { rent: 4000000 });
    vi.setSystemTime(new Date('2026-11-02T05:00:00Z'));
    applyDueTransfers(store, owner);
    expect(store.get('occupancyTransfers', scheduled.id)).toMatchObject({ status: 'review', reason: expect.stringMatching(/kiểm tra lại/) });
    expect(store.get('rooms', 'r2').status).toBe('vacant');
    expect(store.get('tenants', 't1').roomId).toBe('r1');
    expect(store.list('notifications')).toEqual([expect.objectContaining({ recipientUserId: owner.id })]);
  });

  it('Người đại diện và thành viên ra vào lại theo sức chứa, giữ đúng lịch sử từng người', () => {
    const stay = (personId, direction) => act('stay', { tenantId: 't1', personId, direction, date });
    expect(stay('binh', 'out').empty).toBe(false);
    expect(stay('t1', 'out').empty).toBe(true);
    expect(() => stay('t1', 'out')).toThrow(/Trạng thái/);
    expect(stay('t1', 'in').empty).toBe(false);
    revise(store, 'rooms', 'r1', { capacity: 1 });
    expect(() => stay('binh', 'in')).toThrow(/đủ người/);
    revise(store, 'rooms', 'r1', { capacity: 2, maintenanceDuringStay: true });
    expect(() => stay('binh', 'in')).toThrow(/bảo trì/);
    revise(store, 'rooms', 'r1', { maintenanceDuringStay: false });
    stay('binh', 'in');
    const tenant = store.get('tenants', 't1');
    expect(tenant.members).toBe('Bình');
    expect(tenant.occupancyHistory.map(e => [e.personId, e.direction])).toEqual([
      ['binh', 'out'], ['t1', 'out'], ['t1', 'in'], ['binh', 'in']]);
  });
});
