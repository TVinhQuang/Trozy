import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { authRoute, processLandlordSignups } from '../../src/cloudflare/auth.mjs';
import { openTestD1 } from '../fixtures/cloudflare-d1.mjs';

const day = 86400000;
const now = Date.UTC(2026, 11, 8);
const origin = 'https://qa.example.test';
const email = 'owner@example.test';
const details = { name: 'Chủ thử', phone: '0912345678', consent: true, password: 'test-password' };

describe('Đăng ký trên Worker và giao thư đang chờ', () => {
  let sql, env;
  beforeEach(() => {
    const fixture = openTestD1();
    sql = fixture.sql;
    env = { DB: fixture.db, TROZY_PUBLIC_URL: origin };
    vi.spyOn(Date, 'now').mockReturnValue(now);
  });
  afterEach(() => sql.close());

  function post(path, body) {
    const request = new Request(origin + '/api' + path, { method: 'POST' });
    return authRoute(env, request, path, body, null, (data, status = 200) => ({ data, status }));
  }
  function pending(address, requestedAt, due) {
    sql.prepare('INSERT INTO landlord_signups(email,requested_at,next_send_at) VALUES(?,?,?)').run(address, requestedAt, due);
  }
  function mailbox() {
    const messages = [];
    env.MAILER = { fetch: vi.fn(async (_url, options) => {
      messages.push(JSON.parse(options.body));
      return new Response(null, { status: 202 });
    }) };
    return messages;
  }

  it('Giữ yêu cầu chủ trọ khi chưa có mail, báo đúng trạng thái khi người thuê đăng ký', async () => {
    const result = await post('/auth/landlord-signup', { email: ' OWNER@example.test ' });
    expect(result).toMatchObject({ status: 202, data: { delivery: 'pending' } });
    await expect(post('/auth/register', { ...details, role: 'tenant', email })).rejects.toMatchObject({ status: 503 });
    await processLandlordSignups(env);
    expect(sql.prepare('SELECT email,token_hash,next_send_at FROM landlord_signups').get())
      .toMatchObject({ email, token_hash: null, next_send_at: now });
    expect(sql.prepare('SELECT count(*) AS n FROM users').get().n).toBe(0);
  });

  it('Lịch gửi xử lý năm yêu cầu đến hạn trước và bỏ qua yêu cầu đủ bảy ngày', async () => {
    const messages = mailbox();
    for (let i = 0; i < 6; i++) pending('queued' + i + '@example.test', now - day, now - 100 + i);
    pending('expired@example.test', now - 7 * day, 0);
    pending('later@example.test', now, now + 1);
    await processLandlordSignups(env);
    expect(messages.map(m => m.to)).toEqual([0, 1, 2, 3, 4].map(i => 'queued' + i + '@example.test'));
    await processLandlordSignups(env);
    expect(messages).toHaveLength(6);
    expect(messages[5].to).toBe('queued5@example.test');
    expect(sql.prepare('SELECT count(*) AS n FROM landlord_signups WHERE email=?').get('expired@example.test').n).toBe(0);
  });

  it('Lịch chạy chồng nhau chỉ giao một thư cho cùng yêu cầu', async () => {
    pending(email, now, now);
    const messages = mailbox();
    await Promise.all([processLandlordSignups(env), processLandlordSignups(env)]);
    expect(messages).toHaveLength(1);
    expect(sql.prepare('SELECT next_send_at,expires_at FROM landlord_signups WHERE email=?').get(email))
      .toMatchObject({ next_send_at: null, expires_at: now + day });
  });

  it.each([day - 1, day])('Liên kết được kiểm theo thời điểm mở sau %i ms', async delay => {
    const messages = mailbox();
    await post('/auth/landlord-signup', { email });
    const link = new URL(messages[0].url);
    expect([link.origin, link.searchParams.get('action')]).toEqual([origin, 'create-landlord']);
    const token = new URLSearchParams(link.hash.slice(1)).get('token');
    vi.mocked(Date.now).mockReturnValue(now + delay);
    const activate = () => post('/auth/landlord-activate', { ...details, token });
    if (delay < day) {
      expect(await activate()).toMatchObject({ status: 201, data: { email } });
      expect(sql.prepare('SELECT verified,role FROM users WHERE email=?').get(email)).toMatchObject({ verified: 1, role: 'landlord' });
    }
    await expect(activate()).rejects.toMatchObject({ status: 400 });
  });
});
