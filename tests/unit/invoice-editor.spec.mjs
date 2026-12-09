// @vitest-environment jsdom
import { createElement } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { AppContext } from '../../src/frontend/context.tsx';
import { Invoices } from '../../src/frontend/pages/Core.tsx';
import { TenancyPages } from '../../src/frontend/pages/Tenancy.tsx';
import { collections } from '../../src/frontend/types.ts';
import { fixture, owner, renter, scope } from './fixture.mjs';

afterEach(cleanup);

it('UC60 · người thuê xác nhận ngừng gửi xe rồi mới gửi yêu cầu', async () => {
  const store = fixture();
  store.put('vehicles', { ...scope,id:'bike',plate:'59-U1 12345',status:'active',fee:25000 });
  const data = Object.fromEntries(collections.map(key => [key, store.list(key)]));
  const remove = vi.fn().mockResolvedValue(undefined);
  render(createElement(AppContext.Provider, {value:{user:renter,propertyId:'p1',data,remove,notify:vi.fn()}},
    createElement(TenancyPages,{page:'vehicles'})));
  fireEvent.click(screen.getByRole('button',{name:'Ngừng gửi xe'}));
  expect(remove).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button',{name:'Xác nhận'}));
  expect(remove).toHaveBeenCalledExactlyOnceWith('vehicles','bike');
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
});

it('UC26/32 · trình soạn hiển thị giá mặc định trước cấu hình đầu tiên', () => {
  const store = fixture();
  store.put('settings', { id: 'settings', ...scope, effectiveFrom: '2026-12-01', electricMethod: 'fixed',
    electricFixedFee: 75000, waterMethod: 'meter', waterRate: 22000 });
  const data = Object.fromEntries(collections.map(key => [key, store.list(key)]));
  render(createElement(AppContext.Provider, { value: { user: owner, propertyId: 'p1', data } }, createElement(Invoices)));
  fireEvent.click(screen.getByRole('button', { name: 'Lập hóa đơn', exact: true }));
  fireEvent.change(screen.getByLabelText(/Kỳ hóa đơn/), { target: { value: '2026-11' } });
  expect(screen.getByLabelText(/Đơn giá điện/).value).toBe('3500');
  expect(screen.getByLabelText(/Đơn giá nước/).value).toBe('15000');
});

it('UC31 · người thuê xem giá, số lượng và phụ phí đúng tháng sau khi đã hẹn đổi giá', () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-11-20T05:00:00Z'));
  try {
    const store = fixture();
    store.put('services', { id: 'wifi', ...scope, name: 'Internet', active: true, unit: 'room',
      rate: 120000, effectiveFrom: '2026-12-01', rateHistory: [{ effectiveFrom: '2026-01-01', rate: 80000 }] });
    store.put('services', { id: 'old', ...scope, name: 'Phí đã ngừng', active: true, unit: 'room',
      rate: 30000, discontinuedAt: '2026-11-01' });
    for (const period of ['2026-10', '2026-11']) store.put('charges',
      { id: period, ...scope, period, reason: 'Vệ sinh ' + period, amount: 20000, type: 'charge' });
    const data = Object.fromEntries(collections.map(key => [key, store.list(key)]));
    render(createElement(AppContext.Provider, { value: { user: renter, propertyId: 'p1', data } },
      createElement(TenancyPages, { page: 'services' })));
    const row = screen.getByText('Internet').closest('tr');
    expect(within(row).getByRole('cell', { name: /80\.000\s*₫$/ })).toBeDefined();
    expect(within(row).getByRole('cell', { name: '1' })).toBeDefined();
    expect(screen.queryByText('Phí đã ngừng')).toBeNull();
    expect(screen.queryByText('Vệ sinh 2026-10')).toBeNull();
    expect(screen.getByText('Vệ sinh 2026-11')).toBeDefined();
  } finally { vi.useRealTimers(); }
});

it('UC30/32 · đổi kỳ hóa đơn chỉ hiện dịch vụ có hiệu lực cùng đơn giá của kỳ', () => {
  const store = fixture();
  const service = { propertyId: 'p1', unit: 'room', active: true, effectiveFrom: '2026-12-01' };
  store.put('services', { ...service, id: 'clean', name: 'Vệ sinh', rate: 50000 });
  store.put('services', { ...service, id: 'wifi', name: 'Internet', rate: 120000,
    rateHistory: [{ effectiveFrom: '2026-09-01', rate: 80000 }] });
  const data = Object.fromEntries(collections.map(key => [key, store.list(key)]));
  const context = { user: owner, propertyId: 'p1', data, action: vi.fn(), mutate: vi.fn() };
  render(createElement(AppContext.Provider, { value: context }, createElement(Invoices)));
  fireEvent.click(screen.getByRole('button', { name: 'Lập hóa đơn', exact: true }));
  const period = screen.getByLabelText(/Kỳ hóa đơn/);
  fireEvent.change(period, { target: { value: '2026-11' } });
  expect(screen.queryByDisplayValue('Vệ sinh')).toBeNull();
  expect(screen.getByDisplayValue('Internet')).toBeDefined();
  expect(screen.getByDisplayValue('80000')).toBeDefined();
  fireEvent.change(period, { target: { value: '2026-12' } });
  expect(screen.getByDisplayValue('Vệ sinh')).toBeDefined();
  expect(screen.getByDisplayValue('120000')).toBeDefined();
  expect(context.action).not.toHaveBeenCalled();
  expect(context.mutate).not.toHaveBeenCalled();
});
