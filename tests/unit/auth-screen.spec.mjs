// @vitest-environment jsdom
import { createElement } from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import App from '../../src/frontend/App.tsx';
import { Auth } from '../../src/frontend/auth.tsx';

afterEach(cleanup);
afterEach(() => history.replaceState(null, '', '/'));

it('UC02-TC05/07 · mã đã dùng báo đã hoàn tất, không mở phiên, không giữ mã trong URL', async () => {
  history.replaceState(null, '', '/?action=verify&token=used-fixture');
  const authenticated = vi.fn();
  const info = 'Liên kết đã được sử dụng. Email đã được xác thực. Bạn có thể đăng nhập.';
  vi.stubGlobal('fetch', async path => {
    if (path === '/api/health') return Response.json({ mailAvailable:true });
    if (path === '/api/auth/verify-email') return Response.json({error:info},{status:409});
    throw Error('Unexpected request');
  });
  render(createElement(Auth,{onAuthenticated:authenticated}));
  fireEvent.click(await screen.findByRole('button',{name:'Xác thực email'}));
  expect(await screen.findByText(info)).toBeDefined();
  expect(screen.getByRole('button',{name:'Đăng nhập'})).toBeDefined();
  expect(location.search).toBe('');
  expect(authenticated).not.toHaveBeenCalled();
});


function guestApi({ mailAvailable = true, unavailable = false } = {}) {
  const fetch = vi.fn(async path => {
    if (path === '/api/bootstrap') return Response.json({}, { status: unavailable ? 503 : 401 });
    if (path === '/api/health') return Response.json({ database: 'sqlite', mailAvailable });
    throw new Error('Unexpected API request: ' + path);
  });
  vi.stubGlobal('fetch', fetch);
  return fetch;
}

it('UC03 · người chưa có phiên vào được biểu mẫu đăng nhập', async () => {
  guestApi();
  render(createElement(App));
  expect(await screen.findByRole('heading', { name: 'Mừng bạn trở lại.' })).toBeDefined();
  expect(screen.getByRole('button', { name: 'Đăng nhập', exact: true })).toBeDefined();
});

it('UC05 · khi gửi thư khả dụng, người dùng mở đúng bước yêu cầu mã OTP', async () => {
  const fetch = guestApi();
  render(createElement(App));
  fireEvent.click(await screen.findByRole('button', { name: 'Quên mật khẩu?' }));
  expect(screen.getByRole('button', { name: 'Gửi mã OTP' })).toBeDefined();
  expect(fetch.mock.calls.every(([path]) => ['/api/health', '/api/bootstrap'].includes(path))).toBe(true);
});

it('Tải ứng dụng · lỗi máy chủ hiển thị nút thử lại, lần thử thành công trở về đăng nhập', async () => {
  guestApi({ unavailable: true });
  render(createElement(App));
  const retry = await screen.findByRole('button', { name: 'Thử kết nối lại' });
  const restored = guestApi();
  await act(async () => { fireEvent.click(retry); });
  expect(restored.mock.calls[0][0]).toBe('/api/bootstrap');
  expect(screen.getAllByRole('heading').map(heading => heading.textContent)).toContain('Mừng bạn trở lại.');
});

function authApi(query, health, responses = {}) {
  history.replaceState(null, '', '/' + query);
  const requests = [];
  vi.stubGlobal('fetch', async (path, options) => {
    if (path === '/api/health') return Response.json(health);
    if (!Object.hasOwn(responses, path)) throw Error('Unexpected route ' + path);
    requests.push({ path, body: JSON.parse(options.body) });
    return Response.json(responses[path]);
  });
  render(createElement(Auth, { onAuthenticated: vi.fn().mockResolvedValue(undefined) }));
  return requests;
}

it('PA5 không gợi ý hai tài khoản demo không tồn tại trong bộ cá nhân', async () => {
  authApi('', { database:'sqlite', demoAccounts:false, mailDelivery:'local-outbox' });
  await screen.findByRole('button', { name:'Đăng ký tài khoản người thuê' });
  expect(screen.queryByText(/khám phá bằng tài khoản mẫu/i)).toBeNull();
  expect(screen.queryByText('Chủ trọ')).toBeNull();
  expect(screen.queryByText('Người thuê')).toBeNull();
});

it('Bản demo SQLite thông thường vẫn có hai nút chọn tài khoản', async () => {
  authApi('', { database:'sqlite', demoAccounts:true });
  await screen.findByText('Chủ trọ');
  expect(screen.getByText('Người thuê')).toBeDefined();
});

function fillForm(button, values) {
  for (const [key, value] of Object.entries(values)) {
    const field = button.form.elements.namedItem(key);
    if (field.type === 'checkbox') {
      if (field.checked !== value) fireEvent.click(field);
    } else {
      fireEvent.change(field, { target: { value } });
    }
  }
  fireEvent.click(button);
}

it('UC01 · chủ trọ thấy thời hạn chờ và có thể để lại email khi Worker chưa có kênh thư', async () => {
  const message = 'Yêu cầu được giữ trong 7 ngày.';
  const requests = authApi('?action=register-landlord', { database: 'd1', landlordSignup: true, mailAvailable: false },
    { '/api/auth/landlord-signup': { delivery: 'pending', message } });
  await screen.findByText(/Trozy đang tạm ngừng gửi thư/);
  fillForm(screen.getByRole('button', { name: 'Đăng ký bằng email' }), { email: 'owner@example.test' });
  expect((await screen.findByRole('status')).textContent).toBe(message);
  expect(requests).toEqual([{ path: '/api/auth/landlord-signup', body: { email: 'owner@example.test' } }]);
  expect(screen.getByRole('link', { name: 'Yêu cầu liên kết mới' }).getAttribute('href')).toContain('register-landlord');
});

it('UC01 · mở liên kết chủ trọ, sửa mật khẩu xác nhận và hoàn tất đúng một lần', async () => {
  const email = 'owner@example.test';
  const requests = authApi('?action=create-landlord#token=fixture', { database: 'd1', landlordSignup: true, mailAvailable: true },
    { '/api/auth/landlord-activate': { email } });
  const submit = screen.getByRole('button', { name: 'Tạo tài khoản chủ trọ' });
  fillForm(submit, { name: 'Chủ QA', phone: '0911111111', password: 'test-password', confirmation: 'mismatch', consent: true });
  expect((await screen.findByRole('alert')).textContent).toContain('chưa khớp');
  expect(requests).toHaveLength(0);
  fillForm(submit, { confirmation: 'test-password' });
  await screen.findByRole('heading', { name: 'Mừng bạn trở lại.' });
  expect(requests).toHaveLength(1);
  expect(requests[0]).toMatchObject({ path: '/api/auth/landlord-activate', body: { token: 'fixture', name: 'Chủ QA' } });
  expect(location.hash).toBe('');
  expect(screen.getByDisplayValue(email)).toBeDefined();
});

it('UC05 · OTP và mật khẩu mới đi theo hai bước riêng và quay lại đăng nhập', async () => {
  const email = 'tenant@example.test';
  const requests = authApi('', { database: 'd1', landlordSignup: true, mailAvailable: true }, {
    '/api/auth/forgot-password': { message: 'Kiểm tra email' },
    '/api/auth/verify-reset-otp': { resetToken: 'reset-fixture' },
    '/api/auth/reset-password': { ok: true },
  });
  fireEvent.click(await screen.findByRole('button', { name: 'Quên mật khẩu?' }));
  fillForm(screen.getByRole('button', { name: 'Gửi mã OTP' }), { email });
  fillForm(await screen.findByRole('button', { name: 'Kiểm tra mã OTP' }), { otp: '123456' });
  fillForm(await screen.findByRole('button', { name: 'Lưu mật khẩu' }), { password: 'test-password', confirmation: 'test-password' });
  await waitFor(() => expect(screen.getByRole('heading', { name: 'Mừng bạn trở lại.' })).toBeDefined());
  expect(requests).toEqual([
    { path: '/api/auth/forgot-password', body: { email } },
    { path: '/api/auth/verify-reset-otp', body: { email, otp: '123456' } },
    { path: '/api/auth/reset-password', body: { token: 'reset-fixture', password: 'test-password', confirmation: 'test-password' } },
  ]);
});
