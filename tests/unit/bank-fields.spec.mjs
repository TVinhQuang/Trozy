// @vitest-environment jsdom
import { createElement } from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, it, expect } from 'vitest';
import { BankFields, bankDetails, vietQRUrl, transferMemo } from '../../src/frontend/bank-fields.tsx';

afterEach(cleanup);

const draft = {
  bankName: 'Vietcombank', bankBin: '970436', bankAccount: '000 000 011', bankOwner: ' CHU TRO ',
};
function open(setting = draft) {
  const view = render(createElement('form', null, createElement(BankFields, { setting, propertyName: 'Cơ sở A' })));
  const form = view.container.querySelector('form');
  const show = () => fireEvent.click(screen.getByRole('button', {name:'Xem thử VietQR'}));
  return {form,show};
}
it('Chỉ tạo QR thử theo yêu cầu, không gắn tiền hoặc nội dung hóa đơn',()=>{
  const {form,show}=open();
  expect(bankDetails(form)).toEqual({...draft,bankAccount:'000000011',bankOwner:'CHU TRO'});
  expect(screen.queryByLabelText(/BIN/)).toBeNull();
  expect(screen.queryByRole('img')).toBeNull();
  show();
  const url = new URL(screen.getByRole('img').src);
  expect(url.pathname).toBe('/image/970436-000000011-qr_only.png');
  expect([...url.searchParams]).toEqual([['accountName','CHU TRO']]);
  fireEvent.change(screen.getByRole('combobox',{name:/Ngân hàng/}),{target:{value:'MBBank'}});
  expect(bankDetails(form).bankBin).toBe('970422');
  expect(screen.queryByRole('img')).toBeNull();
});
it('Thiếu ngân hàng và tên chủ toàn dấu cách đều không tạo mã thử',()=>{
  const {show}=open({...draft,bankBin:'',bankName:'',bankOwner:'   '});
  show();
  expect(screen.queryByRole('img')).toBeNull();
  fireEvent.change(screen.getByRole('combobox'),{target:{value:'Vietcombank'}});
  show();
  expect(screen.getByRole('alert').textContent).toMatch(/nhập đủ/);
  expect(screen.queryByRole('img')).toBeNull();
});
it('Lỗi tải ảnh không để lại mã cũ và vẫn có thể thử lại',()=>{
  const {show}=open();
  show();fireEvent.error(screen.getByRole('img'));
  expect(screen.queryByRole('img')).toBeNull();
  expect(screen.getByRole('alert').textContent).toMatch(/Chưa tải/);
  show();
  expect(screen.queryByRole('alert')).toBeNull();
  expect(screen.getByRole('img').getAttribute('referrerpolicy')).toBe('no-referrer');
});
it('Số dư và nội dung đối soát tách biệt với ký tự đặc biệt trong tên người nhận',()=>{
  const url = new URL(vietQRUrl('970436','0012','A & B',{amount:123000,content:'TROZY HD123 101'}));
  expect(Object.fromEntries(url.searchParams)).toEqual({accountName:'A & B',amount:'123000',addInfo:'TROZY HD123 101'});
});

it('Nội dung QR dùng đúng kỳ hóa đơn, cơ sở, phòng và mã đối soát',()=>{
  expect(transferMemo('2026-10','Nhà trọ An Nhiên','101','HD-10-101')).toBe('Dong tien thang 10 2026 Tro An Nhien P101 HD10101');
  const long=transferMemo('2025-01','Khu trọ Đống Đa '.repeat(8),'A-123456789','inv_998877665544');
  expect(long).toMatch(/^Tien tro thang 01 2025 Khu tro/);
  expect(long.length).toBeLessThanOrEqual(50);
  expect(long).toMatch(/^[a-zA-Z0-9 ]+$/);
  expect(long).toContain('665544');
});
