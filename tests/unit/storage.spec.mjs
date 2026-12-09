import { describe, expect, it, vi } from 'vitest';
import { openOwnerStore } from '../../src/cloudflare/store.mjs';
import { accessLogQuery } from '../../src/backend/access-log.mjs';
import { tenantLinkRoutes } from '../../src/backend/tenant-link.mjs';
import { deliverMail } from '../../src/cloudflare/mail.mjs';
import { exportJobs, finishExport, ownedExport, prepareExportFile, requestExport } from '../../src/backend/scoped-export.mjs';
import { fixture, owner, scope } from './fixture.mjs';

describe('UC67 · xuất dữ liệu theo cơ sở', () => {
  const request = { propertyId: 'p1', operation: 'export', collections: ['rooms', 'tenants'] };
  const key = 'fixture-only';
  it('Tệp nhỏ khớp bản xem trước, loại mã mời và phòng thuộc cơ sở khác', () => {
    const store = fixture();
    store.put('rooms', { ...store.get('rooms', 'r1'), id: 'elsewhere', propertyId: 'p2' });
    store.put('tenants', { ...store.get('tenants', 't1'), inviteCode: 'fixture', inviteExpiresAt: 123 });
    const { counts, revision } = requestExport(store, owner, request, false, key);
    expect(counts).toEqual({ rooms: 1, tenants: 1 });
    const file = requestExport(store, owner, { ...request, revision }, true, key);
    expect(file.data.rooms.map(room => room.id)).toEqual(['r1']);
    expect(file.data.tenants[0].id).toBe('t1');
    expect(file.data.tenants[0]).not.toHaveProperty('inviteCode');
    expect(file.data.tenants[0]).not.toHaveProperty('inviteExpiresAt');
    store.put('rooms', { ...store.get('rooms', 'r1'), code: '102' });
    expect(() => requestExport(store, owner, { ...request, revision }, true, key)).toThrow(/xem trước lại/);
  });

  it.each([false, true])('Tệp lớn · trạng thái và người nhận khi dữ liệu thay đổi = %s', changed => {
    const store = fixture();
    for (let index = 0; index < 998; index++) store.put('rooms', {
      ...scope, id: 'room-' + index, code: String(index),
    });
    const { revision } = requestExport(store, owner, request, false, key);
    const download = () => requestExport(store, owner, { ...request, revision }, true, key);
    const queued = download();
    expect(download()).toEqual(queued);
    expect(exportJobs(store, owner, 'p1')).toEqual([{ ...queued, operation: 'export' }]);
    expect(() => ownedExport(store, owner, queued.jobId)).toThrow(/chưa sẵn sàng/);
    const job = store.get('exportJobs', queued.jobId);
    if (changed) store.remove('rooms', 'room-1');
    const payload = prepareExportFile(store, owner, job);
    if (changed) expect(payload).toBeNull();
    else expect(JSON.parse(payload).data.rooms).toHaveLength(999);
    finishExport(store, job, Boolean(payload));
    expect(store.get('notifications', 'notice_' + job.id).recipientUserId).toBe(owner.id);
    expect(store.get('exportJobs', job.id).status).toBe(changed ? 'failed' : 'ready');
    if (!changed) expect(ownedExport(store, owner, job.id).id).toBe(job.id);
    store.put('exportJobs', { ...job, expiresAt: 0 });
    expect(exportJobs(store, owner, 'p1')).toEqual([]);
    expect(() => ownedExport(store, owner, job.id)).toThrow(/hết hạn/);
  });
});

// Return only the D1 binding interface. All read isolation, revision handling,
// savepoints, and generated changes are executed by the production adapter.
async function openFixture() {
  const db = {
    prepare: sql => ({ bind: (...args) => ({ sql, args }) }),
    batch: vi.fn().mockResolvedValueOnce([
      { results: [{ version: 7 }] },
      { results: [{ collection: 'rooms', id: 'r1', data: JSON.stringify({ ...scope, id: 'r1', code: '101' }) }] },
      { results: [] }, { results: [owner] },
    ]).mockResolvedValue([]),
  };
  return { db, store: await openOwnerStore({ DB: db, TROZY_DATA_KEY: '01'.repeat(32) }, owner) };
}

describe('Lưu dữ liệu và nhật ký', () => {
  it('Đọc đối tượng độc lập, sửa bản sao không sửa dữ liệu lưu', async () => {
    const { store } = await openFixture();
    store.get('rooms', 'r1').code = 'temp';
    expect(store.list('rooms', owner.id)[0].code).toBe('101');
    expect(store.list('rooms', 'other')).toEqual([]);
  });
  it('Xem trước và giao dịch thất bại hoàn nguyên thay đổi', async () => {
    const { store, db } = await openFixture();
    const edit = () => store.put('rooms', { ...store.get('rooms', 'r1'), code: '102' });
    expect(store.preview(edit).code).toBe('102');
    expect(() => store.transaction(() => { edit(); throw Error('cancel'); })).toThrow('cancel');
    await store.commit();
    expect(db.batch).toHaveBeenCalledTimes(1);
    expect(store.get('rooms', 'r1').code).toBe('101');
  });
  it('Lưu thay đổi có số phiên bản nguồn và thông báo 409 khi dữ liệu đã đổi', async () => {
    const { store, db } = await openFixture();
    store.put('rooms', { ...store.get('rooms', 'r1'), code: '102' });
    db.batch.mockRejectedValueOnce(new Error('revision_conflict'));
    await expect(store.commit()).rejects.toMatchObject({ status: 409 });
    const [revision, update] = db.batch.mock.lastCall[0];
    expect(revision.args).toEqual([owner.id, 7]);
    expect(update.args).toContain('r1');
  });
  it('UC68 · lọc cùng ngày quy ra ranh giới UTC theo giờ Việt Nam', () => {
    const q = new URLSearchParams({ propertyId: 'p1', from: '2026-12-01', to: '2026-12-01', action: 'view' });
    expect(accessLogQuery(fixture(), owner, q).args).toEqual([owner.id, 'p1', 'view', '2026-11-30T17:00:00.000Z', '2026-12-01T16:59:59.999Z']);
  });
  it.each([['2026-02-30', '2026-03-01'], ['2026-12-05', '2026-12-01']])('UC68 · bác khoảng ngày %s đến %s', (from, to) => {
    expect(() => accessLogQuery(fixture(), owner, new URLSearchParams({ propertyId: 'p1', from, to }))).toThrow();
  });
});

describe('Bộ điều khiển liên kết hồ sơ và giao diện gửi thư', () => {
  const applicant = { id: 'new', role: 'tenant', verified: true, email: 'new@example.test' };
  it.each([
    ['new@example.test', [1, 1], 'linked'], ['different@example.test', [1], 'pending'],
  ])('UC18 · email hồ sơ %s', async (profileEmail, changes, expected) => {
    const first = vi.fn().mockResolvedValue({ id: 't1', owner_id: owner.id, profile_email: profileEmail });
    const batch = vi.fn().mockResolvedValue(changes);
    const controller = tenantLinkRoutes({ first, batch });
    await expect(controller.submit(applicant, ' test-code ')).resolves.toEqual({ ok: true, status: expected });
    expect(first.mock.calls[0][1][1]).toBe('TEST-CODE');
    expect(batch).toHaveBeenCalledOnce();
  });
  it('UC18 · mã mời hết hạn không tạo yêu cầu liên kết', async () => {
    const batch = vi.fn();
    const controller = tenantLinkRoutes({ first: async () => null, batch });
    await expect(controller.submit(applicant, 'gone')).rejects.toMatchObject({ status: 400 });
    expect(batch).not.toHaveBeenCalled();
  });
  it.each(['approve', 'reject'])('UC18 · tiếp nhận quyết định %s và lưu kết quả', async decision => {
    const controller = tenantLinkRoutes({
      first: async () => ({ id: 'req', user_id: 'new', tenant_id: 't1', status: 'pending' }),
      batch: async () => [1, 1, 1],
    });
    const result = await controller.decide(owner, { id: 'req', decision });
    expect(result.status).toBe(decision === 'approve' ? 'approved' : 'rejected');
  });
  it('UC02 · thư xác thực giữ đúng người nhận khi nhà cung cấp chấp nhận', async () => {
    const fetch = vi.fn().mockResolvedValue(new Response(null, { status: 202 }));
    const mail = { to: 'qa@example.test', url: 'https://example.test/verify' };
    await deliverMail({ MAILER: { fetch } }, 'verify', mail);
    expect(JSON.parse(fetch.mock.calls[0][1].body)).toEqual(mail);
  });
  it('UC02 · gửi thất bại phải báo lỗi', async () => {
    const fetch = vi.fn().mockResolvedValue(new Response(null, { status: 503 }));
    await expect(deliverMail({ MAILER: { fetch } }, 'verify', {})).rejects.toMatchObject({ status: 503 });
  });
});
