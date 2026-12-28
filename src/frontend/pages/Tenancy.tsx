import {defaultServiceItems, nextBillingPeriod, servicePriceForPeriod, vehicleAppliesInPeriod} from '../../shared/service-pricing.mjs';
import {isDepositReturn, operatingEntries} from '../../shared/ledger.mjs';
import {BusinessPdfLink} from '../business-pdf-link';
import {ReceiptCorrection} from '../receipt-correction';
import {OccupancyDialog} from '../occupancy-dialog';
import {PaperContractInput} from '../paper-contract-input';
import {linkRequestsPath,type TenantLinkRequest} from '../tenant-link';
import {pollWhileVisible} from '../tenant-updates';
import { useEffect, useRef, useState, type ChangeEvent, type FormEvent, type ReactNode } from 'react';
import { ArrowDownLeft, ArrowUpRight, Building2, CalendarDays, Check, CheckCheck, Copy, Download, FileText, KeyRound, Landmark, Plus, ReceiptText, Send, ShieldCheck, Users, Wallet, X } from 'lucide-react';
import { api, date, download, money, today } from '../api';
import { useApp, useRecords } from '../context';
import type { PageId, RecordData } from '../types';
import { Badge, DataTable, EmptyState, EntityPage, Modal, PageHeader, releaseNumberOnWheel, statusLabel, type FieldDefinition } from '../ui';

type Option = { value: string; label: string };
type FormValues = Record<string, any>;
type FormDialogProps = { title: string; fields: FieldDefinition[]; initial?: FormValues; description?: ReactNode; submitLabel?: string; onClose: () => void; onSubmit: (values: FormValues) => Promise<unknown> };

function FormDialog({ title, fields, initial = {}, description, submitLabel = 'Lưu thông tin', onClose, onSubmit }: FormDialogProps) {
  const [values, setValues] = useState<FormValues>(() => Object.fromEntries(fields.map(field => [field.name, initial[field.name] ?? field.defaultValue ?? (field.type === 'checkbox' ? false : '')])));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(''); setSaving(true);
    try {
      const payload = { ...values };
      delete payload.paperContract;
      for (const field of fields) if (field.type === 'number' && payload[field.name] !== '') payload[field.name] = Number(payload[field.name]);
      await onSubmit(payload); onClose();
    } catch (failure) { setError(failure instanceof Error ? failure.message : 'Không thể lưu thông tin.'); }
    finally { setSaving(false); }
  }
  return <Modal title={title} onClose={onClose} wide={fields.length > 5}>
    <form onSubmit={submit} onChange={()=>setError('')} className="stack">
      {description && <div className="muted">{description}</div>}
      <div className="form-grid">{fields.map(field => {
        if(field.name==='paperContract')return <div className="field-full" key={field.name}><PaperContractInput collection="contracts" id={initial.id} onApply={confirmed=>setValues(old=>({...old,...confirmed}))}/></div>;
        const id = `tenancy-${field.name}`;
        const controlProps = { id, name: field.name, required: field.required, disabled: saving, value: values[field.name] ?? '', onChange: (event: ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setValues(old => ({ ...old, [field.name]: event.target.value })) };
        return <div className={`field${field.full ? ' field-full' : ''}`} key={field.name}>
          {field.type === 'checkbox' ? <label className="inline"><input id={id} name={field.name} type="checkbox" checked={!!values[field.name]} disabled={saving} onChange={event => setValues(old => ({ ...old, [field.name]: event.target.checked }))}/>{field.label}</label> : <>
            <label htmlFor={id}>{field.label}{field.required && <span className="required"> *</span>}</label>
            {field.type === 'select' ? <select {...controlProps}><option value="">Chọn {field.label.toLocaleLowerCase('vi')}</option>{field.options?.map(option => <option value={option.value} key={option.value}>{option.label}</option>)}</select> : field.type === 'textarea' ? <textarea {...controlProps} rows={4}/> : field.type === 'file' ? <input id={id} name={field.name} type="file" disabled={saving} accept="image/*,.pdf" onChange={event => setValues(old => ({ ...old, [field.name]: event.target.files?.[0] || null }))}/> : <input {...controlProps} onWheel={releaseNumberOnWheel} type={field.type || 'text'} min={field.min} step={field.type === 'number' ? (field.step ?? 1) : undefined}/>}
          </>}
        </div>;
      })}</div>
      {error && <div className="form-error" role="alert">{error}</div>}
      <div className="form-actions"><button type="button" className="btn btn-secondary" onClick={onClose} disabled={saving}>Huỷ</button><button type="submit" className={`btn ${submitLabel.startsWith('Gửi') || submitLabel.startsWith('Đặt') ? 'btn-primary' : 'btn-success'}`} disabled={saving}>{saving ? 'Đang lưu…' : submitLabel}</button></div>
    </form>
  </Modal>;
}

function ConfirmDialog({ title, children, actionLabel, onClose, onConfirm, danger = false }: { title: string; children: ReactNode; actionLabel: string; onClose: () => void; onConfirm: () => Promise<unknown>; danger?: boolean }) {
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  return <Modal title={title} onClose={onClose}><div className="stack">{children}{error && <div className="form-error" role="alert">{error}</div>}<div className="form-actions"><button className="btn btn-secondary" onClick={onClose} disabled={busy}>Huỷ</button><button className={`btn ${danger ? 'btn-danger' : 'btn-success'}`} disabled={busy} onClick={async () => { setBusy(true); setError(''); try { await onConfirm(); onClose(); } catch (failure) { setError(failure instanceof Error ? failure.message : 'Không thể thực hiện.'); } finally { setBusy(false); } }}>{busy ? 'Đang xử lý…' : actionLabel}</button></div></div></Modal>;
}

function Metric({ label, value, icon, detail }: { label: string; value: ReactNode; icon: ReactNode; detail?: string }) {
  return <div className="stat-card"><div className="stat-top"><span>{label}</span><span className="stat-icon">{icon}</span></div><div className="stat-value">{value}</div>{detail && <div className="stat-note muted">{detail}</div>}</div>;
}

function Details({ values }: { values: [string, ReactNode][] }) {
  return <dl className="detail-grid">{values.map(([label, value]) => <div key={label}><dt className="muted">{label}</dt><dd>{value || '—'}</dd></div>)}</dl>;
}

function useLookups() {
  const app = useApp();
  const property = (id: string) => app.data.properties.find(row => row.id === id);
  const room = (id: string) => app.data.rooms.find(row => row.id === id);
  const tenant = (id: string) => app.data.tenants.find(row => row.id === id);
  const defaultProperty = app.propertyId || app.data.properties.find(row => !row.archived)?.id || '';
  const myTenant = app.data.tenants.find(row => row.id === app.user.tenantId || row.userId === app.user.id) || app.data.tenants[0];
  const propertyOptions = app.data.properties.filter(row => !row.archived).map(row => ({ value: row.id, label: row.name }));
  const roomOptions = app.data.rooms.filter(row => row.status !== 'archived').map(row => ({ value: row.id, label: `${row.code} · ${property(row.propertyId)?.name || 'Cơ sở'}` }));
  const tenantOptions = app.data.tenants.filter(row => row.status !== 'left').map(row => ({ value: row.id, label: `${row.name}${room(row.roomId)?.code ? ` · Phòng ${room(row.roomId)?.code}` : ''}` }));
  const isLandlord = app.user.role === 'landlord';
  return { ...app, property, room, tenant, defaultProperty, myTenant, propertyOptions, roomOptions, tenantOptions, isLandlord };
}

const propertyField = (options: Option[]): FieldDefinition => ({ name: 'propertyId', label: 'Cơ sở', type: 'select', options, required: true });
const roomField = (options: Option[], required = true): FieldDefinition => ({ name: 'roomId', label: 'Phòng', type: 'select', options, required });
const tenantField = (options: Option[], required = true): FieldDefinition => ({ name: 'tenantId', label: 'Người thuê', type: 'select', options, required });
const moneyField = (name: string, label: string, required = true): FieldDefinition => ({ name, label, type: 'number', min: 0, required });
const textField = (name: string, label: string, required = false, full = false): FieldDefinition => ({ name, label, required, full });

function Properties() {
  const { data, user, mutate, notify } = useApp();
  const [overview,setOverview]=useState<RecordData|null>(null);
  const [archive, setArchive] = useState<RecordData | null>(null);
  const active = data.properties.filter(row => !row.archived);
  return <div className="page-stack">
    <div className="stats-grid"><Metric label="Cơ sở đang hoạt động" value={active.length} icon={<Building2 size={18}/>}/><Metric label="Tổng số phòng" value={data.rooms.filter(row => row.status !== 'archived').length} icon={<KeyRound size={18}/>}/><Metric label="Phòng đang thuê" value={data.rooms.filter(row => row.status === 'occupied').length} icon={<Users size={18}/>}/><Metric label="Cơ sở đã lưu trữ" value={data.properties.filter(row => row.archived).length} icon={<Landmark size={18}/>}/></div>
    <EntityPage collection="properties" title="Cơ sở nhà trọ" description="Thông tin liên hệ, tầng và nội quy của từng cơ sở." canCreate={user.role === 'landlord'} canEdit={user.role === 'landlord'} canDelete={user.role === 'landlord'}
      defaults={{ floors: 1, archived: false }}
      fields={[textField('name', 'Tên cơ sở', true), textField('address', 'Địa chỉ', true, true), {name:'description',label:'Mô tả cơ sở',type:'textarea'}, {name:'zones',label:'Các tòa nhà, khu hoặc dãy (mỗi dòng một mục)',type:'textarea'}, textField('contact', 'Người liên hệ'), { name: 'phone', label: 'Số điện thoại', type: 'tel' }, { name: 'floors', label: 'Số tầng', type: 'number', min: 1, required: true }, { name: 'rules', label: 'Nội quy nhà trọ', type: 'textarea', full: true }]}
      columns={[{ key: 'name', label: 'Cơ sở', render: row => <div><strong>{row.name}</strong><div className="muted">{row.address}</div></div> }, { key: 'contact', label: 'Liên hệ', render: row => <div>{row.contact || '—'}<div className="muted">{row.phone}</div></div> }, { key: 'rooms', label: 'Số phòng', render: row => data.rooms.filter(room => room.propertyId === row.id && room.status !== 'archived').length }, { key: 'archived', label: 'Trạng thái', render: row => <Badge value={row.archived ? 'archived' : 'active'} label={row.archived ? 'Đã lưu trữ' : 'Hoạt động'}/> }]}
      renderActions={row => <><button className="btn btn-sm" onClick={()=>setOverview(row)}>Xem cơ sở</button>{user.role === 'landlord' && <button className="btn btn-ghost btn-sm" onClick={() => setArchive(row)}>{row.archived ? 'Khôi phục' : 'Lưu trữ'}</button>}</>}/>
    {user.role === 'tenant' && data.properties.map(row => <section className="card" key={row.id}><div className="card-header"><h2>Nội quy · {row.name}</h2></div><div className="card-body"><p style={{ whiteSpace: 'pre-wrap' }}>{row.rules || 'Chủ trọ chưa cập nhật nội quy.'}</p></div></section>)}
    {overview&&<Modal title={overview.name} onClose={()=>setOverview(null)}><div className="stack"><p>{overview.address}</p>{overview.description&&<p>{overview.description}</p>}{overview.zones&&<p>Khu/dãy: {overview.zones.split('\n').join(', ')}</p>}{user.role==='landlord'&&Object.entries({vacant:'Phòng trống',occupied:'Đang thuê',handover:'Chờ bàn giao',maintenance:'Bảo trì',archived:'Ngừng sử dụng'}).map(([key,label])=>{const rooms=data.rooms.filter(r=>r.propertyId===overview.id&&r.status===key);return <p key={key}><b>{label} ({rooms.length})</b> {rooms.map(r=>[r.zone,r.code].filter(Boolean).join(' · ')).join(', ')}</p>;})}<h3>Nội quy hiện hành</h3><p style={{whiteSpace:'pre-wrap'}}>{overview.rules||'Chưa cập nhật.'}</p>{user.role==='landlord'&&overview.ruleVersions?.length>0&&<details><summary>Lịch sử nội quy</summary>{overview.ruleVersions.map((v:RecordData)=><p key={v.version}>Phiên bản {v.version} · {date(v.at)}<br/>{v.content}</p>)}</details>}</div></Modal>}
    {archive && <ConfirmDialog title={archive.archived ? 'Khôi phục cơ sở' : 'Lưu trữ cơ sở'} actionLabel={archive.archived ? 'Khôi phục' : 'Lưu trữ'} onClose={() => setArchive(null)} onConfirm={async () => { await mutate('properties', { archived: !archive.archived }, archive.id); notify(archive.archived ? 'Đã khôi phục cơ sở.' : 'Đã lưu trữ cơ sở.'); }}><p>{archive.archived ? 'Cơ sở sẽ hiển thị lại trong danh sách hoạt động.' : 'Chỉ lưu trữ khi các hợp đồng đang hoạt động đã được kết thúc. Dữ liệu và lịch sử vẫn được giữ lại.'}</p><strong>{archive.name}</strong></ConfirmDialog>}
  </div>;
}

type EditableMember={key:string;id?:string;name:string;phone?:string;birthDate?:string;email?:string;identityNumber?:string};
function MemberEditor({initial}:{initial:RecordData|null}){
  const [members,setMembers]=useState<EditableMember[]>(()=>(initial?.memberProfiles||[]).map((m:EditableMember)=>({...m,key:m.id})));
  const change=(key:string,field:string,value:string)=>setMembers(list=>list.map(m=>m.key===key?{...m,[field]:value}:m));
  return <fieldset className="stack"><legend>Thành viên cùng phòng</legend><input type="hidden" name="memberProfiles" value={JSON.stringify(members.map(({key,...profile})=>profile))}/>
    {members.map((m,index)=><fieldset key={m.key} className="form-grid"><legend>Thành viên {index+1}</legend>
      {([['name','Họ và tên','text'],['birthDate','Ngày sinh','date'],['phone','Số điện thoại','tel'],['email','Email','email'],['identityNumber','Số CCCD nhập tay','text']] as const).map(([field,label,type])=><label className="field" key={field}>{label}<input type={type} value={m[field]||''} required={field==='name'} onChange={event=>change(m.key,field,event.target.value)}/></label>)}
      <button type="button" className="btn" onClick={()=>setMembers(list=>list.filter(v=>v.key!==m.key))}>Bỏ thành viên {index+1}</button></fieldset>)}
    <button type="button" className="btn" onClick={()=>setMembers(list=>[...list,{key:crypto.randomUUID(),name:''}])}>Thêm thành viên</button></fieldset>;
}
export function Tenants() {
  const ctx = useLookups();
  const rows = useRecords('tenants');
  const ownProfile = ctx.data.tenants.find(row => row.id===ctx.user.tenantId);
  const [invitation, setInvitation] = useState<{ name: string; inviteCode: string } | null>(null);
  const [occupancy,setOccupancy]=useState<RecordData|null>(null);
  const [selectedDetails, setDetails] = useState<RecordData | null>(null);
  useEffect(()=>{
    if(ctx.isLandlord&&ctx.recordId&&rows.some(r=>r.id===ctx.recordId))
      void api('/tenants/'+encodeURIComponent(ctx.recordId)).then(setDetails).catch(e=>ctx.notify(e.message,'error'));
  },[ctx.recordId]);
  const details = ctx.isLandlord ? selectedDetails : selectedDetails?.id===ownProfile?.id ? ownProfile : null;
  const [request, setRequest] = useState<string|null>(null);
  const [linkRequests,setLinkRequests]=useState<TenantLinkRequest[]>([]);
  const [linkReview,setLinkReview]=useState<{row:RecordData;request:TenantLinkRequest}|null>(null);
  const [linkBusy,setLinkBusy]=useState(false);
  const [linkError,setLinkError]=useState('');
  const [linkLoadError,setLinkLoadError]=useState('');
  useEffect(()=>{
    if(!ctx.isLandlord||linkReview)return;
    return pollWhileVisible(async signal=>{
      try{
        const {requests}=await api<{requests:TenantLinkRequest[]}>(linkRequestsPath,{signal});
        if(!signal.aborted){setLinkRequests(requests);setLinkLoadError('');}
      }catch(failure){if(!signal.aborted)setLinkLoadError((failure as Error).message);}
    },5000);
  },[ctx.isLandlord,ctx.user.id,ctx.data.tenants,linkReview]);
  const pendingLink=(row:RecordData)=>linkRequests.find(entry=>entry.tenantId===row.id);
  async function reviewLink(decision:'approve'|'reject'){
    if(!linkReview)return;
    setLinkBusy(true);
    setLinkError('');
    try{
      await api(linkRequestsPath,{method:'POST',body:JSON.stringify({id:linkReview.request.id,decision})});
      setLinkRequests(current=>current.filter(entry=>entry.id!==linkReview.request.id));
      setLinkReview(null);
      ctx.notify(decision==='approve'?'Đã liên kết tài khoản và cập nhật email hồ sơ.':'Đã từ chối và hủy mã cũ. Bạn có thể cấp mã mời mới.');
      await ctx.refresh();
    }catch(failure){setLinkError((failure as Error).message);}
    finally{setLinkBusy(false);}
  }
  async function invite(row: RecordData) {
    try { const result = await ctx.action('invite-tenant', { id: row.id }); setInvitation({ name: row.name, inviteCode: result.inviteCode || result.code }); }
    catch (failure) { ctx.notify(failure instanceof Error ? failure.message : 'Không thể tạo lời mời.', 'error'); }
  }
  return <div className="page-stack">
    {linkLoadError&&<p className="form-error" role="alert">Chưa tải được yêu cầu liên kết. {linkLoadError}</p>}
    {ctx.isLandlord ? <>
    <div className="stats-grid"><Metric label="Người thuê đang ở" value={rows.filter(row => row.status === 'active').length} icon={<Users size={18}/>}/><Metric label="Đã liên kết tài khoản" value={rows.filter(row => row.userId).length} icon={<ShieldCheck size={18}/>}/><Metric label="Chờ liên kết" value={rows.filter(row => row.status === 'active' && !row.userId).length} icon={<Send size={18}/>}/><Metric label="Đã chuyển đi" value={rows.filter(row => row.status === 'left').length} icon={<ArrowUpRight size={18}/>}/></div>
    <EntityPage collection="tenants" title={ctx.isLandlord ? 'Người thuê' : 'Hồ sơ lưu trú'} description="Hồ sơ đại diện, thành viên cùng phòng và lịch sử lưu trú." canCreate={ctx.isLandlord} canEdit={ctx.isLandlord} canDelete={false}
      defaults={{ propertyId: ctx.defaultProperty }}
      fields={[propertyField(ctx.propertyOptions), roomField(ctx.roomOptions), {name:'paperContract',label:'Hợp đồng giấy',renderInput:row=><PaperContractInput collection="tenants" id={row?.id}/>},textField('name', 'Họ tên người đại diện', true),{name:'birthDate',label:'Ngày sinh',type:'date'}, { name: 'email', label: 'Email', type: 'email' }, { name: 'phone', label: 'Số điện thoại', type: 'tel' }, textField('identityNumber', 'Số CCCD nhập tay'),{name:'memberProfiles',label:'Thành viên',renderInput:row=><MemberEditor initial={row}/>},{name:'confirmSeparate',label:'Trùng số điện thoại',type:'checkbox',renderInput:(_row,error)=>error.includes('hai người khác nhau')&&<label><input type="checkbox" name="confirmSeparate"/> Tôi đã đối chiếu và xác nhận đây là những người khác nhau</label>}]}
      onSubmit={async (values, id) => ctx.mutate('tenants', { ...values, memberProfiles:JSON.parse(values.memberProfiles||'[]'),propertyId: ctx.room(values.roomId)?.propertyId || values.propertyId }, id)}
      columns={[{ key: 'name', label: 'Người thuê', render: row => <div><strong>{row.name}</strong><div className="muted">{row.email || 'Chưa có email'}</div></div> }, { key: 'roomId', label: 'Phòng', render: row => ctx.room(row.roomId)?.code || 'Chưa bố trí' }, { key: 'phone', label: 'Điện thoại' }, { key: 'moveInDate', label: 'Chuyển vào', render: row => date(row.moveInDate) }, { key: 'status', label: 'Trạng thái', render: row => <Badge value={row.status} label={row.status === 'left' ? 'Đã chuyển đi' : row.status==='pending'?'Chưa chuyển vào':'Đang ở'}/> }, { key: 'userId', label: 'Tài khoản', render: row => <Badge value={row.userId ? 'active' : pendingLink(row) ? 'pending' : 'draft'} label={row.userId ? 'Đã liên kết' : pendingLink(row) ? 'Chờ duyệt liên kết' : row.status==='left'&&row.accountReleasedAt ? 'Đã tách tài khoản' : 'Chưa liên kết'}/> }]}
      renderActions={row => <><button className="btn btn-sm btn-info" onClick={async()=>{try{setDetails(await api('/tenants/'+encodeURIComponent(row.id)));}catch(e){ctx.notify((e as Error).message,'error');}}}>Chi tiết</button>{ctx.isLandlord&&row.status==='active'&&<button className="btn btn-sm" onClick={()=>setOccupancy(row)}>Lưu trú / chuyển phòng</button>}{ctx.isLandlord && pendingLink(row) && !row.userId && <button className="btn btn-sm btn-warning" onClick={()=>{const request=pendingLink(row);if(request){setLinkError('');setLinkReview({row,request});}}}>Duyệt liên kết</button>}{ctx.isLandlord && !row.userId && row.status !== 'left' && !pendingLink(row) && <button className="btn btn-sm btn-primary" onClick={() => invite(row)}><Send size={14}/>Mời liên kết</button>}</>}/>
    </> : ownProfile ? <section className="card">
      <div className="card-header"><h2>Hồ sơ thuê của tôi</h2><Badge value="active" label="Đã liên kết"/></div>
      <div className="card-body">
        <h3>{ownProfile.name}</h3>
        <Details values={[
          ['Cơ sở', ownProfile.residencePropertyName || ctx.property(ownProfile.propertyId)?.name],
          ['Phòng', ownProfile.residenceRoomCode || ctx.room(ownProfile.roomId)?.code],
          ['Tình trạng lưu trú', ownProfile.status==='left'?'Đã chuyển đi':ownProfile.status==='pending'?'Chưa chuyển vào':'Đang ở'],
          ['Ngày chuyển vào', date(ownProfile.moveInDate)], ['Điện thoại', ownProfile.phone], ['Email hồ sơ', ownProfile.email],
          ['Ngày sinh', date(ownProfile.birthDate)], ['CCCD', ownProfile.identityNumber ? '•••• '+String(ownProfile.identityNumber).slice(-4) : undefined],
        ]}/>
        <button className="btn" onClick={()=>setDetails(ownProfile)}>Xem chi tiết lưu trú</button>
      </div>
    </section> : <section className="card"><div className="card-body">Chưa tải được hồ sơ thuê đã liên kết.</div></section>}
    {occupancy&&<OccupancyDialog tenant={occupancy} onClose={()=>setOccupancy(null)}/>}
    {linkReview&&<Modal title="Duyệt yêu cầu liên kết" onClose={()=>{if(!linkBusy)setLinkReview(null);}}>
      <div className="stack">
        <Details values={[
          ['Người thuê',linkReview.row.name],
          ['Phòng',ctx.room(linkReview.row.roomId)?.code],
          ['Email đang ghi trên hồ sơ',linkReview.request.profileEmail],
          ['Email tài khoản đã xác minh',linkReview.request.requestedEmail],
        ]}/>
        <p>Khi duyệt, tài khoản sẽ được liên kết và email đã xác minh sẽ thay email trên hồ sơ thuê. Nếu từ chối, Trozy sẽ hủy mã mời hiện tại.</p>
        {linkError&&<p className="form-error" role="alert">{linkError}</p>}
        <div className="inline">
          <button className="btn btn-success" disabled={linkBusy} onClick={()=>reviewLink('approve')}>Duyệt và cập nhật email</button>
          <button className="btn btn-danger" disabled={linkBusy} onClick={()=>reviewLink('reject')}>Từ chối và hủy mã</button>
        </div>
      </div>
    </Modal>}
    {!ctx.isLandlord && ownProfile?.status==='active' && <button className="btn btn-warning" onClick={() => setRequest(crypto.randomUUID())}>Đề nghị cập nhật hồ sơ</button>}
    {invitation && <Modal title="Lời mời liên kết tài khoản" onClose={() => setInvitation(null)}><div className="stack"><p>Gửi mã này cho <strong>{invitation.name}</strong>. Người thuê có thể nhập mã khi đăng ký hoặc trong mục Tài khoản sau khi đăng nhập.</p><div className="callout"><strong style={{ fontSize: 24, letterSpacing: 3, overflowWrap: 'anywhere' }}>{invitation.inviteCode}</strong></div><button className="btn btn-primary" onClick={async () => { try { await navigator.clipboard.writeText(invitation.inviteCode); ctx.notify('Đã sao chép mã lời mời.'); } catch { ctx.notify('Bạn có thể chọn và sao chép mã bên trên.', 'error'); } }}><Copy size={16}/>Sao chép mã</button></div></Modal>}
    {details && <Modal title={details.name} onClose={() => setDetails(null)}><div className="stack"><Details values={[[ 'Phòng', details.residenceRoomCode || ctx.room(details.roomId)?.code ], [ 'Email', details.email ], [ 'Điện thoại', details.phone ], [ 'Giấy tờ', details.identityNumber ? `•••• ${String(details.identityNumber).slice(-4)}` : 'Chưa cập nhật' ], [ 'Ngày chuyển vào', date(details.moveInDate) ], [ 'Ngày chuyển ra', date(details.moveOutDate) ], [ 'Tài khoản', details.userId ? 'Đã liên kết' : details.status==='left'&&details.accountReleasedAt ? 'Đã tách ngày '+date(details.accountReleasedAt) : 'Chưa liên kết' ]]}/><div><h3>Thành viên cùng phòng</h3>{details.memberProfiles?.length?<ul>{details.memberProfiles.map((m:RecordData)=><li key={m.id}><b>{m.name}</b>{ctx.isLandlord&&[m.birthDate,m.phone,m.email,m.identityNumber].filter(Boolean).map((v:string)=><span key={v}> · {v}</span>)}</li>)}</ul>:<p>Chưa có thông tin thành viên.</p>}</div>{details.occupancyHistory?.length>0&&<section><h3>Lịch sử lưu trú</h3>{details.occupancyHistory.map((h:RecordData)=><p key={h.id}>{date(h.effectiveDate)} · {h.direction?(h.direction==='in'?'Chuyển vào':'Chuyển ra')+' · '+h.personName:'Chuyển phòng '+(ctx.room(h.fromRoomId)?.code||h.fromRoomId)+' → '+(ctx.room(h.toRoomId)?.code||h.toRoomId)}</p>)}</section>}<h3>Lịch sử hợp đồng</h3>{ctx.data.contracts.filter(contract => contract.tenantId === details.id).map(contract => <div className="inline" key={contract.id}><span>Phòng {ctx.room(contract.roomId)?.code} · {date(contract.startDate)} – {date(contract.endDate)}</span><Badge value={contract.status}/></div>)}</div></Modal>}
    {request && <FormDialog title="Đề nghị cập nhật hồ sơ" fields={[{ name: 'body', label: 'Thông tin cần điều chỉnh', type: 'textarea', required: true, full: true }]} onClose={() => setRequest(null)} submitLabel="Gửi đề nghị" onSubmit={async values => { if (!ctx.myTenant) throw new Error('Tài khoản chưa liên kết hồ sơ người thuê.'); await ctx.mutate('tickets', { submissionId:request, propertyId: ctx.myTenant.propertyId, roomId: ctx.myTenant.roomId, tenantId: ctx.myTenant.id, title: 'Đề nghị cập nhật hồ sơ', category: 'profile', body: values.body, status: 'open' }); ctx.notify('Đã gửi đề nghị cho chủ trọ.'); }}/>}
  </div>;
}

function ContractConfirmation({contract, landlord}: {contract: RecordData; landlord: boolean}) {
  const [observedAt, setObservedAt] = useState<string | null>(null);
  const acceptedAt = contract.acceptedAt || observedAt;
  const version = contract.version || 1;
  useEffect(() => {
    if (!landlord || contract.status !== 'active' || acceptedAt) return;
    return pollWhileVisible(async signal => {
      const next = await api<{version: number; acceptedAt: string | null}>(
        '/contracts/' + encodeURIComponent(contract.id) + '/confirmation', {signal, cache: 'no-store'}
      );
      if (!signal.aborted && next.version === version && next.acceptedAt) setObservedAt(next.acceptedAt);
    }, 3000, 8000);
  }, [landlord, contract.id, contract.status, version, acceptedAt]);
  return <>{acceptedAt ? date(acceptedAt) : 'Chưa xác nhận'}</>;
}

function Contracts() {
  const ctx = useLookups();
  const rows = useRecords('contracts');
  const [openedDetail, setDetail] = useState<RecordData | null>(null);
  useEffect(()=>{
    const row=rows.find(r=>r.id===ctx.recordId);
    if(row)void api('/contracts/'+encodeURIComponent(row.id)).then(detail=>setDetail({...row,...detail})).catch(e=>ctx.notify(e.message,'error'));
  },[ctx.recordId]);
  const liveRow = openedDetail && rows.find(row => row.id === openedDetail.id);
  // The audited detail read can be newer than the last workspace refresh.
  const detail = liveRow && openedDetail && ((openedDetail.updatedAt ?? '') > (liveRow.updatedAt ?? '') ? openedDetail : liveRow);
  const [pending, setPending] = useState<{ row: RecordData; name: string } | null>(null);
  const [renew, setRenew] = useState<RecordData | null>(null);
  const requestOf=(row:RecordData)=>ctx.data.tickets.find(t=>t.tenantId===row.tenantId&&t.roomId===row.roomId&&(!t.contractId||t.contractId===row.id)&&['renew','move_out'].includes(t.category)&&['open','progress'].includes(t.status));
  const requestNote=(ticket:RecordData)=>String(ticket.body||'').replace(/^Ngày dự kiến:[^\n]*\n/,'').trim();
  const pendingRequest=detail&&requestOf(detail);
  const renewRequest=[renew].flatMap(row=>row?requestOf(row)??[]:[]).find(t=>t.category==='renew');
  const endRequest=[pending].flatMap(item=>item?.name==='contract-end'?requestOf(item.row)??[]:[]).find(t=>t.category==='move_out');
  const requested=ctx.isLandlord?rows.filter(row=>row.status==='active').flatMap(row=>{const ticket=requestOf(row);return ticket?[{row,ticket}]:[];}):[];
  const [request, setRequest] = useState<{ submissionId:string; row: RecordData; type: 'renew' | 'move_out' } | null>(null);
  const expiring=rows.filter(row=>{
    const threshold=ctx.data.settings.find(setting=>setting.propertyId===row.propertyId)?.notificationDays??3;
    return row.status==='active'&&row.endDate>=today()&&(Date.parse(row.endDate)-Date.parse(today()))/86400000<=threshold;
  }).sort((a,b)=>a.endDate.localeCompare(b.endDate));
  const balance = (contract: RecordData) => ctx.data.deposits.filter(row => row.contractId === contract.id).reduce((sum, row) => sum + (row.type === 'receipt' ? Number(row.amount) : -Number(row.amount)), 0);
  const endDate = new Date(); endDate.setFullYear(endDate.getFullYear() + 1);
  const fields: FieldDefinition[] = [propertyField(ctx.propertyOptions), roomField(ctx.roomOptions), {name:'paperContract',label:'Hợp đồng giấy',renderInput:row=><PaperContractInput collection="contracts" id={row?.id}/>},tenantField([...ctx.tenantOptions,...ctx.data.tenants.flatMap(t=>(t.memberProfiles||[]).filter((m:RecordData)=>m.status!=='left').map((m:RecordData)=>({value:m.id,label:m.name+' · Thành viên phòng '+(ctx.room(t.roomId)?.code||'')})))]), { name: 'startDate', label: 'Ngày bắt đầu', type: 'date', required: true }, { name: 'endDate', label: 'Ngày kết thúc', type: 'date', required: true }, moneyField('rent', 'Tiền thuê / tháng (đ)'), moneyField('deposit', 'Tiền cọc thoả thuận (đ)'), { name: 'terms', label: 'Điều khoản hợp đồng', type: 'textarea', full: true, required: true }];
  function contractUrl(row:RecordData,version=row.version||1){return '/api/contracts/'+encodeURIComponent(row.id)+'/pdf?version='+version;}
  return <div className="page-stack">
    <div className="stats-grid"><Metric label="Hợp đồng đang thuê" value={rows.filter(row => row.status === 'active').length} icon={<FileText size={18}/>}/><Metric label="Sắp hết hạn theo cấu hình" value={expiring.length} icon={<CalendarDays size={18}/>}/><Metric label="Hợp đồng nháp" value={rows.filter(row => row.status === 'draft').length} icon={<ReceiptText size={18}/>}/><Metric label="Tiền thuê theo hợp đồng" value={money(rows.filter(row => row.status === 'active').reduce((sum, row) => sum + Number(row.currentRent??row.rent), 0))} icon={<Wallet size={18}/>}/></div>
    {ctx.isLandlord&&expiring.length>0&&<section className="card"><div className="card-header"><h2>Hợp đồng sắp hết hạn</h2></div><div className="card-body stack">{expiring.map(row=><button key={row.id} className="btn" onClick={()=>setDetail(row)}>Phòng {ctx.room(row.roomId)?.code} · {date(row.endDate)}</button>)}</div></section>}
    {requested.length>0&&<section className="card"><div className="card-header"><h2>Đề nghị của người thuê</h2></div><div className="card-body stack">{requested.map(({row,ticket})=><button key={ticket.id} className="btn" onClick={()=>setDetail(row)}>Phòng {ctx.room(row.roomId)?.code} · {ticket.category==='renew'?'Gia hạn đến':'Trả phòng ngày'} {date(ticket.requestedDate)}</button>)}</div></section>}
    <EntityPage collection="contracts" title="Hợp đồng thuê" description="Theo dõi thời hạn, điều khoản, gia hạn và xác nhận của hai bên." fields={fields} canCreate={ctx.isLandlord} canEdit={false} canDelete={false}
      defaults={{ propertyId: ctx.defaultProperty, startDate: today(), endDate: endDate.toISOString().slice(0, 10), rent: 3000000, deposit: 3000000, status: 'draft', version: 1, terms: ctx.data.settings.find(s=>s.propertyId===ctx.defaultProperty)?.contractTerms || 'Tiền thuê được thanh toán hàng tháng theo kỳ đã thoả thuận. Người thuê thực hiện nội quy, bảo quản tài sản và thông báo trước khi trả phòng. Điện, nước và dịch vụ tính theo chỉ số, đơn giá được công khai.' }}
      onSubmit={async values => { const room = ctx.room(values.roomId); await ctx.mutate('contracts', { ...values, propertyId: room?.propertyId || values.propertyId, status: 'draft' }); ctx.notify('Đã tạo hợp đồng nháp. Kiểm tra điều khoản trước khi kích hoạt.'); }}
      columns={[{ key: 'roomId', label: 'Phòng / người thuê', render: row => <div><strong>Phòng {ctx.room(row.roomId)?.code || '—'}</strong><div className="muted">{ctx.tenant(row.tenantId)?.name}</div></div> }, { key: 'startDate', label: 'Thời hạn', render: row => <div>{date(row.startDate)}<div className="muted">đến {date(row.endDate)}</div></div> }, { key: 'rent', label: 'Tiền thuê / tháng', render: row => money(row.currentRent??row.rent) }, { key: 'deposit', label: 'Cọc thoả thuận', render: row => money(row.deposit) }, { key: 'status', label: 'Trạng thái', render: row => <Badge value={row.status}/> }, { key: 'version', label: 'Phiên bản', render: row => `v${row.version || 1}` }]}
      renderActions={row => <><button className="btn btn-sm btn-info" onClick={async()=>{try{setDetail({...row,...await api('/contracts/'+encodeURIComponent(row.id))});}catch(e){ctx.notify((e as Error).message,'error');}}}>Chi tiết</button>{ctx.isLandlord && row.status === 'draft' && <button className="btn btn-success btn-sm" onClick={() => setPending({ row, name: 'contract-activate' })}>Kích hoạt</button>}{ctx.isLandlord && row.status === 'active' && <button className="btn btn-warning btn-sm" onClick={() => setRenew(row)}>Gia hạn / lập phụ lục</button>}{!ctx.isLandlord && row.status === 'active' && !row.acceptedAt && <button className="btn btn-success btn-sm" onClick={() => setPending({ row, name: 'contract-accept' })}>Đã đọc / đồng ý</button>}</>}/>
    {detail && <Modal title={`Hợp đồng · Phòng ${ctx.room(detail.roomId)?.code || ''}`} onClose={() => setDetail(null)} wide><div className="stack">{ctx.isLandlord&&pendingRequest&&<div className="callout stack"><strong>{pendingRequest.category==='renew'?'Người thuê đề nghị gia hạn':'Người thuê đề nghị trả phòng'}{pendingRequest.requestedDate?(pendingRequest.category==='renew'?' đến ngày ':' vào ngày ')+date(pendingRequest.requestedDate):''}</strong><span style={{whiteSpace:'pre-wrap'}}>{requestNote(pendingRequest)}</span><div className="row-actions">{detail.status==='active'&&<button className="btn btn-sm btn-success" onClick={()=>{if(pendingRequest.category==='renew')setRenew(detail);else setPending({row:detail,name:'contract-end'});setDetail(null);}}>{pendingRequest.category==='renew'?'Gia hạn theo đề nghị':'Duyệt trả phòng'}</button>}<button className="btn btn-sm" onClick={()=>ctx.navigate('tickets',pendingRequest.id)}>Trao đổi hoặc từ chối</button></div></div>}<Details values={[[ 'Người thuê', ctx.tenant(detail.tenantId)?.name ], [ 'Cơ sở', ctx.property(detail.propertyId)?.name ], [ 'Thời hạn', `${date(detail.startDate)} – ${date(detail.endDate)}` ], [ 'Tiền thuê hiện hành', money(detail.currentRent??detail.rent) ], [ 'Cọc thoả thuận', money(detail.deposit) ], [ 'Cọc thực đang giữ', money(balance(detail)) ], [ 'Trạng thái', <Badge value={detail.status}/> ], [ 'Người thuê xác nhận', <ContractConfirmation key={JSON.stringify([ctx.user.id, detail.id, detail.version || 1])} contract={detail} landlord={ctx.isLandlord}/> ], ...(detail.status==='cancelled'?[['Lý do hủy',detail.cancelReason],['Tiền cọc khi hủy',`Hoàn ${money(detail.cancelRefund||0)} · Giữ lại ${money(detail.cancelKept||0)}`]] as [string,ReactNode][]:[])]}/><div className="card"><div className="card-body"><h3>Điều khoản</h3><p style={{ whiteSpace: 'pre-wrap' }}>{detail.currentTerms ?? (detail.terms || 'Chưa có điều khoản.')}</p></div></div>{detail.addenda?.map((a:RecordData)=><p key={a.version}>Phụ lục v{a.version} · Từ {date(a.effectiveDate)} · {money(a.rent)}/tháng · {a.terms}</p>)}<p className="muted">Việc xác nhận đã đọc/đồng ý trên web không thay thế chữ ký điện tử hợp lệ.</p><div className="toolbar"><BusinessPdfLink className="btn btn-success" href={contractUrl(detail)}><Download size={16}/>Tải hợp đồng PDF</BusinessPdfLink>{detail.versions?.map((v:RecordData)=><BusinessPdfLink key={v.version} className="btn" href={contractUrl(detail,v.version)}>Tải phiên bản {v.version}</BusinessPdfLink>)}{ctx.isLandlord && detail.status === 'draft' && <button className="btn btn-warning" onClick={() => { setPending({ row: detail, name: 'edit-contract' }); setDetail(null); }}>Sửa bản nháp</button>}{ctx.isLandlord&&detail.status==='terminating'&&ctx.data.depositSettlements.some(r=>r.contractId===detail.id&&r.status==='refunded')&&<button className="btn btn-primary" onClick={()=>{setPending({row:detail,name:'tenancy-close'});setDetail(null);}}>Đóng lượt thuê</button>}{ctx.isLandlord&&expiring.some(c=>c.id===detail.id)&&<button className="btn btn-primary" onClick={()=>{setPending({row:detail,name:'contract-reminder'});setDetail(null);}}>Nhắc người thuê</button>}{ctx.isLandlord && detail.status === 'scheduled' && <button className="btn btn-danger" onClick={() => { setPending({ row: detail, name: 'contract-cancel' }); setDetail(null); }}>Hủy hợp đồng</button>}{ctx.isLandlord && detail.status === 'active' && <button className="btn btn-danger" onClick={() => { setPending({ row: detail, name: 'contract-end' }); setDetail(null); }}>Kết thúc hợp đồng</button>}{!ctx.isLandlord && detail.status === 'active' && (pendingRequest ? <span>Đề nghị đang chờ xử lý · {pendingRequest.title} {pendingRequest.status==='open'&&<button className="btn btn-sm" onClick={async()=>{try{await ctx.action('contract-request-cancel',{id:pendingRequest.id});ctx.notify('Đã rút đề nghị.');}catch(e){ctx.notify((e as Error).message,'error');}}}>Rút đề nghị</button>}</span> : <><button className="btn btn-warning" onClick={() => { setRequest({ submissionId:crypto.randomUUID(),row: detail, type: 'renew' }); setDetail(null); }}>Đề nghị gia hạn</button><button className="btn btn-warning" onClick={() => { setRequest({ submissionId:crypto.randomUUID(),row: detail, type: 'move_out' }); setDetail(null); }}>Đề nghị trả phòng</button></>)}</div></div></Modal>}
    {pending?.name==='contract-reminder'&&<ConfirmDialog title="Nhắc người thuê về hạn hợp đồng" actionLabel="Gửi nhắc hạn" onClose={()=>setPending(null)} onConfirm={async()=>{
      const c=pending.row;
      await ctx.action('notification-send',{propertyId:c.propertyId,tenantId:c.tenantId,scope:'tenant',kind:'contract',title:'Hợp đồng sắp hết hạn',body:'Hợp đồng phòng '+(ctx.room(c.roomId)?.code||c.roomId)+' sẽ hết hạn ngày '+date(c.endDate)+'. Vui lòng liên hệ chủ trọ để trao đổi.'});
      ctx.notify('Đã gửi nhắc hạn hợp đồng.');
    }}><p>Gửi thông báo cho người thuê phòng {ctx.room(pending.row.roomId)?.code} về ngày hết hạn {date(pending.row.endDate)}.</p></ConfirmDialog>}
    {pending?.name === 'edit-contract' && <FormDialog title="Sửa hợp đồng nháp" fields={fields} initial={pending.row} onClose={() => setPending(null)} onSubmit={values => ctx.mutate('contracts', { ...values, propertyId: ctx.room(values.roomId)?.propertyId || values.propertyId }, pending.row.id)}/>}
    {pending?.name==='contract-end'&&<FormDialog title="Duyệt chấm dứt hợp đồng" fields={[{name:'endDate',type:'date',label:'Ngày trả phòng đã thỏa thuận',required:true},{name:'reason',type:'textarea',label:'Lý do chấm dứt',required:true}]} initial={{endDate:endRequest?.requestedDate||today(),reason:endRequest?requestNote(endRequest):''}} description={endRequest?'Đã điền ngày và nội dung người thuê đề nghị. Kiểm tra lại trước khi duyệt.':undefined} submitLabel="Duyệt và mở biên bản trả phòng" onClose={()=>setPending(null)} onSubmit={async values=>{await ctx.action('contract-end',{id:pending.row.id,...values});ctx.notify('Đã chuyển phòng sang chờ bàn giao.');}}/>}
    {pending?.name==='contract-cancel'&&<FormDialog title={`Hủy hợp đồng · Phòng ${ctx.room(pending.row.roomId)?.code||''}`} submitLabel="Xác nhận hủy hợp đồng" onClose={()=>setPending(null)}
      fields={[{name:'reason',type:'textarea',label:'Lý do hủy',required:true,full:true},...(balance(pending.row)>0?[moneyField('refundAmount','Số tiền hoàn cho người thuê (đ)'),moneyField('keptAmount','Số tiền giữ lại (đ)')]:[])]}
      description={<>Hợp đồng dự kiến bắt đầu ngày {date(pending.row.startDate)}. Sau khi hủy, phòng nhận được lịch thuê khác và người thuê nhận thông báo kèm lý do. Hợp đồng đã hủy không mở lại được, nếu nhập sai thông tin hãy hủy rồi lập hợp đồng mới.{balance(pending.row)>0&&<><br/>Đang giữ {money(balance(pending.row))} tiền cọc. Nhập số hoàn và số giữ lại theo thỏa thuận, tổng phải bằng số này.</>}</>}
      onSubmit={async values=>{await ctx.action('contract-cancel',{id:pending.row.id,...values});ctx.notify('Đã hủy hợp đồng. Phòng có thể nhận lịch thuê khác.');}}/>}
    {pending?.name==='tenancy-close'&&<ConfirmDialog title="Đóng lượt thuê sau quyết toán" actionLabel="Đóng lượt thuê" onClose={()=>setPending(null)} onConfirm={async()=>{await ctx.action('tenancy-close',{id:pending.row.id});ctx.notify('Đã đóng lượt thuê.');}}><p>Phòng {ctx.room(pending.row.roomId)?.code} sẽ chuyển sang trạng thái trống.</p>{ctx.tenant(pending.row.tenantId)?.userId&&<p>Tài khoản người thuê sẽ được tách khỏi hồ sơ này khi không còn khoản cần xử lý. Hợp đồng, hóa đơn và biên nhận vẫn được giữ trong Trozy của bạn.</p>}</ConfirmDialog>}
    {pending && ['contract-activate','contract-accept'].includes(pending.name) &&
      <ConfirmDialog title={pending.name === 'contract-activate' ? 'Kích hoạt hợp đồng' : 'Xác nhận đã đọc hợp đồng'}
        actionLabel={pending.name === 'contract-activate' ? 'Kích hoạt' : 'Đã đọc và đồng ý'}
        onClose={() => setPending(null)}
        onConfirm={async () => {
          await ctx.action(pending.name, { id: pending.row.id, version:pending.row.version||1 });
          ctx.notify('Đã cập nhật hợp đồng.');
        }}>
        <p>Phòng <strong>{ctx.room(pending.row.roomId)?.code}</strong> · {ctx.tenant(pending.row.tenantId)?.name}</p>
        {pending.name === 'contract-activate' ? <p><BusinessPdfLink href={contractUrl(pending.row)+"&preview=1"} target="_blank" rel="noreferrer">Xem trước PDF</BusinessPdfLink> · Phòng chuyển sang Đang thuê từ ngày {date(pending.row.startDate)} sau khi hệ thống kiểm tra lịch thuê và tình trạng phòng.</p> : <p>Tôi đã đọc các điều khoản được cung cấp. Xác nhận này ghi nhận sự đồng ý trên hệ thống, không thay thế chữ ký số.</p>}
      </ConfirmDialog>}
    {renew && <FormDialog title={`Gia hạn / phụ lục · Phòng ${ctx.room(renew.roomId)?.code}`} fields={[{ name: 'endDate', label: 'Ngày kết thúc mới', type: 'date', required: true }, moneyField('rent', 'Tiền thuê / tháng (đ)'),{name:'effectiveDate',label:'Ngày hiệu lực',type:'date',required:true},{name:'terms',label:'Điều khoản sau thay đổi',type:'textarea',full:true}]} initial={{ endDate: renewRequest?.requestedDate||renew.endDate, rent: renew.rent,effectiveDate:today(),terms:renew.terms }} onClose={() => setRenew(null)} description={<>{renewRequest&&<>Người thuê đề nghị gia hạn đến {date(renewRequest.requestedDate)}: {requestNote(renewRequest)}<br/></>}Nếu đổi giá giữa tháng, nhập tiền thuê kỳ lẻ hai bên đã thỏa thuận khi lập hóa đơn.</>} submitLabel="Xác nhận gia hạn" onSubmit={async values => { await ctx.action('contract-renew', { id: renew.id, ...values }); ctx.notify('Đã gia hạn hợp đồng.'); }}/>}
    {request && <FormDialog title={request.type === 'renew' ? 'Đề nghị gia hạn hợp đồng' : 'Đề nghị trả phòng'} fields={[{ name: 'date', label: request.type === 'renew' ? 'Ngày mong muốn gia hạn đến' : 'Ngày dự kiến trả phòng', type: 'date', required: true }, { name: 'body', label: 'Nội dung đề nghị', type: 'textarea', required: true, full: true }]} onClose={() => setRequest(null)} submitLabel="Gửi đề nghị" onSubmit={async values => { await ctx.mutate('tickets', { submissionId:request.submissionId,propertyId: request.row.propertyId, roomId: request.row.roomId, tenantId: request.row.tenantId, title: request.type === 'renew' ? 'Đề nghị gia hạn hợp đồng' : 'Đề nghị trả phòng', category: request.type, contractId:request.row.id,requestedDate:values.date,body: `Ngày dự kiến: ${date(values.date)}\n${values.body}`, status: 'open' }); ctx.notify('Đã gửi đề nghị cho chủ trọ.'); }}/>}
  </div>;
}

const serviceStart = (value?: string) => !value || value === '0001-01-01' ? 'Từ đầu' : date(value);

function Services() {
  const ctx = useLookups();
  const rows = useRecords('services');
  const charges = useRecords('charges');
  const [assign, setAssign] = useState<RecordData | null>(null);
  const [selectedRooms, setSelectedRooms] = useState<string[]>([]);
  const [selectedContracts, setSelectedContracts] = useState<string[]>([]);
  const chargeRequest=useRef('');
  const [extra, setExtra] = useState<RecordData | 'new' | null>(null);
  const editingCharge = extra && extra !== 'new' ? extra : null;
  const unitLabel: Record<string, string> = { room: 'Phòng / tháng', person: 'Người / tháng', month: 'Theo tháng', usage: 'Theo sử dụng', vehicle: 'Xe / tháng' };
  const period = today().slice(0,7);
  const profile = ctx.myTenant;
  const vehicles = ctx.data.vehicles.filter(v => v.tenantId === profile?.id && v.roomId === profile?.roomId && vehicleAppliesInPeriod(v,period));
  const contract = ctx.data.contracts.find(c => c.tenantId === profile?.id && c.roomId === profile?.roomId && ['active','terminating'].includes(c.status));
  const occupants = (profile && profile.occupantStatus !== 'left' ? 1 : 0) + (profile?.memberProfiles || []).filter((m: RecordData) => !['pending','left'].includes(m.status)).length;
  const tenantLines = defaultServiceItems(rows,{propertyId:profile?.propertyId,roomId:profile?.roomId,contractId:contract?.id,period,occupants,vehicleCount:vehicles.length});
  const quantities = new Map(tenantLines.map(item => [item.serviceId,item.quantity]));
  const inEffect = (row: RecordData) => row.active && (!row.discontinuedAt || row.discontinuedAt.slice(0,7) > period) && servicePriceForPeriod(row,period) !== null;
  const currentRows = rows.filter(row => inEffect(row) && (ctx.isLandlord || quantities.has(row.id)));
  const visibleCharges = charges.filter(row => (!ctx.propertyId || row.propertyId === ctx.propertyId) && (ctx.isLandlord || (row.period === period && row.roomId === profile?.roomId))).slice().sort((a,b)=>String(b.period).localeCompare(String(a.period)));
  const nextStart = nextBillingPeriod(today()) + '-01';
  const chargeRooms = ctx.roomOptions.filter(option => !ctx.propertyId || ctx.room(option.value)?.propertyId === ctx.propertyId);
  async function uploadProof(file?: File, scope?: Record<string, any>) {
    if (!file) return '';
    if (file.size > 5*1024*1024) throw new Error('Tệp không được vượt quá 5 MB.');
    const data = await new Promise<string>((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result).split(',')[1]);reader.onerror=()=>reject(new Error('Không đọc được tệp.'));reader.readAsDataURL(file);});
    const result=await api('/files',{method:'POST',body:JSON.stringify({...scope,name:file.name,type:file.type,data})}); return result.id||result.file?.id||'';
  }
  return <div className="page-stack"><div className="stats-grid"><Metric label="Dịch vụ đang áp dụng" value={currentRows.length} icon={<ReceiptText size={18}/>}/><Metric label="Phí cố định / phòng" value={money(currentRows.filter(row => row.unit === 'room').reduce((sum, row) => sum + (servicePriceForPeriod(row,period)?.rate ?? 0), 0))} icon={<Wallet size={18}/>} detail="Tổng các dịch vụ tính theo phòng"/><Metric label="Dịch vụ theo người" value={currentRows.filter(row => row.unit === 'person').length} icon={<Users size={18}/>}/><Metric label="Phụ phí / giảm trừ chưa lập hóa đơn" value={visibleCharges.filter(row=>!row.invoiceId).length} icon={<ReceiptText size={18}/>}/></div>
    <EntityPage collection="services" filter={row => ctx.isLandlord || quantities.has(row.id)} title="Dịch vụ & phụ phí" description="Đơn giá có ngày hiệu lực, phạm vi phòng/hợp đồng và lịch sử thay đổi." canCreate={ctx.isLandlord} canEdit={ctx.isLandlord} canDelete={ctx.isLandlord} defaults={{ propertyId: ctx.defaultProperty, unit: 'room', rate: 0, active: true, effectiveFrom: today() }}
      fields={[propertyField(ctx.propertyOptions), textField('name', 'Tên dịch vụ', true), moneyField('rate', 'Đơn giá (đ)'), { name: 'unit', label: 'Cách tính', type: 'select', required: true, options: [{ value: 'room', label: 'Theo phòng / tháng' }, { value: 'person', label: 'Theo người / tháng' }, { value: 'vehicle', label: 'Theo phương tiện / tháng' }, { value: 'month', label: 'Theo tháng' }, { value: 'usage', label: 'Theo mức sử dụng' }] }, { name: 'effectiveFrom', label: 'Áp dụng đơn giá từ ngày', type: 'date', required: true }, { name: 'active', label: 'Đang áp dụng', type: 'checkbox' }]}
      columns={[{ key: 'name', label: 'Dịch vụ', render: row => <strong>{row.name}</strong> }, { key: 'propertyId', label: 'Cơ sở', render: row => ctx.property(row.propertyId)?.name }, { key: 'rate', label: 'Đơn giá', render: row => money(servicePriceForPeriod(row,period)?.rate ?? row.rate) }, { key: 'unit', label: 'Đơn vị', render: row => unitLabel[row.unit] || row.unit }, ...(!ctx.isLandlord ? [{ key: 'quantity', label: 'Số lượng', render: (row: RecordData) => row.unit === 'usage' ? 'Theo sử dụng thực tế' : quantities.get(row.id) }] : []), { key: 'effectiveFrom', label: 'Hiệu lực từ', render: row => serviceStart(servicePriceForPeriod(row,period)?.effectiveFrom ?? row.effectiveFrom) }, { key: 'history', label: 'Lịch sử giá', render: row => <details><summary>{(row.rateHistory||[]).length+1} mốc giá</summary><div className="stack small">{[...(row.rateHistory||[]),{effectiveFrom:row.effectiveFrom||'0001-01-01',rate:row.rate}].sort((a,b)=>String(a.effectiveFrom).localeCompare(String(b.effectiveFrom))).map((item,index)=><div key={`${item.effectiveFrom}-${index}`}><b>{money(item.rate)}</b><small className="block muted">{item.effectiveFrom === '0001-01-01' ? 'Từ đầu' : 'Hiệu lực từ ' + serviceStart(item.effectiveFrom)}</small></div>)}</div></details> }, { key: 'active', label: 'Trạng thái', render: row => <><Badge value={inEffect(row) ? 'active' : 'inactive'} label={inEffect(row) ? 'Đang áp dụng' : row.active && !row.discontinuedAt && !servicePriceForPeriod(row,period) ? 'Chưa đến kỳ' : 'Tạm ngừng'}/>{row.discontinuedAt && <small className="block muted">Ngừng từ {date(row.discontinuedAt)}</small>}</> }]}
      renderActions={row => ctx.isLandlord && <div className="inline"><button className="btn btn-ghost btn-sm" onClick={() => { setAssign(row); setSelectedRooms(row.roomIds||[]); setSelectedContracts(row.contractIds||[]); }}>Phạm vi áp dụng</button><button className="btn btn-ghost btn-sm" disabled={!row.active || !!row.discontinuedAt} onClick={async()=>{try { await ctx.mutate('services',{discontinuedAt:nextStart},row.id);ctx.notify(`Dịch vụ sẽ ngừng áp dụng từ ${nextStart}.`); } catch (error) { ctx.notify((error as Error).message,'error'); }}}>Ngừng từ kỳ sau</button></div>}/>
    {assign && <Modal title={`Phạm vi dịch vụ · ${assign.name}`} onClose={()=>setAssign(null)} wide><div className="stack"><p className="muted">Để trống cả hai nhóm nghĩa là áp dụng cho tất cả phòng/hợp đồng thuộc cơ sở.</p><div><h3>Phòng được áp dụng</h3><div className="grid-2">{ctx.data.rooms.filter(r=>r.propertyId===assign.propertyId&&r.status!=='archived').map(room=><label className="inline" key={room.id}><input type="checkbox" checked={selectedRooms.includes(room.id)} onChange={e=>setSelectedRooms(old=>e.target.checked?[...old,room.id]:old.filter(id=>id!==room.id))}/>Phòng {room.code}</label>)}</div></div><div><h3>Hợp đồng được áp dụng</h3><div className="grid-2">{ctx.data.contracts.filter(c=>c.propertyId===assign.propertyId&&!['ended','cancelled'].includes(c.status)).map(contract=><label className="inline" key={contract.id}><input type="checkbox" checked={selectedContracts.includes(contract.id)} onChange={e=>setSelectedContracts(old=>e.target.checked?[...old,contract.id]:old.filter(id=>id!==contract.id))}/>Phòng {ctx.room(contract.roomId)?.code} · {ctx.tenant(contract.tenantId)?.name}</label>)}</div></div><div className="form-actions"><button className="btn btn-secondary" onClick={()=>setAssign(null)}>Đóng</button><button className="btn btn-success" onClick={async()=>{await ctx.mutate('services',{roomIds:selectedRooms,contractIds:selectedContracts},assign.id);ctx.notify('Đã cập nhật phạm vi áp dụng.');setAssign(null);}}>Lưu phạm vi</button></div></div></Modal>}
    {ctx.isLandlord ? <section className="card"><div className="card-header"><div><h2>Phụ phí & giảm trừ theo kỳ</h2><p className="muted">Khoản có lý do được đưa vào hóa đơn tương ứng khi tạo bản nháp.</p></div><button className="btn btn-primary" onClick={()=>{chargeRequest.current=crypto.randomUUID();setExtra('new');}}><Plus size={16}/>Thêm khoản</button></div><DataTable rows={visibleCharges} columns={[{key:'period',label:'Kỳ'},{key:'roomId',label:'Phòng',render:r=>ctx.room(r.roomId)?.code},{key:'type',label:'Loại',render:r=><Badge value={r.type} label={r.type==='deduction'?'Giảm trừ':'Phụ phí'}/>},{key:'reason',label:'Lý do',render:r=><>{r.reason}{r.notes && <small className="block muted">{r.notes}</small>}</>},{key:'amount',label:'Số tiền',render:r=><strong>{r.type==='deduction'?'−':''}{money(r.amount)}</strong>},{key:'invoiceId',label:'Hóa đơn',render:r=>r.invoiceId?'Đã phát hành':'Chưa phát hành'},{key:'actions',label:'Thao tác',render:r=>!r.invoiceId && !r.sourceId && <button className="btn btn-ghost btn-sm" onClick={()=>setExtra(r)}>Sửa khoản</button>}]}/></section> : <section className="card"><div className="card-header"><div><h2>Khoản phí áp dụng cho phòng</h2><p className="muted">Các khoản phụ phí và giảm trừ của kỳ {period}.</p></div></div><DataTable rows={visibleCharges} empty={<EmptyState title="Chưa có phụ phí hoặc giảm trừ" description="Khi có khoản phát sinh cho phòng, nội dung sẽ được hiển thị tại đây."/>} columns={[{key:'period',label:'Kỳ'},{key:'type',label:'Loại',render:r=><Badge value={r.type} label={r.type==='deduction'?'Giảm trừ':'Phụ phí'}/>},{key:'reason',label:'Lý do',render:r=><>{r.reason}{r.notes && <small className="block muted">{r.notes}</small>}</>},{key:'amount',label:'Số tiền',render:r=><strong>{r.type==='deduction'?'−':''}{money(r.amount)}</strong>},{key:'invoiceId',label:'Trạng thái',render:r=>r.invoiceId?'Đã đưa vào hóa đơn':'Chưa lập hóa đơn'}]}/></section>}
    {!ctx.isLandlord && vehicles.some(v => v.fee > 0) && <section className="card"><div className="card-header"><h2>Phí gửi xe kỳ {period}</h2></div><DataTable rows={vehicles.filter(v => v.fee > 0)} columns={[{key:'plate',label:'Biển số'}, {key:'fee',label:'Phí gửi xe',render:v=>money(v.fee)}]}/></section>}
    {extra && <FormDialog title={editingCharge ? 'Sửa phụ phí / giảm trừ' : 'Thêm phụ phí / giảm trừ'} fields={[...(editingCharge ? [] : [roomField(chargeRooms)]),{name:'period',label:'Kỳ hóa đơn',type:'month',required:true},{name:'type',label:'Loại khoản',type:'select',required:true,options:[{value:'charge',label:'Phụ phí'},{value:'deduction',label:'Giảm trừ'}]},moneyField('amount','Số tiền (đ)'),{name:'reason',label:'Lý do',type:'textarea',required:true,full:true},{name:'notes',label:'Ghi chú',type:'textarea',full:true}]} initial={editingCharge || {roomId:chargeRooms[0]?.value || '',period,type:'charge'}} onClose={()=>setExtra(null)} onSubmit={async values=>{if(editingCharge){ await ctx.mutate('charges',values,editingCharge.id);ctx.notify('Đã cập nhật khoản phí.');return; } const room=ctx.room(values.roomId);if(!room)throw new Error('Chọn phòng hợp lệ.');const tenant=ctx.data.tenants.find(t=>t.roomId===room.id&&t.status==='active');if(!tenant)throw new Error('Phòng chưa có người thuê đang hoạt động.');await ctx.mutate('charges',{...values,requestId:chargeRequest.current,propertyId:room.propertyId,tenantId:tenant.id,status:'pending'});ctx.notify('Đã lưu khoản phụ phí / giảm trừ.');}}/>}
  </div>;
}


async function uploadEvidence(file?: File, scope?: Record<string,any>) { if(!file)return ''; if(file.size>5*1024*1024)throw new Error('Tệp không được vượt quá 5 MB.'); const data=await new Promise<string>((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result).split(',')[1]);reader.onerror=()=>reject(new Error('Không đọc được tệp.'));reader.readAsDataURL(file);}); const result=await api('/files',{method:'POST',body:JSON.stringify({...scope,name:file.name,type:file.type,data})}); return result.id||result.file?.id||''; }

type DeductionDraft = { damageId?: string; waiverReason?: string; label: string; reason: string; amount: number | string; evidence?: File | null; evidenceFileId?: string };
function SettlementDeductionEditor({ title, initial = [], linked = [], description, submitLabel='Gửi đề nghị quyết toán',onClose, onSubmit }: { title: string;submitLabel?:string; initial?: DeductionDraft[]; linked?: string[]; description: string; onClose: () => void; onSubmit: (rows: DeductionDraft[]) => Promise<unknown> }) {
  const [rows, setRows] = useState<DeductionDraft[]>(() => initial.length ? initial.map(row => ({ ...row, evidence: null })) : [{ label: '', reason: '', amount: 0, evidence: null }]);
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  function update(index: number, patch: Partial<DeductionDraft>) { setRows(old => old.map((row, at) => at === index ? { ...row, ...patch } : row)); }
  return <Modal title={title} wide onClose={() => { if (!busy) onClose(); }}><form className="stack" onSubmit={async event => { event.preventDefault(); setBusy(true); setError(''); try { const clean = rows.filter(row => !!row.damageId || String(row.label||'').trim() || String(row.reason||'').trim() || Number(row.amount)>0); if(clean.some(row => !String(row.label||'').trim() || !String(row.reason||'').trim() || Number(row.amount)<0 || !Number.isFinite(Number(row.amount)))) throw new Error('Mỗi khoản khấu trừ cần tên, lý do và số tiền hợp lệ.'); if(clean.some(row=>row.damageId&&linked.includes(row.damageId)&&Number(row.amount)===0&&(row.waiverReason||'').trim().length<5))throw new Error('Hãy ghi rõ lý do miễn thu cho hư hỏng trong biên bản.'); await onSubmit(clean.map(row => ({...row,amount:Number(row.amount)}))); onClose(); } catch (failure) { setError(failure instanceof Error ? failure.message : 'Không thể lưu quyết toán.'); } finally { setBusy(false); } }}><p className="muted">{description}</p>{rows.map((row,index)=><section className="card" key={index}><div className="card-header"><h3>Khoản khấu trừ {index+1}</h3>{rows.length>1&&(!row.damageId||!linked.includes(row.damageId))&&<button type="button" className="btn btn-ghost btn-sm" onClick={()=>setRows(old=>old.filter((_,at)=>at!==index))}>Xóa khoản</button>}</div><div className="card-body form-grid"><div className="field field-full"><label>Tên khoản</label><input value={row.label} onChange={event=>update(index,{label:event.target.value})} maxLength={120}/></div><div className="field field-full"><label>Lý do / căn cứ</label><textarea rows={3} value={row.reason} onChange={event=>update(index,{reason:event.target.value})} maxLength={1000}/></div><div className="field"><label>Số tiền (đ)</label><input type="number" min={0} step={1} value={row.amount} onChange={event=>update(index,{amount:event.target.value})}/></div>{row.damageId&&linked.includes(row.damageId)&&<div className="field field-full">{Number(row.amount)===0?<label>Lý do miễn thu<textarea required minLength={5} maxLength={1000} value={row.waiverReason||''} onChange={event=>update(index,{waiverReason:event.target.value})}/></label>:<small>Đặt số tiền bằng 0 và ghi lý do nếu hai bên thống nhất miễn thu.</small>}</div>}<div className="field"><label>Ảnh / chứng từ minh chứng</label><input type="file" accept="image/*,.pdf" onChange={event=>update(index,{evidence:event.target.files?.[0]||null})}/>{row.evidenceFileId&&!row.evidence&&<a href={`/api/files/${encodeURIComponent(row.evidenceFileId)}`} target="_blank" rel="noreferrer">Xem minh chứng hiện có</a>}{row.evidence&&<small className="muted">{row.evidence.name}</small>}</div></div></section>)}<div className="toolbar"><button type="button" className="btn btn-secondary" disabled={busy||rows.length>=30} onClick={()=>setRows(old=>[...old,{label:'',reason:'',amount:0,evidence:null}])}><Plus size={16}/>Thêm khoản khấu trừ</button><b>Tổng khấu trừ dự kiến: {money(rows.reduce((total,row)=>total+Number(row.amount||0),0))}</b></div>{error&&<p className="form-error" role="alert">{error}</p>}<div className="form-actions"><button type="button" className="btn btn-secondary" disabled={busy} onClick={onClose}>Hủy</button><button className="btn btn-success" disabled={busy}>{busy?'Đang lưu…':submitLabel}</button></div></form></Modal>;
}

function Deposits() {
  const ctx = useLookups();
  const rows = useRecords('deposits');
  const settlements = useRecords('depositSettlements');
  const contracts = ctx.data.contracts.filter(row => !ctx.propertyId || row.propertyId === ctx.propertyId);
  const [show, setShow] = useState('');
  const versionOf=(row:RecordData)=>row.reviewVersion==null?{}:{expectedVersion:row.reviewVersion};
  const damagesFor=(contractId:string):DeductionDraft[]=>ctx.data.handovers.filter(h=>h.contractId===contractId&&h.type==='move_out'&&h.tenantAcceptedAt).flatMap(h=>h.damages||[]);
  const linkedIds=(contractId:string)=>damagesFor(contractId).map(d=>d.damageId||'');
  async function acceptPlan(row:RecordData){
    try{
      await ctx.action('deposit-settlement-respond',{id:row.id,...versionOf(row),decision:'accept',note:'Tôi xác nhận phương án quyết toán.'});
      ctx.notify('Đã xác nhận quyết toán.');
    }catch(error){
      ctx.notify((error as Error).message,'error');
      if((error as {status?:number}).status===409)await ctx.refresh().catch(()=>{});
    }
  }
  const [settle, setSettle] = useState<RecordData | null>(null);
  const labels: Record<string, string> = { receipt: 'Nhận cọc', deduction: 'Khấu trừ', refund: 'Hoàn cọc' };
  const settlementLabels: Record<string,string> = {pending_tenant:'Chờ người thuê xác nhận',accepted:'Đã thống nhất',disputed:'Có ý kiến chưa đồng thuận',refunded:'Đã quyết toán',rejected:'Đã huỷ'};
  const sum = (type: string) => rows.filter(row => row.type === type).reduce((total, row) => total + Number(row.amount), 0);
  return <div className="page-stack"><PageHeader title="Tiền cọc & hoàn cọc" description="Theo dõi tiền cọc đang giữ, khấu trừ có minh chứng, ý kiến người thuê và hoàn tiền." actions={ctx.isLandlord && <button className="btn btn-primary" onClick={() => setShow(crypto.randomUUID())}><Plus size={16}/>Ghi nhận cọc</button>}/>
    <div className="stats-grid"><Metric label="Cọc đang giữ" value={money(sum('receipt') - sum('deduction') - sum('refund'))} icon={<ShieldCheck size={18}/>} detail="Được theo dõi riêng với doanh thu"/><Metric label="Tổng cọc đã nhận" value={money(sum('receipt'))} icon={<ArrowDownLeft size={18}/>}/><Metric label="Đã khấu trừ" value={money(sum('deduction'))} icon={<ReceiptText size={18}/>}/><Metric label="Đã hoàn trả" value={money(sum('refund'))} icon={<ArrowUpRight size={18}/>}/></div>
    <section className="card"><div className="card-header"><h2>Số dư theo hợp đồng</h2></div><DataTable rows={contracts} columns={[{ key: 'roomId', label: 'Phòng / người thuê', render: row => <div><strong>Phòng {ctx.room(row.roomId)?.code}</strong><div className="muted">{ctx.tenant(row.tenantId)?.name}</div></div> }, { key: 'deposit', label: 'Cọc thoả thuận', render: row => money(row.deposit) }, { key: 'balance', label: 'Cọc đang giữ', render: row => <strong>{money(ctx.data.deposits.filter(item => item.contractId === row.id).reduce((total, item) => total + (item.type === 'receipt' ? Number(item.amount) : -Number(item.amount)), 0))}</strong> }, { key: 'status', label: 'Hợp đồng', render: row => <Badge value={row.status}/> }, {key:'settlement',label:'Quyết toán',render:row=>{const item=settlements.find(s=>s.contractId===row.id);return item?<Badge value={item.status} label={settlementLabels[item.status]||item.status}/>:['terminating','ended'].includes(row.status)?'Chưa lập':row.status==='cancelled'?'Đã xử lý khi hủy':'Chưa đến kỳ'}} ,{key:'actions',label:'',render:row=>ctx.isLandlord&&['terminating','ended'].includes(row.status)&&!settlements.some(s=>s.contractId===row.id&&!['rejected','cancelled'].includes(s.status))&&<button className="btn btn-sm btn-primary" onClick={()=>setSettle({...row,_mode:'create'})}>Lập quyết toán</button>}]}/></section>
    <section className="card"><div className="card-header"><h2>Hồ sơ quyết toán tiền cọc</h2></div><DataTable rows={settlements} columns={[{key:'roomId',label:'Phòng / người thuê',render:r=><div>Phòng {ctx.room(r.roomId)?.code}<div className="muted">{ctx.tenant(r.tenantId)?.name}</div></div>},{key:'depositHeld',label:'Cọc đang giữ',render:r=>money(r.depositHeld)},{key:'deductionTotal',label:'Khấu trừ',render:r=><div><b>{money(r.deductionTotal)}</b>{r.deductions?.length>0&&<details><summary>{r.deductions.length} khoản</summary>{r.deductions.map((item:RecordData,index:number)=><div className="small" key={index}><b>{item.label}: {money(item.amount)}</b><small className="block muted">Từ cọc {money(item.covered??item.amount)} · Vượt cọc {money(item.excess||0)}</small><p>{item.reason}</p>{item.waiverReason&&<p>Miễn thu vì {item.waiverReason}</p>}{item.evidenceFileId&&<a href={`/api/files/${encodeURIComponent(item.evidenceFileId)}`} target="_blank" rel="noreferrer">Minh chứng</a>}</div>)}</details>}</div>},{key:'excessAmount',label:'Vượt cọc',render:r=><div>{money(r.excessAmount||0)}{r.excessInvoiceId&&<small className="block muted">{r.excessInvoiceId}</small>}</div>},{key:'refundAmount',label:'Dự kiến hoàn',render:r=><strong>{money(r.refundAmount)}</strong>},{key:'status',label:'Trạng thái',render:r=><Badge value={r.status} label={settlementLabels[r.status]||r.status}/>},{key:'actions',label:'Thao tác',render:r=><div className="inline">{ctx.isLandlord&&(r.status==='disputed'||r.status==='accepted'||r.status==='pending_tenant'&&r.debtApplied>0)&&<button className="btn btn-sm btn-warning" onClick={()=>setSettle({...r,_mode:'revise'})}>Điều chỉnh</button>}{ctx.isLandlord&&r.status==='accepted'&&<button className="btn btn-sm btn-success" onClick={()=>setSettle({...r,_mode:'refund'})}>{r.refundAmount?'Ghi nhận hoàn tiền':'Hoàn tất quyết toán'}</button>}{!ctx.isLandlord&&r.status==='pending_tenant'&&<><button className="btn btn-sm btn-success" onClick={()=>void acceptPlan(r)}>Đồng ý</button><button className="btn btn-sm btn-warning" onClick={()=>setSettle({...r,_mode:'dispute'})}>Gửi ý kiến</button></>}</div>}]}/></section>
    <EntityPage subsection collection="deposits" title="Lịch sử tiền cọc" description="Mọi giao dịch được lưu cùng ngày và nội dung đối chiếu." fields={[]} canCreate={false} canEdit={false} canDelete={false} columns={[{ key: 'date', label: 'Ngày', render: row => date(row.date) }, { key: 'roomId', label: 'Phòng / người thuê', render: row => <div>Phòng {ctx.room(row.roomId)?.code}<div className="muted">{ctx.tenant(row.tenantId)?.name}</div></div> }, { key: 'type', label: 'Nghiệp vụ', render: row => <Badge value={row.type} label={labels[row.type] || row.type}/> }, { key: 'amount', label: 'Số tiền', render: row => money(row.amount) }, { key: 'note', label: 'Nội dung' }]}/>
    {show && <FormDialog title="Ghi nhận giao dịch tiền cọc" fields={[{ name: 'contractId', label: 'Hợp đồng', type: 'select', required: true, options: contracts.filter(row => row.status !== 'cancelled').map(row => ({ value: row.id, label: `Phòng ${ctx.room(row.roomId)?.code} · ${ctx.tenant(row.tenantId)?.name}` })) }, { name: 'type', label: 'Nghiệp vụ', type: 'select', required: true, options: [{ value: 'receipt', label: 'Nhận tiền cọc' }, { value: 'deduction', label: 'Khấu trừ tiền cọc' }, { value: 'refund', label: 'Hoàn trả tiền cọc' }] }, moneyField('amount', 'Số tiền (đ)'), { name: 'date', label: 'Ngày giao dịch', type: 'date', required: true }, { name: 'note', label: 'Nội dung / lý do', type: 'textarea', required: true, full: true }]} initial={{ type: 'receipt', date: today() }} onClose={() => setShow('')} description="Khấu trừ hoặc hoàn trả không được vượt số cọc đang giữ. Khoản cọc không tự tính vào doanh thu." onSubmit={async values => { await ctx.action('deposit-record', {...values,requestId:show}); ctx.notify('Đã ghi nhận giao dịch tiền cọc.'); }}/ >}
    {settle?._mode==='create'&&<SettlementDeductionEditor title={`Lập quyết toán · Phòng ${ctx.room(settle.roomId)?.code}`} initial={damagesFor(settle.id)} linked={linkedIds(settle.id)} description="Hai bên xác nhận bàn giao, tất toán các hóa đơn và đối soát chuyển khoản trước khi lập quyết toán. Ghi từng hư hỏng mới lúc trả phòng. Phần vượt cọc sẽ có hóa đơn riêng." onClose={()=>setSettle(null)} onSubmit={async drafts=>{const deductions=await Promise.all(drafts.map(async item=>({...item,evidenceFileId:item.evidence?await uploadEvidence(item.evidence,{propertyId:settle.propertyId,roomId:settle.roomId,tenantId:settle.tenantId}):item.evidenceFileId||''})));await ctx.action('deposit-settlement-create',{contractId:settle.id,deductions});ctx.notify('Đã gửi đề nghị quyết toán cho người thuê.');}}/>}
    {settle?._mode==='dispute'&&<FormDialog title="Ý kiến về quyết toán" fields={[{name:'note',label:'Nội dung chưa đồng ý',type:'textarea',required:true,full:true}]} onClose={()=>setSettle(null)} submitLabel="Gửi ý kiến" onSubmit={async values=>{await ctx.action('deposit-settlement-respond',{id:settle.id,...versionOf(settle),decision:'dispute',note:values.note});ctx.notify('Đã gửi ý kiến cho chủ trọ.');}}/>}
    {settle?._mode==='revise'&&<SettlementDeductionEditor title="Điều chỉnh đề nghị quyết toán" description="Cập nhật danh sách các khoản khấu trừ. Chủ trọ quyết định khoản khấu trừ; người thuê sẽ nhận lại đề nghị để xác nhận." linked={linkedIds(settle.contractId)} initial={[...(settle.deductions||[]),...damagesFor(settle.contractId).filter(d=>!settle.deductions?.some((item:RecordData)=>item.damageId===d.damageId))]} onClose={()=>setSettle(null)} onSubmit={async drafts=>{const deductions=await Promise.all(drafts.map(async item=>({...item,evidenceFileId:item.evidence?await uploadEvidence(item.evidence,{propertyId:settle.propertyId,roomId:settle.roomId,tenantId:settle.tenantId}):item.evidenceFileId||''})));await ctx.action('deposit-settlement-revise',{id:settle.id,...versionOf(settle),deductions});ctx.notify('Đã gửi lại đề nghị quyết toán.');}}/>}
    {settle?._mode==='refund'&&<FormDialog title={settle.refundAmount?"Ghi nhận hoàn tiền cọc":"Hoàn tất quyết toán"} description={`Số tiền đã được người thuê đồng ý: ${money(settle.refundAmount)}.`} fields={[moneyField('amount','Số tiền hoàn'),{name:'reference',label:'Mã tham chiếu hoàn tiền'},{name:'method',label:'Phương thức',type:'select',required:true,options:[{value:'transfer',label:'Chuyển khoản'},{value:'cash',label:'Tiền mặt'}]},{name:'date',label:'Ngày hoàn tiền',type:'date',required:true}]} initial={{amount:settle.refundAmount,method:'transfer',date:today()}} onClose={()=>setSettle(null)} submitLabel={settle.refundAmount?'Xác nhận đã hoàn':'Hoàn tất quyết toán'} onSubmit={async values=>{await ctx.action('deposit-settlement-refund',{id:settle.id,...versionOf(settle),requestId:'settle-'+settle.id+(settle.reviewVersion?'-'+settle.reviewVersion:''),amount:Number(values.amount),method:values.method,date:values.date,reference:values.reference});ctx.notify('Đã ghi nhận hoàn cọc và cập nhật lịch sử.');}}/>}
  </div>;
}

function Transactions() {
  const ctx = useLookups();
  const rows = useRecords('transactions');
  const [month, setMonth] = useState(today().slice(0, 7));
  const [create,setCreate]=useState(false); const [file,setFile]=useState<File|null>(null);
  const [category,setCategory]=useState(''),[editing,setEditing]=useState<RecordData|null>(null),[deleting,setDeleting]=useState<RecordData|null>(null);
  const [correcting,setCorrecting]=useState<{receipt:RecordData;invoice:RecordData}|null>(null);
  const [from,setFrom]=useState(''),[to,setTo]=useState('');
  const filtered = rows.filter(row => (!month || String(row.date).startsWith(month))&&(!category||row.category===category)&&(!from||row.date>=from)&&(!to||row.date<=to));
  const periods=new Map<string,{income:number;expense:number}>();
  const operating=operatingEntries(filtered);
  for(const row of operating){
    const period=row.date.slice(0,7), point=periods.get(period)||{income:0,expense:0};
    if(row.type==='income')point.income+=row.amount;else point.expense+=row.amount;
    periods.set(period,point);
  }
  const monthly=[...periods].sort(([a],[b])=>a.localeCompare(b));
  const invalidRange=Boolean(from&&to&&from>to);
  const exportPeriod=month||(from||to?`${from||'dau'}_${to||'nay'}`:'tat-ca');
  async function exportLedger(){
    if(invalidRange||!filtered.length)return;
    try{
      const {downloadReport}=await import('../simple-xlsx');
      await downloadReport(`Trozy-so-thu-chi-${exportPeriod}.xlsx`,[
        {name:'Tổng hợp tháng',rows:[['Kỳ','Thực thu','Thực chi','Chênh lệch'],
          ...monthly.map(([k,v])=>[k,v.income,v.expense,v.income-v.expense])]},
        {name:'Giao dịch',widths:[16,26,42,20,20,20,32],rows:[['Ngày','Danh mục','Nội dung','Thu','Chi','Hoàn cọc','Mã chứng từ gốc'],
          ...filtered.map(r=>[r.date,r.category,r.description,r.type==='income'?r.amount:0,r.type==='expense'&&!isDepositReturn(r)?r.amount:0,isDepositReturn(r)?r.amount:0,r.sourceId||r.id])]},
      ]);
    }catch(e){ctx.notify((e as Error).message,'error');}
  }
  const categories=[...new Set(rows.map(row=>String(row.category||'')))].filter(Boolean).sort();
  const income = operating.filter(row => row.type === 'income').reduce((sum, row) => sum + Number(row.amount), 0), expense = operating.filter(row => row.type === 'expense').reduce((sum, row) => sum + Number(row.amount), 0);
  async function exportCsv() { if(invalidRange||!filtered.length)return; const escape = (value: unknown) => `"${String(value ?? '').replaceAll('"', '""')}"`; const csv = [['Ngày', 'Loại', 'Danh mục', 'Số tiền', 'Phòng', 'Nội dung'], ...filtered.map(row => [row.date, isDepositReturn(row) ? 'Hoàn cọc' : row.type === 'income' ? 'Thu' : 'Chi', row.category, row.amount, ctx.room(row.roomId)?.code, row.description])].map(row => row.map(escape).join(',')).join('\r\n'); download(`So-thu-chi-${exportPeriod}.csv`, '\uFEFF' + csv, 'text/csv;charset=utf-8'); }
  const transaction=useRef<{requestId:string;file?:File;fileId?:string;propertyId?:string} | null>(null);
  const [savingEntry,setSavingEntry]=useState(false);
  const [entryProperty,setEntryProperty]=useState('');
  async function submit(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    if(savingEntry||!transaction.current)return;
    const entry=transaction.current;
    const values=Object.fromEntries(new FormData(event.currentTarget));
    setSavingEntry(true);
    try{
      const propertyId=String(values.propertyId);
      const room=ctx.room(String(values.roomId||''));
      if(room&&room.propertyId!==propertyId)throw new Error('Vui lòng chọn phòng thuộc cơ sở đã chọn.');
      if(file&&(entry.file!==file||entry.propertyId!==propertyId||!entry.fileId)){
        entry.fileId=await uploadEvidence(file,{propertyId});
        entry.file=file;
        entry.propertyId=propertyId;
      }
      await ctx.mutate('transactions',{...values,requestId:entry.requestId,amount:Number(values.amount),propertyId,fileId:file?entry.fileId:''});
      ctx.notify(file?'Đã lưu giao dịch và chứng từ.':'Đã lưu giao dịch.');
      setFile(null);
      setCreate(false);
    }catch(error){
      ctx.notify(error instanceof Error?error.message:'Không thể lưu giao dịch.','error');
    }finally{setSavingEntry(false);}
  }
  return <div className="page-stack report-print"><PageHeader title="Sổ thu chi" description="Ghi nhận thu/chi vận hành, đính kèm chứng từ và đối chiếu dòng tiền." actions={ctx.isLandlord&&<button className="btn btn-primary" onClick={()=>{transaction.current={requestId:crypto.randomUUID()};setEntryProperty(ctx.defaultProperty||ctx.propertyOptions[0]?.value||'');setFile(null);setCreate(true);}}><Plus size={16}/>Thêm giao dịch</button>}/><div className="toolbar report-filters"><label className="inline">Kỳ xem <input aria-label="Tháng thu chi" type="month" value={month} onChange={event=>{setMonth(event.target.value);setFrom('');setTo('');}}/></label><label>Từ ngày <input type="date" value={from} max={to||undefined} onChange={e=>{setFrom(e.target.value);setMonth('');}}/></label><label>Đến ngày <input type="date" value={to} min={from||undefined} onChange={e=>{setTo(e.target.value);setMonth('');}}/></label><label className="inline">Danh mục <select aria-label="Lọc danh mục thu chi" value={category} onChange={event=>setCategory(event.target.value)}><option value="">Tất cả</option>{categories.map(c=><option key={c}>{c}</option>)}</select></label><button className="btn btn-success" disabled={invalidRange||!filtered.length} onClick={exportCsv}><Download size={16}/>Xuất sổ thu chi</button><button className="btn btn-success" disabled={!filtered.length} onClick={exportLedger}>Xuất Excel</button><button className="btn btn-report" disabled={!filtered.length} onClick={()=>window.print()}>In / lưu PDF</button></div>{invalidRange&&<p className="form-error" role="alert">Ngày kết thúc phải từ ngày bắt đầu.</p>}<div className="stats-grid"><Metric label="Tổng thu trong kỳ" value={money(income)} icon={<ArrowDownLeft size={18}/>}/><Metric label="Tổng chi trong kỳ" value={money(expense)} icon={<ArrowUpRight size={18}/>}/><Metric label="Chênh lệch thu chi" value={money(income - expense)} icon={<Wallet size={18}/>}/><Metric label="Số giao dịch" value={filtered.length} icon={<ReceiptText size={18}/>}/></div>
    <section className="card"><div className="card-header"><h2>Thu chi theo tháng</h2></div><div className="card-body">
      {monthly.length===0?<p>Chưa có giao dịch trong phạm vi đã chọn.</p>:monthly.map(([period,v])=><div key={period} className="inline"><b>{period}</b><span>Thu {money(v.income)}</span><meter aria-label={'Thu '+period} min={0} max={Math.max(1,income,expense)} value={v.income}/><span>Chi {money(v.expense)}</span><meter aria-label={'Chi '+period} min={0} max={Math.max(1,income,expense)} value={v.expense}/><span>Chênh lệch {money(v.income-v.expense)}</span></div>)}
    </div></section><DataTable rows={filtered} columns={[{ key: 'date', label: 'Ngày', render: row => date(row.date) }, { key: 'description', label: 'Nội dung', render: row => <div><strong>{row.description}</strong><div className="muted">{row.category}</div></div> }, { key: 'type', label: 'Loại', render: row => <Badge value={row.type} label={isDepositReturn(row) ? 'Hoàn cọc' : row.type === 'income' ? 'Thu' : 'Chi'}/> }, { key: 'roomId', label: 'Phòng', render: row => ctx.room(row.roomId)?.code || 'Toàn cơ sở' }, { key: 'amount', label: 'Số tiền', render: row => <strong>{row.type === 'expense' ? '−' : '+'}{money(row.amount)}</strong> },{key:'fileId',label:'Chứng từ',render:row=>row.fileId?<a className="attachment-link" href={`/api/files/${encodeURIComponent(row.fileId)}`} target="_blank" rel="noreferrer">Xem tệp</a>:'—'},{key:'source',label:'Nguồn',render:row=>row.source==='payment'?'Thu hóa đơn':row.source?'Tự động':'Nhập tay'},{key:'manage',label:'Thao tác',render:row=>{
      if(!row.source)return <div className="inline"><button className="btn btn-sm" onClick={()=>setEditing(row)}>Sửa</button><button className="btn btn-danger btn-sm" onClick={()=>setDeleting(row)}>Xóa</button></div>;
      const receipt=row.source==='payment'&&ctx.data.payments.find(p=>p.id===row.sourceId);
      const invoice=receipt&&ctx.data.invoices.find(i=>i.id===receipt.invoiceId);
      return receipt&&invoice?<button className="btn btn-sm" onClick={()=>setCorrecting({receipt,invoice})}>Mở khoản thu gốc</button>:'—';
    }}]}/>
    {editing&&<FormDialog title="Sửa bút toán nhập tay" initial={editing} fields={[{name:'type',label:'Loại giao dịch',type:'select',required:true,options:[{value:'income',label:'Thu'},{value:'expense',label:'Chi'}]},textField('category','Danh mục',true),{...moneyField('amount','Số tiền (₫)'),min:1},{name:'date',label:'Ngày giao dịch',type:'date',required:true},textField('description','Nội dung',true)]} onClose={()=>setEditing(null)} onSubmit={values=>ctx.mutate('transactions',{...values,expectedVersion:editing.version??1},editing.id)}/>}
    {deleting&&<ConfirmDialog title="Xóa bút toán nhập tay" actionLabel="Xác nhận xóa" danger onClose={()=>setDeleting(null)} onConfirm={()=>ctx.remove('transactions',deleting.id,deleting.version??1)}><p>{deleting.description} · {money(deleting.amount)} · {date(deleting.date)}</p></ConfirmDialog>}
    {correcting&&<ReceiptCorrection receipt={correcting.receipt} invoice={correcting.invoice} onClose={()=>setCorrecting(null)}/>}
    <p className="muted">Sổ thu chi phản ánh các bút toán đã ghi nhận. Tổng hóa đơn, khoản đã thu, công nợ và tiền cọc được theo dõi riêng; cọc đang giữ không được tính vào doanh thu. Khoản hoàn cọc hiện ở đây để đối chiếu và không tính vào tổng chi.</p>
    {create&&<Modal title="Thêm khoản thu / chi" onClose={()=>{if(!savingEntry)setCreate(false);}}><form onSubmit={submit} className="stack"><div className="form-grid"><div className="field"><label htmlFor="entry-propertyId">Cơ sở</label><select id="entry-propertyId" name="propertyId" value={entryProperty} onChange={e=>setEntryProperty(e.target.value)} required>{ctx.propertyOptions.map(o=><option key={o.value} value={o.value}>{o.label}</option>)}</select></div><div className="field"><label htmlFor="entry-type">Loại giao dịch</label><select id="entry-type" name="type" defaultValue="expense"><option value="income">Khoản thu</option><option value="expense">Khoản chi</option></select></div><div className="field"><label htmlFor="entry-category">Danh mục</label><input id="entry-category" name="category" required maxLength={100}/></div><div className="field"><label htmlFor="entry-amount">Số tiền (đ)</label><input id="entry-amount" name="amount" type="number" min="1" step="1" required/></div><div className="field"><label htmlFor="entry-date">Ngày giao dịch</label><input id="entry-date" name="date" type="date" defaultValue={today()} required/></div><div className="field"><label htmlFor="entry-roomId">Phòng (không bắt buộc)</label><select id="entry-roomId" key={entryProperty} name="roomId" defaultValue=""><option value="">Toàn cơ sở</option>{ctx.roomOptions.filter(o=>ctx.room(o.value)?.propertyId===entryProperty).map(o=><option key={o.value} value={o.value}>{o.label}</option>)}</select></div><div className="field field-full"><label htmlFor="entry-description">Nội dung giao dịch</label><textarea id="entry-description" name="description" rows={3} required maxLength={2000}/></div><div className="field field-full"><label htmlFor="entry-file">Chứng từ đính kèm (tối đa 5 MB)</label><input id="entry-file" type="file" onChange={e=>setFile(e.target.files?.[0]||null)}/>{file&&<small className="muted">{file.name}</small>}</div></div><div className="form-actions"><button type="button" className="btn btn-secondary" disabled={savingEntry} onClick={()=>setCreate(false)}>Huỷ</button><button className="btn btn-success" disabled={savingEntry}>{savingEntry?"Đang lưu…":"Lưu giao dịch"}</button></div></form></Modal>}
  </div>;
}

function handoverStatus(row:RecordData) {
  if (row.status!=='confirmed') return <Badge value="draft" label="Bản nháp"/>;
  return row.tenantAcceptedAt
    ? <Badge value="confirmed" label="Đã xác nhận hai bên"/>
    : <Badge value="pending" label="Chờ người thuê xác nhận"/>;
}

function Handovers() {
  const ctx = useLookups();
  const rows = useRecords('handovers');
  const [detail, setDetail] = useState<RecordData | null>(null);
  const [confirm, setConfirm] = useState<RecordData | null>(null);
  const [inspectionAction,setInspectionAction]=useState<{kind:string;row:RecordData}|null>(null);
  const [inspect,setInspect]=useState<RecordData|null>(null);
  const [uploading, setUploading] = useState(false);
  const contractOptions = ctx.data.contracts.map(row => ({ value: row.id, label: `Phòng ${ctx.room(row.roomId)?.code} · ${ctx.tenant(row.tenantId)?.name}` }));
  const typeLabel = (row: RecordData) => row.type === 'move_out' ? 'Trả phòng' : 'Nhận phòng';
  async function upload(file: File | undefined) {
    if (!file || !detail) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) { ctx.notify('Chọn ảnh JPG, PNG hoặc WebP.', 'error'); return; }
    if (file.size > 5 * 1024 * 1024) { ctx.notify('Ảnh không được vượt quá 5 MB.', 'error'); return; }
    setUploading(true);
    try {
      const base64 = await new Promise<string>((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(String(reader.result).split(',')[1]); reader.onerror = () => reject(new Error('Không thể đọc ảnh.')); reader.readAsDataURL(file); });
      const uploaded = await api('/files', { method: 'POST', body: JSON.stringify({ name: file.name, type: file.type, data: base64, propertyId: detail.propertyId, roomId: detail.roomId, tenantId: detail.tenantId }) });
      const photoFileId = uploaded.id || uploaded.file?.id;
      await ctx.mutate('handovers', { photoFileId }, detail.id); setDetail({ ...detail, photoFileId }); ctx.notify('Đã lưu ảnh hiện trạng.');
    } catch (failure) { ctx.notify(failure instanceof Error ? failure.message : 'Không thể lưu ảnh.', 'error'); }
    finally { setUploading(false); }
  }
  return <div className="page-stack"><div className="stats-grid"><Metric label="Biên bản nhận phòng" value={rows.filter(row => row.type === 'move_in').length} icon={<KeyRound size={18}/>}/><Metric label="Biên bản trả phòng" value={rows.filter(row => row.type === 'move_out').length} icon={<ArrowUpRight size={18}/>}/><Metric label="Chưa đủ xác nhận" value={rows.filter(row => row.status !== 'confirmed'||!row.tenantAcceptedAt).length} icon={<CalendarDays size={18}/>}/><Metric label="Đã xác nhận hai bên" value={rows.filter(row => row.status === 'confirmed'&&row.tenantAcceptedAt).length} icon={<CheckCheck size={18}/>}/></div>
    <EntityPage collection="handovers" title="Bàn giao & trả phòng" description="Ghi hiện trạng, tài sản và chỉ số cuối cùng trước khi quyết toán." canCreate={ctx.isLandlord} canEdit={false} canDelete={false} defaults={{ date: today(), type: 'move_in', status: 'draft', electricReading: 0, waterReading: 0 }}
      fields={[{ name: 'contractId', label: 'Hợp đồng', type: 'select', options: contractOptions, required: true }, { name: 'type', label: 'Loại biên bản', type: 'select', options: [{ value: 'move_in', label: 'Nhận phòng' }, { value: 'move_out', label: 'Trả phòng' }], required: true }, { name: 'date', label: 'Ngày bàn giao', type: 'date', required: true }, { name: 'electricReading', label: 'Chỉ số điện', type: 'number', min: 0, required: true }, { name: 'waterReading', label: 'Chỉ số nước', type: 'number', min: 0, required: true }, { name: 'condition', label: 'Hiện trạng phòng', type: 'textarea', required: true, full: true }, { name: 'assets', label: 'Tài sản bàn giao và tình trạng', type: 'textarea', full: true }, { name: 'note', label: 'Ghi chú quyết toán', type: 'textarea', full: true }]}
      onSubmit={async values => { const contract = ctx.data.contracts.find(row => row.id === values.contractId); if (!contract) throw new Error('Vui lòng chọn hợp đồng hợp lệ.'); await ctx.mutate('handovers', { ...values, propertyId: contract.propertyId, roomId: contract.roomId, tenantId: contract.tenantId, status: 'draft' }); }}
      columns={[{ key: 'roomId', label: 'Phòng / người thuê', render: row => <div><strong>Phòng {ctx.room(row.roomId)?.code}</strong><div className="muted">{ctx.tenant(row.tenantId)?.name}</div></div> }, { key: 'type', label: 'Biên bản', render: typeLabel }, { key: 'date', label: 'Ngày bàn giao', render: row => date(row.date) }, { key: 'electricReading', label: 'Điện / nước', render: row => `${row.electricReading} kWh · ${row.waterReading} m³` }, { key: 'status', label: 'Trạng thái', render: handoverStatus }]}
      renderActions={row => <><button className="btn btn-sm btn-info" onClick={() => setDetail(row)}>Xem biên bản</button>{ctx.isLandlord&&row.type==='move_out'&&!row.completedAt&&<button className="btn btn-sm" onClick={()=>setInspectionAction({kind:'date',row})}>Đổi lịch</button>}{ctx.isLandlord&&row.type==='move_out'&&row.status==='draft'&&<button className="btn btn-sm" onClick={()=>setInspectionAction({kind:'damage',row})}>Ghi hư hỏng</button>}{!ctx.isLandlord&&row.status==='confirmed'&&!row.tenantAcceptedAt&&<button className="btn btn-sm" onClick={()=>setInspectionAction({kind:'feedback',row})}>Phản hồi biên bản</button>}{ctx.isLandlord&&row.inspectionPending&&<button className="btn btn-warning btn-sm" onClick={()=>setInspect(row)}>{row.type==='move_in'?'Ghi hiện trạng nhận phòng':'Ghi hiện trạng trả phòng'}</button>}{((ctx.isLandlord && row.status === 'draft'&&!row.inspectionPending) || (!ctx.isLandlord && row.status === 'confirmed' && !row.tenantAcceptedAt)) && <button className="btn btn-success btn-sm" onClick={() => setConfirm(row)}>Xác nhận</button>}</>}/>
    {inspectionAction?.kind==='damage'&&<SettlementDeductionEditor title="Hư hỏng mới khi trả phòng" submitLabel="Lưu vào biên bản" description="Ghi các hư hỏng mới để hai bên xem trước khi quyết toán cọc." initial={inspectionAction.row.damages||[]} onClose={()=>setInspectionAction(null)} onSubmit={async drafts=>{const row=inspectionAction.row;const damages=await Promise.all(drafts.map(async d=>({...d,evidenceFileId:d.evidence?await uploadEvidence(d.evidence,{propertyId:row.propertyId,roomId:row.roomId,tenantId:row.tenantId}):d.evidenceFileId})));await ctx.action('handover-damage',{id:row.id,damages});}}/>}
    {inspectionAction&&inspectionAction.kind!=='damage'&&<FormDialog title={inspectionAction.kind==='date'?'Đổi ngày bàn giao đã thỏa thuận':'Phản hồi biên bản'} initial={{date:inspectionAction.row.date}} fields={[...(inspectionAction.kind==='date'?[{name:'date',label:'Ngày mới',type:'date',required:true}]:[]),{name:'reason',label:inspectionAction.kind==='date'?'Lý do đổi lịch':'Nội dung cần điều chỉnh',type:'textarea',required:true}]} onClose={()=>setInspectionAction(null)} onSubmit={async v=>{await ctx.action(inspectionAction.kind==='date'?'handover-reschedule':'handover-feedback',{...v,id:inspectionAction.row.id});ctx.notify('Đã cập nhật biên bản.');}}/>}
    {inspect&&<FormDialog title={inspect.type==='move_in'?'Ghi hiện trạng nhận phòng':'Ghi hiện trạng trả phòng'} initial={inspect} fields={[{name:'condition',label:'Hiện trạng phòng',type:'textarea',required:true},{name:'assets',label:'Tình trạng tài sản',type:'textarea'},{name:'electricReading',label:'Chỉ số điện',type:'number',min:0},{name:'waterReading',label:'Chỉ số nước',type:'number',min:0},{name:'note',label:'Ghi chú',type:'textarea'}]} onClose={()=>setInspect(null)} onSubmit={async values=>{await ctx.mutate('handovers',Object.fromEntries(Object.entries(values).filter(([k,v])=>!['electricReading','waterReading'].includes(k)||v!=='')),inspect.id);ctx.notify('Đã ghi hiện trạng trả phòng.');}}/>}
    {detail && <Modal title={`${typeLabel(detail)} · Phòng ${ctx.room(detail.roomId)?.code}`} onClose={() => setDetail(null)} wide><div className="stack"><Details values={[[ 'Ngày bàn giao', date(detail.date) ], [ 'Người thuê', ctx.tenant(detail.tenantId)?.name ], [ 'Chỉ số điện', `${detail.electricReading} kWh` ], [ 'Chỉ số nước', `${detail.waterReading} m³` ], [ 'Trạng thái', handoverStatus(detail) ], [ 'Người thuê xác nhận', detail.tenantAcceptedAt ? date(detail.tenantAcceptedAt) : 'Chưa xác nhận' ]]}/><div><h3>Hiện trạng phòng</h3><p style={{ whiteSpace: 'pre-wrap' }}>{detail.condition}</p><h3>Tài sản bàn giao</h3>{detail.assetSnapshot?.length>0&&<ul>{detail.assetSnapshot.map((a:RecordData)=><li key={a.id}>{a.code} · {a.name} · {({good:'Sử dụng tốt',repair:'Đang sửa',broken:'Hư hỏng'} as Record<string,string>)[a.status]||a.status}</li>)}</ul>}<p style={{ whiteSpace: 'pre-wrap' }}>{typeof detail.assets === 'string' ? detail.assets : JSON.stringify(detail.assets, null, 2)}</p>{detail.type==='move_out'&&<><h3>Đối chiếu nhận phòng</h3><p>{ctx.data.handovers.find(h=>h.type==='move_in'&&h.contractId===detail.contractId)?.condition||'Chưa có biên bản nhận phòng.'}</p>{(detail.damages||[]).map((d:RecordData)=><p key={d.damageId}>{d.label} · {money(d.amount)} · {d.reason} {d.evidenceFileId&&<a href={'/api/files/'+encodeURIComponent(d.evidenceFileId)} target="_blank" rel="noreferrer">Minh chứng</a>}</p>)}{ctx.data.charges.filter(c=>c.contractId===detail.contractId&&c.sourceId).map(c=><p key={c.id}>Phí trong thời gian thuê · {c.reason} · {money(c.amount)} · {c.invoiceId||'Chờ hóa đơn'}</p>)}</>}{(detail.feedback||[]).map((f:RecordData)=><p key={f.at}>Phản hồi ngày {date(f.at)} · {f.reason}</p>)}<h3>Ghi chú</h3><p>{detail.note || 'Không có ghi chú.'}</p></div>{detail.photoFileId && <a href={`/api/files/${encodeURIComponent(detail.photoFileId)}`} target="_blank" rel="noreferrer" className="btn btn-secondary">Xem ảnh hiện trạng</a>}{ctx.isLandlord && detail.status !== 'confirmed' && <div className="field"><label htmlFor="handover-photo">Ảnh hiện trạng (JPG, PNG, WebP · tối đa 5 MB)</label><input id="handover-photo" type="file" accept="image/jpeg,image/png,image/webp" disabled={uploading} onChange={event => upload(event.target.files?.[0])}/>{uploading && <small className="muted">Đang tải ảnh…</small>}</div>}<button className="btn btn-success" onClick={() => download(`Bien-ban-${detail.id}.txt`, `${typeLabel(detail).toUpperCase()}\nPhòng ${ctx.room(detail.roomId)?.code}\nNgười thuê: ${ctx.tenant(detail.tenantId)?.name}\nNgày ${date(detail.date)}\nĐiện: ${detail.electricReading} kWh\nNước: ${detail.waterReading} m³\n\nHIỆN TRẠNG\n${detail.condition}\n\nTÀI SẢN\n${(detail.assetSnapshot||[]).map((a:RecordData)=>a.code+' · '+a.name+' · '+statusLabel(a.status)).join('\n')}\n${detail.assets || ''}\n\nGHI CHÚ\n${detail.note || ''}`, 'text/plain;charset=utf-8')}><Download size={16}/>Tải biên bản</button></div></Modal>}
    {confirm && <ConfirmDialog title="Xác nhận biên bản bàn giao" actionLabel="Xác nhận biên bản" onClose={() => setConfirm(null)} onConfirm={async () => { await ctx.action('handover-confirm', { id: confirm.id }); ctx.notify('Đã ghi nhận xác nhận bàn giao.'); }}><p>Tôi đã kiểm tra hiện trạng, tài sản và chỉ số điện nước trong biên bản <strong>{typeLabel(confirm).toLocaleLowerCase('vi')}</strong> của phòng <strong>{ctx.room(confirm.roomId)?.code}</strong>.</p>{confirm.type === 'move_out' && <p className="muted">Việc trả phòng cần đối chiếu công nợ và tiền cọc. Các khoản khấu trừ/hoàn cọc phải được ghi nhận riêng.</p>}</ConfirmDialog>}
  </div>;
}

function Vehicles() {
  const ctx = useLookups();
  const rows = useRecords('vehicles');
  const month = today().slice(0,7);
  const active = rows.filter(row => vehicleAppliesInPeriod(row,month));
  const [stopping,setStopping] = useState<RecordData | null>(null);
  const fields: FieldDefinition[] = [...(ctx.isLandlord ? [propertyField(ctx.propertyOptions), roomField(ctx.roomOptions), tenantField(ctx.tenantOptions)] : []), textField('plate', 'Biển số xe', true), { name: 'type', label: 'Loại phương tiện', type: 'select', required: true, options: [{ value: 'motorbike', label: 'Xe máy' }, { value: 'bicycle', label: 'Xe đạp' }, { value: 'car', label: 'Ô tô' }, { value: 'electric', label: 'Xe điện' }] }, ...(ctx.isLandlord ? [textField('parkingSpot', 'Vị trí gửi xe'), moneyField('fee', 'Phí gửi xe / tháng (đ)'), { name: 'status', label: 'Trạng thái', type: 'select' as const, options: [{ value: 'active', label: 'Đang sử dụng' }, {value:'pending',label:'Chờ xác nhận'}, { value: 'inactive', label: 'Ngừng sử dụng' }] }] : [])];
  const typeLabels: Record<string, string> = { motorbike: 'Xe máy', bicycle: 'Xe đạp', car: 'Ô tô', electric: 'Xe điện' };
  return <div className="page-stack"><div className="stats-grid"><Metric label="Phương tiện đang gửi" value={active.length} icon={<KeyRound size={18}/>}/><Metric label="Phí gửi xe / tháng" value={money(active.reduce((sum, row) => sum + Number(row.fee || 0), 0))} icon={<Wallet size={18}/>}/><Metric label="Đã bố trí vị trí" value={active.filter(row => row.parkingSpot).length} icon={<Check size={18}/>}/><Metric label="Ngừng sử dụng" value={rows.filter(row => row.status !== 'pending' && !vehicleAppliesInPeriod(row,month)).length} icon={<X size={18}/>}/></div><EntityPage collection="vehicles" title="Phương tiện & chỗ đỗ" description="Đăng ký phương tiện, vị trí đỗ và phí gửi xe của từng phòng." fields={fields} canCreate={ctx.isLandlord || !!ctx.myTenant} canEdit={ctx.isLandlord} canDelete={false} defaults={{ propertyId: ctx.defaultProperty, type: 'motorbike', fee: 0, status: 'active' }}
      onSubmit={async (values, id) => { const tenant = ctx.isLandlord ? ctx.tenant(values.tenantId) : ctx.myTenant; if (!tenant) throw new Error('Chọn người thuê trước khi đăng ký phương tiện.'); const roomId = ctx.isLandlord ? values.roomId : tenant.roomId; await ctx.mutate('vehicles', { ...values, plate: String(values.plate).trim().toUpperCase(), propertyId: ctx.room(roomId)?.propertyId || tenant.propertyId, roomId, tenantId: tenant.id, ...(ctx.isLandlord ? {} : { status: 'pending' }) }, id); }}
      renderActions={row => !row.discontinuedFrom && row.status !== 'inactive' && <button className="btn btn-ghost btn-sm" onClick={() => setStopping(row)}>{row.status === 'pending' ? 'Hủy đăng ký' : 'Ngừng gửi xe'}</button>}
      columns={[{ key: 'plate', label: 'Biển số', render: row => <strong>{row.plate}</strong> }, { key: 'type', label: 'Phương tiện', render: row => typeLabels[row.type] || row.type }, { key: 'roomId', label: 'Phòng / người thuê', render: row => <div>Phòng {ctx.room(row.roomId)?.code}<div className="muted">{ctx.tenant(row.tenantId)?.name}</div></div> }, { key: 'parkingSpot', label: 'Vị trí đỗ', render: row => row.parkingSpot || 'Chưa bố trí' }, { key: 'fee', label: 'Phí / tháng', render: row => money(row.fee) }, { key: 'status', label: 'Trạng thái', render: row => <Badge value={row.status} label={row.discontinuedFrom ? `Ngừng từ kỳ ${row.discontinuedFrom}` : row.status === 'active' ? 'Đang gửi' : row.status==='pending'?'Chờ xác nhận':'Ngừng sử dụng'}/> }]}/>
    {stopping && <ConfirmDialog title={stopping.status === 'pending' ? 'Hủy đăng ký xe' : 'Ngừng gửi xe'} actionLabel="Xác nhận" onClose={() => setStopping(null)} onConfirm={async () => { await ctx.remove('vehicles',stopping.id); ctx.notify('Đã cập nhật đăng ký xe.'); }}><p>{stopping.plate} · {stopping.status === 'pending' ? 'Xe đang chờ xác nhận và chưa phát sinh phí.' : `Phí gửi xe ngừng từ kỳ ${nextBillingPeriod(today())}.`}</p></ConfirmDialog>}</div>;
}

// Suggest 08:00–09:00, or the first open hour when the amenity is closed then.
function firstSlot({openFrom,openUntil}:RecordData) {
  if(!openFrom||openFrom<='08:00'&&openUntil>='09:00')return {startTime:'08:00',endTime:'09:00'};
  const nextHour=String(Number(openFrom.slice(0,2))+1).padStart(2,'0')+openFrom.slice(2);
  return {startTime:openFrom,endTime:nextHour<openUntil?nextHour:openUntil};
}

function Amenities() {
  const ctx = useLookups();
  const amenities = useRecords('amenities'), bookings = useRecords('bookings');
  const [booking, setBooking] = useState<RecordData | null>(null);
  const [cancel, setCancel] = useState<RecordData | null>(null);
  const [day, setDay] = useState(today());
  const [showPast, setShowPast] = useState(false);
  const visibleBookings = bookings.filter(row => (!day || row.date === day) && (showPast || row.status !== 'cancelled')).sort((a, b) => `${a.date}${a.startTime}`.localeCompare(`${b.date}${b.startTime}`));
  return <div className="page-stack"><EntityPage collection="amenities" title="Tiện ích dùng chung" description="Quản lý tiện ích và đặt lịch sử dụng theo khung giờ." canCreate={ctx.isLandlord} canEdit={ctx.isLandlord} canDelete={ctx.isLandlord} defaults={{ propertyId: ctx.defaultProperty, capacity: 1, maxMinutes:0, active: true }}
      fields={[propertyField(ctx.propertyOptions), textField('name', 'Tên tiện ích', true), { name: 'description', label: 'Mô tả và hướng dẫn sử dụng', type: 'textarea', full: true }, { name: 'capacity', label: 'Sức chứa / số chỗ', type: 'number', min: 1, required: true }, { name: 'maxMinutes', label: 'Tối đa mỗi lượt (phút, 0 nếu không giới hạn)', type:'number',min:0 }, { name: 'openFrom', label: 'Mở cửa từ', type: 'time', hint: 'Để trống cả hai ô nếu dùng được cả ngày.' }, { name: 'openUntil', label: 'Đóng cửa lúc', type: 'time' }, { name: 'active', label: 'Cho phép đặt lịch', type: 'checkbox' }]}
      columns={[{ key: 'name', label: 'Tiện ích', render: row => <div><strong>{row.name}</strong><div className="muted">{row.description}</div></div> }, { key: 'propertyId', label: 'Cơ sở', render: row => ctx.property(row.propertyId)?.name }, { key: 'capacity', label: 'Sức chứa' }, { key: 'openFrom', label: 'Giờ mở cửa', render: row => row.openFrom ? `${row.openFrom} – ${row.openUntil}` : 'Cả ngày' }, { key: 'active', label: 'Trạng thái', render: row => <Badge value={row.active ? 'active' : 'inactive'} label={row.active ? 'Đang mở' : 'Tạm ngừng'}/> }]}
      renderActions={row => row.active && <button className="btn btn-sm btn-primary" onClick={() => setBooking({...row,requestId:crypto.randomUUID()})}><CalendarDays size={14}/>Đặt lịch</button>}/>
    <section className="card"><div className="card-header"><div><h2>Lịch sử dụng tiện ích</h2><p className="muted">Kiểm tra thời gian và người đặt trước khi đến sử dụng.</p></div></div><div className="card-body"><div className="toolbar"><label className="inline">Ngày <input type="date" aria-label="Ngày sử dụng tiện ích" value={day} onChange={event => setDay(event.target.value)}/></label><label className="inline"><input type="checkbox" checked={showPast} onChange={event => setShowPast(event.target.checked)}/>Hiện lịch đã huỷ</label></div></div><DataTable rows={visibleBookings} columns={[{ key: 'amenityId', label: 'Tiện ích', render: row => amenities.find(item => item.id === row.amenityId)?.name || 'Tiện ích' }, { key: 'tenantId', label: 'Người đặt', render: row => ctx.tenant(row.tenantId)?.name || '—' }, { key: 'date', label: 'Ngày', render: row => date(row.date) }, { key: 'startTime', label: 'Khung giờ', render: row => `${row.startTime} – ${row.endTime}` }, { key: 'status', label: 'Trạng thái', render: row => <Badge value={row.status} label={row.status === 'cancelled' ? 'Đã huỷ' : 'Đã đặt'}/> }, { key: 'actions', label: '', render: row => row.status !== 'cancelled' && (ctx.isLandlord || row.tenantId === ctx.myTenant?.id) && <button className="btn btn-ghost btn-sm" onClick={() => setCancel(row)}>Huỷ lịch</button> }]} empty={<EmptyState title="Chưa có lịch sử dụng" description="Chọn tiện ích ở trên để đặt một khung giờ."/>}/></section>
    {booking && <FormDialog title={`Đặt lịch · ${booking.name}`} fields={[...(ctx.isLandlord ? [tenantField(ctx.tenantOptions.filter(option => ctx.tenant(option.value)?.propertyId === booking.propertyId))] : []), { name: 'date', label: 'Ngày sử dụng', type: 'date', required: true }, { name: 'startTime', label: 'Giờ bắt đầu', type: 'text', required: true }, { name: 'endTime', label: 'Giờ kết thúc', type: 'text', required: true }]} initial={{ date: today(), ...firstSlot(booking) }} description={'Nhập giờ theo dạng 08:30. Người thuê chỉ đặt được khung giờ chưa qua.'+(booking.openFrom?` Mở cửa từ ${booking.openFrom} đến ${booking.openUntil}.`:'')+(booking.maxMinutes?` Mỗi lượt tối đa ${booking.maxMinutes} phút.`:'')} submitLabel="Xác nhận đặt lịch" onClose={() => setBooking(null)} onSubmit={async values => { const tenantId = ctx.isLandlord ? values.tenantId : ctx.myTenant?.id; if (!tenantId) throw new Error('Tài khoản chưa liên kết người thuê.'); if (!/^\d{2}:\d{2}$/.test(values.startTime) || !/^\d{2}:\d{2}$/.test(values.endTime)) throw new Error('Vui lòng nhập giờ theo dạng HH:mm.'); if (values.startTime >= values.endTime) throw new Error('Giờ kết thúc phải sau giờ bắt đầu.'); await ctx.mutate('bookings', { ...values, requestId:booking.requestId, propertyId: booking.propertyId, amenityId: booking.id, tenantId, status: 'confirmed' }); setDay(values.date);ctx.notify('Đã đặt lịch sử dụng tiện ích.'); }}/>}
    {cancel && <ConfirmDialog title="Huỷ lịch sử dụng tiện ích" actionLabel="Huỷ lịch" danger onClose={() => setCancel(null)} onConfirm={async () => { await ctx.action('booking-cancel', { id: cancel.id }); ctx.notify('Đã huỷ lịch sử dụng.'); }}><p>{amenities.find(row => row.id === cancel.amenityId)?.name} · {date(cancel.date)} · {cancel.startTime} – {cancel.endTime}</p></ConfirmDialog>}
  </div>;
}

export function TenancyPages({ page }: { page: PageId }) {
  switch (page) {
    case 'properties': return <Properties/>;
    case 'tenants': return <Tenants/>;
    case 'contracts': return <Contracts/>;
    case 'services': return <Services/>;
    case 'deposits': return <Deposits/>;
    case 'transactions': return <Transactions/>;
    case 'handovers': return <Handovers/>;
    case 'vehicles': return <Vehicles/>;
    case 'amenities': return <Amenities/>;
    default: return null;
  }
}
