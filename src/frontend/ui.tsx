import { useLayoutEffect, useId, useRef, useState, type InputHTMLAttributes, type ReactNode } from 'react';
import { ArrowDown, ArrowUp, Check, ChevronLeft, ChevronRight, Ellipsis, Inbox, LoaderCircle, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import { useApp, useRecords } from './context';
import { money } from './api';
import type { Collection, RecordData } from './types';

export function PageHeader({title,description,actions,subsection}:{title:string;subsection?:boolean;description?:string;eyebrow?:string;actions?:ReactNode}) { return <div className="page-header"><div>{subsection?<h2>{title}</h2>:<h1>{title}</h1>}{description&&<p>{description}</p>}</div>{actions&&<div className="header-actions">{actions}</div>}</div>; }
const labels: Record<string,string>={vacant:'Phòng trống',occupied:'Đang thuê',maintenance:'Bảo trì',handover:'Chờ bàn giao',archived:'Đã lưu trữ',active:'Đang hoạt động',inactive:'Ngừng hoạt động',left:'Đã rời đi',draft:'Bản nháp',scheduled:'Chờ hiệu lực',terminating:'Đang quyết toán',no_amount_due:'Đã tất toán · Không phải thu',ended:'Đã kết thúc',issued:'Đã phát hành',cancelled:'Đã hủy',paid:'Đã thu đủ',partial:'Thu một phần',unpaid:'Chưa thanh toán',overdue:'Quá hạn',new:'Mới tiếp nhận',progress:'Đang xử lý',resolved:'Đã xử lý',closed:'Hoàn tất',open:'Đang mở',good:'Hoạt động tốt',repair:'Đang sửa',broken:'Hư hỏng',retired:'Ngừng sử dụng',confirmed:'Đã xác nhận',low:'Thấp',normal:'Bình thường',urgent:'Khẩn cấp',receipt:'Nhận cọc',deduction:'Khấu trừ',refund:'Hoàn cọc',income:'Khoản thu',expense:'Khoản chi',move_in:'Nhận phòng',move_out:'Trả phòng',cash:'Tiền mặt',transfer:'Chuyển khoản',landlord:'Chủ trọ',tenant:'Người thuê',general:'Thông báo chung',invoice:'Hóa đơn',contract:'Hợp đồng',all:'Mọi người',room:'Theo phòng',person:'Theo người',usage:'Theo sử dụng',true:'Có',false:'Không'};
export const statusLabel=(value:any)=>labels[String(value)]||String(value??'—');
export function Badge({value,label}:{value:any;label?:string}){const positive=['active','occupied','paid','closed','good','confirmed','receipt'];const warning=['maintenance','partial','progress','handover','normal','repair','draft'];const danger=['overdue','urgent','broken','cancelled','expense'];const info=['vacant'];return <span className={`badge ${positive.includes(value)?'badge-success':warning.includes(value)?'badge-warning':danger.includes(value)?'badge-danger':info.includes(value)?'badge-info':'badge-neutral'}`}><span className="badge-dot"/>{label||statusLabel(value)}</span>;}
export function EmptyState({title='Chưa có dữ liệu',description='Dữ liệu mới sẽ xuất hiện tại đây.',action}:{title?:string;description?:string;action?:ReactNode}){return <div className="empty-state"><span className="empty-icon"><Inbox size={25}/></span><h3>{title}</h3><p>{description}</p>{action}</div>;}
const modals: HTMLDivElement[] = [];
let beforeModalOverflow = '';
export function Modal({title,children,onClose,wide=false}:{title:string;children:ReactNode;onClose:()=>void;wide?:boolean}){
 const id=useId(),ref=useRef<HTMLDivElement>(null),close=useRef(onClose);close.current=onClose;
 useLayoutEffect(()=>{
   const panel=ref.current!;
   const previous=document.activeElement as HTMLElement|null;
   if(!modals.length) beforeModalOverflow=document.body.style.overflow;
   modals.push(panel);
   document.body.style.overflow='hidden';
   const selector='button:not(:disabled),[href],input:not(:disabled),select:not(:disabled),textarea:not(:disabled),[tabindex="0"]';
   const frame=requestAnimationFrame(()=>{
     if(modals.at(-1)===panel&&!panel.contains(document.activeElement))panel.querySelector<HTMLElement>(selector)?.focus();
   });
   function keyboard(e:KeyboardEvent){
     if(modals.at(-1)!==panel||e.defaultPrevented)return;
     if(e.key==='Escape'){
       e.preventDefault();
       close.current();
     }else if(e.key==='Tab'){
       const items=Array.from(panel.querySelectorAll<HTMLElement>(selector)).filter(el=>el.getClientRects().length);
       const first=items[0],last=items.at(-1);
       if(!first||!last)return;
       if(!panel.contains(document.activeElement)){e.preventDefault();(e.shiftKey?last:first).focus();}
       else if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus();}
       else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}
     }
   }
   document.addEventListener('keydown',keyboard);
   return()=>{
     cancelAnimationFrame(frame);
     document.removeEventListener('keydown',keyboard);
     const wasTop=modals.at(-1)===panel;
     modals.splice(modals.indexOf(panel),1);
     const parent=modals.at(-1);
     if(!parent)document.body.style.overflow=beforeModalOverflow;
     if(wasTop){
       if(previous?.isConnected&&(!parent||parent.contains(previous)))previous.focus({preventScroll:true});
       else parent?.querySelector<HTMLElement>(selector)?.focus();
     }
   };
 },[]);
 return <div className="modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)onClose();}}><div className={`modal ${wide?'modal-wide':''}`} role="dialog" aria-modal="true" aria-labelledby={id} ref={ref}><div className="modal-header"><h2 id={id}>{title}</h2><button className="icon-button" onClick={onClose} aria-label="Đóng"><X size={20}/></button></div><div className="modal-body">{children}</div></div></div>;
}
export function releaseNumberOnWheel(event:React.WheelEvent<HTMLInputElement>){
 const input=event.currentTarget;
 if(input.type==='number'&&event.deltaY&&document.activeElement===input)input.blur();
}
export type FieldProps=Omit<InputHTMLAttributes<HTMLInputElement>,'size'> & {label:string;hint?:string;children?:ReactNode;full?:boolean;options?:{value:string;label:string}[]};
export function Field({label,hint,children,full,type='text',options,...props}:FieldProps){const autoId=useId(),id=props.id||autoId;const shared={...props,id,'aria-describedby':hint?`${id}-hint`:undefined};return <div className={`field ${full?'field-full':''} ${type==='checkbox'?'checkbox-field':''}`}><label htmlFor={id}>{label}{props.required&&<span className="required"> *</span>}</label>{type==='textarea'?<textarea {...shared as any} rows={4}/>:type==='select'||children?<select {...shared as any}>{options?.map(option=><option value={option.value} key={option.value}>{option.label}</option>)}{children}</select>:<input {...shared} type={type} onWheel={type==='number'?(event)=>{releaseNumberOnWheel(event);props.onWheel?.(event);}:props.onWheel}/>} {hint&&<small id={`${id}-hint`} className="field-hint">{hint}</small>}</div>;}
export type Column={key:string;label:string;render?:(row:RecordData)=>ReactNode;className?:string};
export function DataTable({columns,rows,onRowClick,empty}:{columns:Column[];rows:RecordData[];onRowClick?:(row:RecordData)=>void;empty?:ReactNode}){return <div className="table-scroll" role="region" aria-label="Bảng dữ liệu" tabIndex={0}><table className="record-table" role="table"><thead role="rowgroup"><tr role="row">{columns.map(col=><th role="columnheader" key={col.key} scope="col" className={col.className}>{col.label}</th>)}</tr></thead><tbody role="rowgroup">{rows.length?rows.map(row=><tr role="row" key={row.id} className={onRowClick?'clickable':''} tabIndex={onRowClick?0:undefined} onClick={()=>onRowClick?.(row)} onKeyDown={event=>{if(onRowClick&&event.target===event.currentTarget&&(event.key==='Enter'||event.key===' ')){event.preventDefault();onRowClick(row);}}}>{columns.map(col=><td role="cell" key={col.key} className={col.className} data-label={col.label} data-column={col.key}>{col.render?col.render(row):String(row[col.key]??'—')}</td>)}</tr>):<tr role="row"><td role="cell" colSpan={columns.length}>{empty||<EmptyState/>}</td></tr>}</tbody></table></div>;}
export type FieldDefinition={name:string;label:string;type?:string;required?:boolean;options?:{value:string;label:string}[];min?:number;max?:number;step?:number|string;full?:boolean;defaultValue?:any;hint?:string;placeholder?:string;disabled?:boolean;renderInput?:(row:RecordData|null,error:string)=>ReactNode};
type EntityProps={collection:Collection;subsection?:boolean;title:string;description?:string;fields:FieldDefinition[];columns:Column[];defaults?:Record<string,any>;filter?:(row:RecordData)=>boolean;canCreate?:boolean;canEdit?:boolean;canDelete?:boolean;renderActions?:(row:RecordData)=>ReactNode;onSubmit?:(values:any,id?:string)=>Promise<any>;children?:ReactNode;};
export function EntityPage({collection,subsection,title,description,fields,columns,defaults={},filter,canCreate,canEdit,canDelete=false,renderActions,onSubmit,children}:EntityProps){
 const {user,propertyId,mutate,remove,notify}=useApp(),allRows=useRecords(collection);const rows=filter?allRows.filter(filter):allRows;
 const [search,setSearch]=useState(''),[edit,setEdit]=useState<RecordData|null|undefined>(),[deleting,setDeleting]=useState<RecordData|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[page,setPage]=useState(1);
 const editable=canEdit??user.role==='landlord',creatable=canCreate??user.role==='landlord';
 const filtered=rows.filter(row=>Object.values(row).some(value=>typeof value==='string'&&value.toLocaleLowerCase('vi').includes(search.toLocaleLowerCase('vi'))));const pages=Math.max(1,Math.ceil(filtered.length/10)),current=Math.min(page,pages);
 async function submit(event:React.FormEvent<HTMLFormElement>){event.preventDefault();setBusy(true);setError('');try{const form=new FormData(event.currentTarget),values:Record<string,any>={...defaults};if(propertyId)values.propertyId=propertyId;for(const field of fields){const val=form.get(field.name);values[field.name]=field.type==='number'?(val===''?0:Number(val)):field.type==='checkbox'?val==='on':val;}if(onSubmit)await onSubmit(values,edit?.id);else await mutate(collection,values,edit?.id);notify(edit?'Đã lưu thay đổi.':'Đã thêm dữ liệu.');setEdit(undefined);}catch(e){setError((e as Error).message);}finally{setBusy(false);}}
 const actionColumn:Column={key:'_actions',label:'Thao tác',className:'actions-cell',render:row=><div className="row-actions" onClick={e=>e.stopPropagation()}>{renderActions?.(row)}{editable&&<button className="icon-button btn-warning" aria-label={`Chỉnh sửa ${row.name||row.code||title}`} onClick={()=>{setError('');setEdit(row);}}><Pencil size={16}/></button>}{canDelete&&<button className="icon-button danger-text" aria-label="Xóa" onClick={()=>setDeleting(row)}><Trash2 size={16}/></button>}</div>};
 return <div className="page-stack"><PageHeader subsection={subsection} title={title} description={description} actions={creatable&&<button className="btn btn-primary" onClick={()=>{setError('');setEdit(null);}}><Plus size={17}/>Thêm mới</button>}/>{children}<section className="card"><div className="table-toolbar"><div className="search-input"><Search size={17}/><input aria-label={`Tìm ${title.toLowerCase()}`} placeholder="Tìm kiếm…" value={search} onChange={e=>{setSearch(e.target.value);setPage(1);}}/></div><span className="muted small">{filtered.length} kết quả</span></div><DataTable rows={filtered.slice((current-1)*10,current*10)} columns={editable||canDelete||renderActions?[...columns,actionColumn]:columns}/>{filtered.length>10&&<div className="pagination"><span>{(current-1)*10+1}–{Math.min(current*10,filtered.length)} / {filtered.length}</span><div className="inline"><button className="icon-button" aria-label="Trang trước" disabled={current<=1} onClick={()=>setPage(current-1)}><ChevronLeft size={18}/></button><span>{current} / {pages}</span><button className="icon-button" aria-label="Trang sau" disabled={current>=pages} onClick={()=>setPage(current+1)}><ChevronRight size={18}/></button></div></div>}</section>
 {edit!==undefined&&<Modal title={edit?'Chỉnh sửa thông tin':'Thêm mới'} wide={fields.length>5} onClose={()=>{if(!busy)setEdit(undefined);}}><form onSubmit={submit} onChange={()=>setError('')}><div className="form-grid">{fields.map(field=>field.renderInput?<div className="field-full" key={field.name}>{field.renderInput(edit,error)}</div>:<Field key={field.name} label={field.label} name={field.name} type={field.type} required={field.required} min={field.min} max={field.max} step={field.step} full={field.full||field.type==='textarea'} hint={field.hint} placeholder={field.placeholder} disabled={field.disabled} defaultValue={field.type==='checkbox'?undefined:edit?.[field.name]??defaults[field.name]??field.defaultValue??''} defaultChecked={field.type==='checkbox'?Boolean(edit?.[field.name]??defaults[field.name]??field.defaultValue):undefined} options={field.options}/>)}</div>{error&&<p role="alert" className="form-error">{error}</p>}<div className="form-actions"><button type="button" className="btn" onClick={()=>setEdit(undefined)} disabled={busy}>Hủy</button><button className="btn btn-success" disabled={busy}>{busy&&<LoaderCircle size={16} className="spin"/>}Lưu thông tin</button></div></form></Modal>}
 {deleting&&<Modal title="Xóa dữ liệu" onClose={()=>setDeleting(null)}><p>Bạn muốn xóa <strong>{deleting.name||deleting.code||'bản ghi này'}</strong>? Dữ liệu đang được sử dụng sẽ không thể xóa.</p><div className="form-actions"><button className="btn" onClick={()=>setDeleting(null)}>Giữ lại</button><button className="btn btn-danger" disabled={busy} onClick={async()=>{setBusy(true);try{await remove(collection,deleting.id);setDeleting(null);notify('Đã xóa dữ liệu.');}catch(e){notify((e as Error).message,'error');}finally{setBusy(false);}}}>Xóa dữ liệu</button></div></Modal>}
 </div>;
}
export function StatCard({label,value,detail,icon,trend}:{label:string;value:ReactNode;detail?:ReactNode;icon?:ReactNode;trend?:string}){return <div className="stat-card"><div className="stat-top"><span>{label}</span>{icon&&<span className="stat-icon">{icon}</span>}</div><div className="stat-value">{value}</div><div className="stat-detail">{trend&&<span className="trend-positive"><ArrowUp size={13}/>{trend}</span>}{detail}</div></div>;}
export function Money({value}:{value:any}){return <span className="money">{money(value)}</span>;}
