import { beforeEach, describe, expect, it } from 'vitest';
import { createRecord, performAction, previewImport, updateRecord } from '../../src/backend/domain.mjs';
import { occupancyAction } from '../../src/backend/occupancy.mjs';
import { requestExport } from '../../src/backend/scoped-export.mjs';
import { privacyAction } from '../../src/backend/privacy-requests.mjs';
import { fixture, owner, renter, revise, scope } from './fixture.mjs';

describe('Tiện ích, hỗ trợ và vận hành cơ sở', () => {
  let store;
  beforeEach(() => {
    store = fixture();
    store.put('amenities', { id: 'wash', ownerId: owner.id, propertyId: 'p1', name: 'Máy giặt', capacity: 1, active: true });
  });
  const book = (startTime, endTime) => createRecord(store, owner, 'bookings', {
    tenantId: 't1', amenityId: 'wash', date: '2030-12-20', startTime, endTime,
  });
  it('UC61 · một chỗ, đặt trùng giờ bị chặn, hủy rồi có thể đặt lại', () => {
    const first = book('10:00', '11:00');
    expect(() => book('10:30', '11:30')).toThrow(/còn trống/);
    expect(store.list('bookings')).toHaveLength(1);
    performAction(store, owner, 'booking-cancel', { id: first.id });
    expect(book('10:30', '11:30').status).toBe('confirmed');
  });
  it('UC61 · chặn hai suất cùng người dù còn chỗ, cho phép tiếp giáp',()=>{
    revise(store,'amenities','wash',{capacity:2});
    book('09:00','10:00');
    expect(()=>book('09:59','10:30')).toThrow(/lịch/);
    expect(book('10:00','10:30').status).toBe('confirmed');
  });
  it('UC61 · thời lượng theo cấu hình riêng của tiện ích',()=>{
    updateRecord(store,owner,'amenities','wash',{maxMinutes:60});
    expect(()=>book('09:00','10:01')).toThrow(/60 phút/);
    expect(book('09:00','10:00').status).toBe('confirmed');
    updateRecord(store,owner,'amenities','wash',{maxMinutes:0});
    expect(book('10:00','13:00').status).toBe('confirmed');
  });
  it('UC61 · hai khung giờ tiếp giáp không chiếm chỗ của nhau', () => {
    book('10:00', '11:00');
    expect(book('11:00', '11:30').startTime).toBe('11:00');
  });
  it.each([['10:00', '10:00'], ['12:00', '11:00'], ['24:01', '24:35']])('UC61 · bác khung giờ %s–%s', (a, b) => {
    expect(() => book(a, b)).toThrow(/thời gian/);
    expect(store.list('bookings')).toHaveLength(0);
  });
  it.each([[0, false], [1, true], [100, true], [101, false]])('UC61 · sức chứa %i', (capacity, accepted) => {
    const create = () => createRecord(store, owner, 'amenities', { propertyId: 'p1', name: 'Tiện ích', capacity });
    if (accepted) expect(create().capacity).toBe(capacity);
    else expect(create).toThrow(/Sức chứa/);
  });
  it('UC45 · gửi lại cùng phiếu chỉ tạo một sự cố và một thông báo', () => {
    const input = { ...scope, title: 'Máy lạnh hỏng', category: 'Thiết bị', description: 'Máy lạnh không mát', submissionId: 'req-1' };
    const first = createRecord(store, renter, 'issues', input);
    expect(createRecord(store, renter, 'issues', input).id).toBe(first.id);
    expect(store.list('issues')).toHaveLength(1);
    expect(store.list('notifications')).toEqual([expect.objectContaining({ issueId: first.id, recipientUserId: owner.id })]);
  });
  it('UC47 · không thể đóng ngay một phiếu mới', () => {
    store.put('issues', { ...scope, id: 'issue', status: 'new' });
    expect(() => performAction(store, renter, 'issue-transition', { id: 'issue', status: 'closed' })).toThrow(expect.objectContaining({ status: 403 }));
    expect(store.get('issues', 'issue').status).toBe('new');
  });
  it('Phiếu hỗ trợ · người thuê gửi, chủ phản hồi, người thuê mở lại sau giải quyết', () => {
    const ticket = createRecord(store, renter, 'tickets', { roomId: 'r1', title: 'Hỏi phí', body: 'Kiểm tra giúp tiền vệ sinh' });
    const reply = performAction(store, owner, 'ticket-reply', { id: ticket.id, body: 'Đã kiểm tra' });
    expect(reply.messages.map(m => m.authorId)).toEqual([renter.id, owner.id]);
    expect(store.list('notifications')).toContainEqual(expect.objectContaining({ recipientUserId: renter.id }));
    performAction(store, owner, 'ticket-transition', { id: ticket.id, status: 'resolved' });
    expect(performAction(store, renter, 'ticket-transition', { id: ticket.id, status: 'open' }).status).toBe('open');
  });
  it('Thông báo · đánh dấu đọc hai lần chỉ có một người đọc', () => {
    store.put('notifications', { ...scope, id: 'notice', recipientUserId: renter.id, kind: 'general' });
    for (let i = 0; i < 2; i++) performAction(store, renter, 'notification-read', { id: 'notice' });
    expect(store.get('notifications', 'notice').readBy).toEqual([renter.id]);
  });
  it('Tài sản · ghi nhận một thiết bị tại đúng phòng và đọc lại trạng thái sau cập nhật', () => {
    const asset = createRecord(store, owner, 'assets', { roomId: 'r1', propertyId: 'p1', name: 'Máy lạnh', code: 'AC01' });
    updateRecord(store, owner, 'assets', asset.id, { status: 'repair' });
    expect(store.get('assets', asset.id)).toMatchObject({ roomId: 'r1', status: 'repair' });
  });
  it('Cài đặt · không nhận ngày thu thứ 29 của tháng', () => {
    expect(() => createRecord(store, owner, 'settings', { propertyId: 'p1', electricRate: 3500, waterRate: 15000, billingDay: 29 })).toThrow(/1 đến 28/);
  });
  it('UC66 · xem trước nhập 2 dòng trùng, báo đúng số dòng Excel và không lưu phòng', () => {
    const line = { propertyId: 'p1', code: '301', area: 30, capacity: 3, price: 1000000 };
    const result = previewImport(store, owner, { collection: 'rooms', propertyId: 'p1', rows: [line, line] });
    expect(result.valid).toEqual([0]);
    expect(result.errors.map(e => e.row)).toEqual([3]);
    expect(store.list('rooms').map(r => r.code)).toEqual(['101']);
  });
  it('UC67 · bản xuất thay đổi sau xem trước yêu cầu tạo bản xem trước mới', () => {
    const input = { propertyId: 'p1', operation: 'backup', collections: ['rooms'] };
    const { revision, counts } = requestExport(store, owner, input, false, 'test-only');
    expect(counts).toEqual({ rooms: 1 });
    expect(requestExport(store, owner, { ...input, revision }, true, 'test-only').data.rooms[0].id).toBe('r1');
    revise(store, 'rooms', 'r1', { code: '102' });
    expect(() => requestExport(store, owner, { ...input, revision }, true, 'test-only')).toThrow(expect.objectContaining({ status: 409 }));
  });
  it('UC67 · yêu cầu xóa lặp giữ một mã; hủy không xóa dữ liệu liên hệ', () => {
    revise(store, 'tenants', 't1', { email: 'unit@example.test' });
    const submit = () => privacyAction(store, renter, 'submit', { fields: ['email'] });
    const first = submit();
    expect(submit().id).toBe(first.id);
    expect(privacyAction(store, renter, 'cancel', { id: first.id }).status).toBe('cancelled');
    expect(store.get('tenants', 't1').email).toBe('unit@example.test');
  });
  it('Lưu trú · không nhận phòng đích đang có người ở', () => {
    store.put('rooms', { ...store.get('rooms', 'r1'), id: 'r2', code: '102' });
    expect(() => occupancyAction(store, owner, 'preview', { tenantId: 't1', roomId: 'r2', date: '2026-11-01' })).toThrow(/phòng trống/i);
    expect(store.get('tenants', 't1').roomId).toBe('r1');
  });
});
