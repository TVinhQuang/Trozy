import { beforeEach, describe, expect, it } from 'vitest';
import { createRecord, performAction, publicTenant, visible } from '../../src/backend/domain.mjs';
import { publicPrivacyRequest } from '../../src/backend/privacy-requests.mjs';
import { passwordHash, passwordMatches } from '../../src/backend/db.mjs';
import { safeUser } from '../../src/backend/model.mjs';
import { screenContractText } from '../../src/shared/contract-screen.mjs';
import { acceptsNotice } from '../../src/shared/notification-preferences.mjs';
import { fixture, owner, renter, revise, scope } from './fixture.mjs';

describe('Tài khoản, hồ sơ, lưu trú và hợp đồng', () => {
  let store;
  beforeEach(() => { store = fixture(); });
  it('UC03 · mật khẩu đúng được nhận, mật khẩu khác và hash cũ hỏng bị từ chối', () => {
    const stored = passwordHash('sample-fixture');
    expect(passwordMatches('sample-fixture', stored)).toBe(true);
    expect(passwordMatches('another-fixture', stored)).toBe(false);
    expect(passwordMatches('sample-fixture', 'invalid')).toBe(false);
  });
  it('UC06/07 · hồ sơ trả về có tùy chọn mặc định và giữ lựa chọn người dùng', () => {
    const account = safeUser({ ...renter, notification_preferences: '{"general":false}', verified: 1, password_hash: 'PRIVATE' });
    expect(account.notificationPreferences).toMatchObject({ general: false, invoices: true });
    expect(account.verified).toBe(true);
    expect(account).not.toHaveProperty('password_hash');
  });
  it.each([
    ['app', { automatic: true, kind: 'invoice' }, { invoices: false }, true],
    ['email', { automatic: true, kind: 'invoice' }, { invoices: false }, false],
    ['email', { kind: 'maintenance' }, { emailNotifications: false }, false],
    ['email', { kind: 'maintenance' }, { maintenance: false, email_maintenance: true }, true],
    ['app', { kind: 'support' }, { general: false }, false],
    ['app', { source: 'utility-ai' }, { general: false, alerts: true }, true],
  ])('UC07 · tùy chọn theo kênh (%s, %j, %j)', (channel, notice, preferences, expected) => {
    expect(acceptsNotice(preferences, notice, channel)).toBe(expected);
  });
  it.each([
    ['invoices', { status: 'issued' }, true], ['invoices', { status: 'draft' }, false],
    ['contracts', { status: 'draft' }, false], ['documents', { visibility: 'landlord' }, false],
    ['readings', { confirmed: false, period: '2026-11' }, false],
    ['readings', { confirmed: true, period: '2026-11' }, true],
    ['readings', { confirmed: true, period: '2025-12' }, false],
  ])('Dữ liệu người thuê · %s %j', (collection, fields, expected) => {
    expect(visible(store, renter, collection, { ...scope, ...fields })).toBe(expected);
  });
  it('UC44 · người đã trả vẫn xem hóa đơn cũ nhưng không còn thấy tiện ích hiện hành', () => {
    revise(store, 'tenants', 't1', { status: 'left' });
    revise(store, 'contracts', 'c1', { status: 'ended' });
    expect(visible(store, renter, 'invoices', { ...scope, status: 'issued' })).toBe(true);
    expect(visible(store, renter, 'amenities', scope)).toBe(false);
  });
  it('UC15 · thông tin đại diện và thành viên cũ vẫn đọc được và chỉ hiện số đã che', () => {
    const old = publicTenant({ id: 't1', identityNumber: '000000001234', members: ' An, Bình; Chi ' }, 'tenant');
    expect(old.identityNumber).toBe('••••1234');
    expect(old.memberProfiles.map(m => m.name)).toEqual(['An', 'Bình', 'Chi']);
  });
  it.each([
    ['HỢP ĐỒNG THUÊ\nPhòng: 101\nCCCD: 000000001234', 'HỢP ĐỒNG THUÊ\nPhòng: 101'],
    ['THẺ CĂN CƯỚC\nPhòng 101', ''], ['HỢP ĐỒNG THUÊ', ''], ['', ''],
  ])('UC16 · lọc chữ trước khi đọc hợp đồng %j', (text, expected) => {
    expect(screenContractText(text)).toBe(expected);
  });
  it('UC24 · xác nhận đúng phiên bản một lần, dù nhấn lại', () => {
    const accept = () => performAction(store, renter, 'contract-accept', { id: 'c1', version: 1 });
    expect(accept().acceptedBy).toBe(renter.id);
    expect(accept().acceptedVersion).toBe(1);
    expect(store.list('notifications')).toHaveLength(1);
    expect(store.list('audits')).toHaveLength(1);
  });
  it('UC24 · không ghi xác nhận của phiên bản đã hết hiệu lực', () => {
    revise(store, 'contracts', 'c1', { version: 2 });
    expect(() => performAction(store, renter, 'contract-accept', { id: 'c1', version: 1 })).toThrow(expect.objectContaining({ status: 409 }));
    expect(store.get('contracts', 'c1').acceptedBy).toBeUndefined();
  });
  it('UC08 · tạo cơ sở cũng khởi tạo bộ cấu hình riêng cho cơ sở mới', () => {
    const property = createRecord(store, owner, 'properties', { name: 'Bình Minh', address: '12 Đường Thử' });
    expect(store.list('settings')).toEqual([expect.objectContaining({ propertyId: property.id, billingDay: 5 })]);
  });
  it('UC12 · cho phép cùng số phòng ở cơ sở khác và chặn trùng trong cùng cơ sở', () => {
    const property = createRecord(store, owner, 'properties', { name: 'Bình Minh', address: '12 Đường Thử' });
    const input = { code: '101', area: 20, capacity: 2, price: 3000000 };
    expect(createRecord(store, owner, 'rooms', { ...input, propertyId: property.id }).propertyId).toBe(property.id);
    expect(() => createRecord(store, owner, 'rooms', { ...input, propertyId: 'p1' })).toThrow();
  });
  it('UC67 · người thuê xem kết quả yêu cầu riêng tư, dữ liệu duyệt nội bộ được lọc', () => {
    const row = { id: 'pr', status: 'reviewed', review: {}, fingerprint: 'hash', previewId: 'preview', verifiedBy: 'owner' };
    expect(publicPrivacyRequest(row, 'tenant')).toEqual({ id: 'pr', status: 'reviewed' });
    expect(publicPrivacyRequest(row, 'landlord', true)).toMatchObject({ previewId: 'preview', verifiedBy: 'owner' });
  });
});
