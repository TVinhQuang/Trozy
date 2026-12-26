import { Copy } from 'lucide-react';
import { vietQRUrl, transferMemo } from '../bank-fields';
import type { RecordData } from '../types';
import { compareInvoice, previousPeriod } from '../../shared/invoice-comparison.mjs';
import { invoiceLines } from '../../shared/invoice-lines.mjs';
import { useEffect, useState } from 'react';
import { api, money, number, today } from '../api';
import { useApp, useRecords } from '../context';
import { Badge, DataTable } from '../ui';

export function invoiceState(invoice:RecordData){if(invoice.status==='cancelled'||invoice.status==='draft')return invoice.status;if(invoice.total===0)return 'no_amount_due';if(invoice.paid>=invoice.total)return 'paid';if(invoice.dueDate&&invoice.dueDate<today())return 'overdue';return invoice.paid>0?'partial':'unpaid';}
export const sum=(rows:RecordData[],key:string)=>rows.reduce((total,row)=>total+Number(row[key]||0),0);

type Values = Record<string, any>;
export const fileUrl = (id: string, inline = true) => `/api/files/${encodeURIComponent(id)}${inline ? '?inline=1' : ''}`;
export function BillBadge({invoice}:{invoice:RecordData}){
  const {user}=useApp();
  const state=invoiceState(invoice);
  const labels:Record<string,string>={paid:'Đã trả đủ',partial:'Đã trả một phần',unpaid:'Chưa trả',no_amount_due:'Không cần trả'};
  return <Badge value={state} label={user.role==='tenant'?labels[state]:undefined}/>;
}

export function BillComparison({invoice}:{invoice:RecordData}){
  const invoices=useRecords('invoices');
  const [expanded,setExpanded]=useState(false);
  const [prior,setPrior]=useState<RecordData|null>(null),[failed,setFailed]=useState(false);
  const period=previousPeriod(invoice.period);
  const matches=invoices.filter(r=>r.period===period&&r.status==='issued'&&!r.recoveryOf&&!r.finalInvoice&&!r.settlementId&&
    ['roomId','tenantId','propertyId','contractId'].every(k=>(r[k]??null)===(invoice[k]??null)));
  const previous=matches.length===1?matches[0]:null;
  const ready=previous?.summary?(prior?.id===previous.id&&prior?.version===previous.version?prior:null):previous;
  useEffect(()=>{
    if(!expanded||!previous?.summary||ready)return;
    const controller=new AbortController();
    setFailed(false);
    api<RecordData>('/invoices/'+encodeURIComponent(previous.id),{signal:controller.signal}).then(row=>{
      if(controller.signal.aborted)return;
      if(row.version!==previous.version)setFailed(true);else setPrior(row);
    }).catch(()=>{if(!controller.signal.aborted)setFailed(true);});
    return ()=>controller.abort();
  },[expanded,previous?.id,previous?.version,ready?.id]);
  if(invoice.status!=='issued'||invoice.settlementId||invoice.recoveryOf||invoice.finalInvoice)return null;
  const comparison=ready?compareInvoice(invoice,[ready]):null;
  const change=(diff:number)=>diff>0?'+'+money(diff):money(diff);
  return <details className="bill-comparison" onToggle={e=>setExpanded(e.currentTarget.open)}>
    <summary>So với kỳ trước · {previousPeriod(invoice.period)} {comparison&&<b>{change(comparison.delta)}</b>}</summary>
    {previous?.summary&&!ready?<p role="status">{failed?'Chưa lấy được kỳ trước. Đóng và mở lại để thử lại.':'Đang tải kỳ trước…'}</p>:!comparison?<p>Chưa có đủ dữ liệu cùng kỳ thuê để so sánh.</p>:<>
      <p>Tổng hóa đơn kỳ trước {money(comparison.previous.total)}, kỳ này {money(invoice.total)}.</p>
      {!comparison.lines.length&&<p>Các khoản không đổi.</p>}
      {comparison.lines.map(line=><div className="summary-line" key={line.name}><span>{line.name} {line.usage}</span><b>{change(line.diff)}</b></div>)}
    </>}
  </details>;
}

export function InvoiceLines({ invoice }: { invoice: Values }) {
  const items = invoiceLines(invoice);
  return <><div className="bill-lines"><DataTable rows={items.map((item, index) => ({ ...item, id: String(index) }))} columns={[{ key: 'name', label: 'Khoản thu',render:row=><div>{row.name}{row.notes&&<small className="block">{row.notes}</small>}{row.evidenceFileId&&<a href={fileUrl(row.evidenceFileId)} target="_blank" rel="noreferrer">Xem minh chứng</a>}</div> }, { key: 'quantity', label: 'Số lượng', render: row => number(row.quantity) }, { key: 'rate', label: 'Đơn giá', render: row => money(row.rate) }, { key: 'amount', label: 'Thành tiền', render: row => <b>{money(row.amount)}</b> }]}/></div><div className="summary-line total"><span>Tổng hóa đơn</span><b>{money(invoice.total ?? items.reduce((total, item) => total + Number(item.amount || 0), 0))}</b></div></>;
}

export function TransferInfo({invoice}:{invoice:RecordData}){
  const {data,refresh,stale,notify}=useApp(),[checking,setChecking]=useState(false),[failed,setFailed]=useState(''),[attempt,setAttempt]=useState(0);
  const settings=data.settings.find(s=>s.propertyId===invoice.propertyId);
  const amount=Math.max(0,invoice.total-invoice.paid),room=data.rooms.find(r=>r.id===invoice.roomId)?.code||invoice.roomCode||invoice.roomId;
  async function reload(){
    setChecking(true);
    try{await refresh();setFailed('');setAttempt(n=>n+1);}
    catch{/* The shared connection warning stays visible until a fresh snapshot arrives. */}
    finally{setChecking(false);}
  }
  useEffect(()=>{
    function visibility(){
      if(document.visibilityState==='hidden')setChecking(true);
      else void reload();
    }
    document.addEventListener('visibilitychange',visibility);
    return ()=>document.removeEventListener('visibilitychange',visibility);
  },[refresh]);
  if(invoice.status!=='issued'||!amount)return null;
  if(stale||checking)return <div className="sync-alert" role="status">{checking?'Đang kiểm tra số dư…':'Chưa xác minh được số dư. Tạm ẩn mã QR.'}<button className="btn" disabled={checking} onClick={reload}>Tải lại</button></div>;
  if(!settings?.bankAccount||!settings.bankBin||!settings.bankOwner)return <div className="callout"><p>Chưa đủ thông tin tài khoản nhận tiền. Vui lòng liên hệ chủ trọ.</p></div>;
  const property = data.properties.find(p => p.id === invoice.propertyId);
  const content = transferMemo(invoice.period, property?.name || invoice.propertyName || invoice.propertyId, room, invoice.id);
  const src=vietQRUrl(settings.bankBin,settings.bankAccount,settings.bankOwner,{amount,content});
  const fields = [
    {label:'Số tài khoản', value:settings.bankAccount},
    {label:'Số tiền còn phải trả', value:money(amount), copy:String(amount)},
    {label:'Nội dung chuyển khoản', value:content},
  ];
  async function copy(label: string, value: string) {
    try {
      await navigator.clipboard.writeText(value);
      notify('Đã sao chép ' + label.toLowerCase() + '.');
    } catch {
      notify('Không sao chép tự động được. Hãy chọn phần chữ cần sao chép.', 'error');
    }
  }
  return <section className="transfer-box invoice-transfer" aria-label="Thông tin chuyển khoản">
    <div><h3>Thông tin chuyển khoản</h3>
      <p><strong>{settings.bankOwner}</strong> · {settings.bankName}</p>
      <dl>{fields.map(field => <div key={field.label}>
        <dt>{field.label}</dt>
        <dd><b>{field.value}</b><button type="button" className="icon-button" title={'Sao chép ' + field.label.toLowerCase()}
          aria-label={'Sao chép ' + field.label.toLowerCase()} onClick={() => copy(field.label,field.copy ?? field.value)}><Copy size={17}/></button></dd>
      </div>)}</dl>
      <p>Chủ trọ xác nhận sau khi nhận tiền.</p>
      <button type="button" className="btn btn-sm" onClick={reload}>Làm mới thông tin thanh toán</button>
    </div>
    {failed===src ? <p role="status">Chưa tải được mã VietQR. Bạn có thể dùng thông tin chuyển khoản trên.</p>
      : <img key={src+attempt} width="180" height="180" alt="VietQR chuyển khoản hóa đơn" referrerPolicy="no-referrer" src={src} onError={()=>setFailed(src)}/>}
  </section>;
}
export function actualCashAmount(row: Values) { const kind = row.kind || row.type || 'receipt'; if(kind==='invoice_credit'||kind==='transfer_report'||kind==='deposit_offset'||row.status==='pending'||row.status==='rejected'||kind==='credit_apply')return 0; return kind === 'refund' ? -Math.abs(Number(row.amount || 0)) : Number(row.amount || 0); }
