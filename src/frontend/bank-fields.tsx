import { useState, type ReactNode } from 'react';
import { QrCode } from 'lucide-react';
import type { RecordData } from './types';
import { banks, bankCode } from '../shared/banks.mjs';
import { Field } from './ui';

export function bankDetails(form: HTMLFormElement) {
  const data = new FormData(form);
  const field = (name: string) => String(data.get(name) ?? '').trim();
  const account = field('bankAccount');
  return {
    bankName: field('bankName'),
    bankBin: bankCode(field('bankName')),
    bankAccount: /^[\d\s]+$/.test(account) ? account.replace(/\s/g, '') : account,
    bankOwner: field('bankOwner'),
  };
}

// Quick Link accepts up to 50 characters. Keep the invoice month independent
// of the payment date, with space reserved for the room and reconciliation ID.
export function transferMemo(period: string, property: string, room: string, invoiceId: string) {
  const clean = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g,'d').replace(/Đ/g,'D').replace(/[^a-zA-Z0-9 ]/g,' ').replace(/ +/g,' ').trim();
  const [year, month] = period.split('-');
  const house = clean(property).replace(/^(?:nha )?tro /i, '') || 'Trozy';
  const code = clean(room).replaceAll(' ', '') || 'NA';
  const id = clean(invoiceId).replaceAll(' ', '');
  const prefix = 'Dong tien thang ' + month + ' ' + year + ' Tro ';
  const suffix = ' P' + code + ' ' + id;
  if (prefix.length + house.length + suffix.length <= 50) return prefix + house + suffix;
  const short = ' P' + code.slice(0, 6) + ' ' + id.slice(-6);
  const head = 'Tien tro thang ' + month + ' ' + year + ' ';
  return head + house.slice(0, 50 - head.length - short.length).trimEnd() + short;
}

export function vietQRUrl(bin: string, account: string, owner: string, invoice?: { amount: number; content: string }) {
  const params = new URLSearchParams();
  if (invoice) {
    params.set('amount', String(invoice.amount));
    params.set('addInfo', invoice.content);
  }
  params.set('accountName', owner);
  return 'https://img.vietqr.io/image/' + encodeURIComponent(bin) + '-' + encodeURIComponent(account) + '-qr_only.png?' + params;
}

export function BankFields({ setting, propertyName, submit }: { submit?: ReactNode; setting?: RecordData; propertyName: string }) {
  const [preview, setPreview] = useState<ReturnType<typeof bankDetails> | null>(null);
  const [error, setError] = useState('');
  function reset() { setPreview(null); setError(''); }
  function showPreview(form: HTMLFormElement | null) {
    reset();
    if (!form?.reportValidity()) return;
    const bank = bankDetails(form);
    if (Object.values(bank).some(value => !value)) {
      setError('Chọn ngân hàng và nhập đủ số tài khoản, tên chủ tài khoản để xem thử.');
      return;
    }
    if (!/^[a-z0-9]{1,19}$/i.test(bank.bankAccount)) {
      setError('Số tài khoản chỉ gồm chữ và số, tối đa 19 ký tự.'); return;
    }
    setPreview(bank);
  }
  return <>
    <p className="form-note field-full">Áp dụng cho hóa đơn còn nợ tại <b>{propertyName}</b>. Khi tiền về, bạn xác nhận trong mục Thanh toán.</p>
    <Field name="bankName" label="Ngân hàng" type="select" onChange={reset}
      defaultValue={Object.keys(banks).find(name => name === setting?.bankName && banks[name] === setting?.bankBin)
        ?? Object.keys(banks).find(name => banks[name] === setting?.bankBin) ?? ''}>
      <option value="">Chọn ngân hàng</option>
      {Object.keys(banks).map(name => <option key={name} value={name}>{name}</option>)}
    </Field>
    <Field name="bankAccount" label="Số tài khoản" defaultValue={setting?.bankAccount || ''} onChange={reset} maxLength={40} autoComplete="off" inputMode="numeric" />
    <Field name="bankOwner" label="Tên chủ tài khoản" defaultValue={setting?.bankOwner || ''} onChange={reset} maxLength={100} autoComplete="off" />
    <div className="field-full stack">
      <p className="form-note muted">Khi bạn xem thử, Trozy gửi thông tin tài khoản đến VietQR để tạo mã. Thay đổi chỉ áp dụng sau khi lưu.</p>
      <div className="form-actions">{submit}<button className="btn" type="button" onClick={e => showPreview(e.currentTarget.form)}><QrCode size={16} />Xem thử VietQR</button></div>
      {error && <p role="alert" className="form-error">{error}</p>}
      {preview && <div className="transfer-box" role="status">
        <div><h3>Kiểm tra tài khoản nhận tiền</h3>
          <p>{preview.bankName} · <b>{preview.bankAccount}</b></p><p>{preview.bankOwner}</p>
          <p>Quét mã bằng ứng dụng ngân hàng và đối chiếu tên người nhận trước khi lưu. Bạn có thể dừng ở bước kiểm tra, không cần chuyển tiền.</p>
        </div>
        <img width="160" height="160" alt="VietQR thử tài khoản nhận tiền" referrerPolicy="no-referrer"
          src={vietQRUrl(preview.bankBin, preview.bankAccount, preview.bankOwner)}
          onError={() => { setPreview(null); setError('Chưa tải được mã thử. Kiểm tra ngân hàng, số tài khoản và kết nối rồi thử lại.'); }} />
      </div>}
    </div>
  </>;
}
