import { describe, expect, it, vi } from 'vitest';
import { authMail, deliverAuthMail, deliverNotificationMail, smtpConfigured } from '../../src/backend/mail.mjs';
import { openStore } from '../../src/backend/db.mjs';
import { deliverMail, mailConfigured } from '../../src/cloudflare/mail.mjs';

const recipient = 'resident@example.test';

describe('Trạng thái giao thư tại máy chủ Node', () => {
  const env = {SMTP_HOST:'smtp.example.test',SMTP_FROM:'trozy@example.test',SMTP_PORT:'587',TROZY_PUBLIC_URL:'https://qa.example.test'};
  it('Thất bại tạm thời khi gửi thư xác minh được ghi nhận, lần thử sau thành công và đóng kết nối', async () => {
    const store = openStore(':memory:');
    try {
      const record = {id:'verify-mail',email:recipient,kind:'verify',token:'unit-token'};
      store.db.prepare('INSERT INTO mail_outbox(id,email,kind,token,created_at) VALUES(?,?,?,?,?)').run(record.id,recipient,'verify',record.token,'2026-11-01');
      const state = () => store.db.prepare('SELECT status,delivered_at,delivery_error FROM mail_outbox WHERE id=?').get(record.id);
      const transport = {sendMail:vi.fn().mockRejectedValueOnce(Object.assign(new Error('temporary'),{code:'ETIMEDOUT'}))
        .mockResolvedValueOnce({accepted:[recipient]}),close:vi.fn()};
      const transportFactory = vi.fn(() => transport);
      expect(await deliverAuthMail(store,record,{env,transportFactory})).toBe(false);
      expect(state()).toMatchObject({status:'failed',delivery_error:'ETIMEDOUT',delivered_at:null});
      expect(await deliverAuthMail(store,record,{env,transportFactory})).toBe(true);
      expect(state()).toMatchObject({status:'sent',delivery_error:null,delivered_at:expect.any(String)});
      expect(transportFactory).toHaveBeenCalledWith(expect.objectContaining({secure:false,requireTLS:true,port:587}));
      expect(transport.sendMail.mock.calls[1][0]).toMatchObject({to:recipient,text:expect.stringContaining('token=unit-token')});
      expect(transport.close).toHaveBeenCalledTimes(2);
    } finally { store.close(); }
  });
  it('Gửi lại thông báo có tệp giữ nguyên nội dung và tăng số lần thử đúng một lần mỗi lượt', async () => {
    const store = openStore(':memory:');
    try {
      const record = {id:'notice-mail',email:recipient}, notice = {title:'Nội quy',body:'Bản cập nhật'};
      store.db.prepare('INSERT INTO notification_mail_outbox(id,notification_id,owner_id,user_id,email,created_at) VALUES(?,?,?,?,?,?)')
        .run(record.id,'n1','o1','t1',recipient,'2026-11-01');
      const file = {name:'note.txt',bytes:Buffer.from('Thử nghiệm'),type:'text/plain'};
      const sendMail = vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce({});
      const options = {env:{...env,SMTP_PORT:'465'},transportFactory:() => ({sendMail}),file};
      expect(await deliverNotificationMail(store,record,notice,options)).toBe(false);
      expect(await deliverNotificationMail(store,record,notice,options)).toBe(true);
      expect(store.db.prepare('SELECT status,attempts,last_error FROM notification_mail_outbox WHERE id=?').get(record.id))
        .toEqual({status:'sent',attempts:2,last_error:null});
      expect(sendMail.mock.calls[1][0]).toMatchObject({to:recipient,attachments:[{filename:file.name,content:file.bytes,contentType:file.type}]});
    } finally { store.close(); }
  });
});

describe('Chọn kênh gửi liên kết và OTP', () => {
  const smtp = { SMTP_HOST: 'mail.example.test', SMTP_FROM: 'trozy@example.test' };
  it.each([
    [{}, false], [{ SMTP_HOST: 'mail.example.test' }, false],
    [{ ...smtp, SMTP_USER: 'tester' }, false], [{ ...smtp, SMTP_PORT: 'abc' }, false],
    [smtp, true], [{ ...smtp, SMTP_USER: 'tester', SMTP_PASS: 'test', SMTP_PORT: '465' }, true],
  ])('Cấu hình SMTP cục bộ %#', (settings, expected) => {
    expect(smtpConfigured(settings)).toBe(expected);
  });

  it.each(['verify', 'change-email'])('Thư %s mở đúng trang xác thực của máy chủ', kind => {
    const message = authMail({ kind, email: recipient, token: 'token+test' }, {
      ...smtp, TROZY_PUBLIC_URL: 'https://qa.example.test',
    });
    const url = new URL(message.text.split('\n\n')[1]);
    expect(message.to).toBe(recipient);
    expect(url.origin).toBe('https://qa.example.test');
    expect(Object.fromEntries(url.searchParams)).toEqual({ action: 'verify', token: 'token+test' });
  });

  it('OTP vẫn tạo được thư khi không cần URL của giao diện', () => {
    const message = authMail({ kind: 'reset', email: recipient, token: '012345' }, {
      ...smtp, TROZY_PUBLIC_URL: 'missing-scheme',
    });
    expect(message.text).toContain('012345');
    expect(message.text).toContain('10 phút');
  });

  it.each([{}, { MAIL_FROM: smtp.SMTP_FROM }, { BREVO_API_KEY: 'fixture' }])(
    'Worker thiếu cấu hình thì không gọi nhà cung cấp (%#)', async env => {
      const fetch = vi.fn();
      vi.stubGlobal('fetch', fetch);
      expect(mailConfigured(env)).toBe(false);
      await expect(deliverMail(env, 'auth', { to: recipient })).rejects.toMatchObject({ status: 503 });
      expect(fetch).not.toHaveBeenCalled();
    });

  it.each([
    [{ kind: 'reset', otp: '012345' }, '012345'],
    [{ kind: 'verify', url: 'https://qa.example.test/?action=verify&token=fixture' }, 'token=fixture'],
    [{ kind: 'landlord-signup', subject: 'Tạo tài khoản', text: 'Mở liên kết đăng ký' }, 'Mở liên kết đăng ký'],
  ])('Worker chuyển đúng nội dung sang Brevo (%#)', async (message, expectedText) => {
    const fetch = vi.fn().mockResolvedValue(new Response(null, { status: 201 }));
    vi.stubGlobal('fetch', fetch);
    await deliverMail({ MAIL_FROM: smtp.SMTP_FROM, BREVO_API_KEY: 'fixture' }, 'auth', { ...message, to: recipient });
    const [url, options] = fetch.mock.calls[0];
    expect(url).toBe('https://api.brevo.com/v3/smtp/email');
    expect(JSON.parse(options.body)).toMatchObject({
      to: [{ email: recipient }], sender: { email: smtp.SMTP_FROM }, textContent: expect.stringContaining(expectedText),
    });
  });
});
