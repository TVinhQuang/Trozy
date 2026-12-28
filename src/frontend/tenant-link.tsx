import {useEffect,useState,type FormEvent} from 'react';
import {api,date} from './api';
import {useApp} from './context';
import {Field} from './ui';
import {pollWhileVisible} from './tenant-updates';

type LinkStatus='pending'|'approved'|'rejected'|'expired';
export type TenantLinkRequest={id:string;tenantId:string;profileEmail:string;requestedEmail:string};
export const linkRequestsPath='/auth/tenant-link-requests';
export const linkStatusText:Record<LinkStatus,string>={
  pending:'Đang chờ chủ trọ duyệt liên kết.',
  approved:'Tài khoản đã liên kết với hồ sơ thuê.',
  rejected:'Chủ trọ đã từ chối yêu cầu. Hãy xin mã mời mới để gửi lại.',
  expired:'Yêu cầu liên kết đã hết hiệu lực. Hãy kiểm tra mã mời với chủ trọ và gửi lại.'
};

type Stay={id:string;landlordName:string;propertyName:string;roomCode:string;startDate:string;endDate:string};
/** Places this account has finished renting. Only names and dates remain. */
export function PastStays() {
  const {user}=useApp();
  const [stays,setStays]=useState<Stay[]>([]);
  const [error,setError]=useState('');
  useEffect(()=>{
    const request=new AbortController();
    api<{stays?:Stay[]}>(linkRequestsPath,{signal:request.signal}).then(
      result=>{setStays(result.stays??[]);setError('');},
      failure=>{if(!request.signal.aborted)setError((failure as Error).message);});
    return ()=>request.abort();
  },[user.id,user.tenantId]);
  if(!stays.length&&!error)return null;
  return <section className="card">
    <div className="card-header"><h2>Nơi từng ở</h2></div>
    <div className="card-body stack">
      {error?<p className="form-error" role="alert">Chưa tải được nơi từng ở. {error}</p>
        :<><ul className="stack">{stays.map(stay=><li key={stay.id}><strong>{stay.propertyName}{stay.roomCode&&` · Phòng ${stay.roomCode}`}</strong><div className="muted">Chủ trọ {stay.landlordName} · {date(stay.startDate)} – {date(stay.endDate)}</div></li>)}</ul>
        <p className="muted">Tài khoản đã tách khỏi các nơi ở này. Cần chứng từ cũ, hãy liên hệ chủ trọ.</p></>}
    </div>
  </section>;
}

export function TenantLinkAccount() {
  const {user,refresh,notify}=useApp();
  const [status,setStatus]=useState<LinkStatus|null>(null);
  const [error,setError]=useState('');
  const [connectionError,setConnectionError]=useState('');
  const [busy,setBusy]=useState(false);
  const linked=Boolean(user.tenantId);

  useEffect(()=>{
    if(linked||busy)return;
    return pollWhileVisible(async signal=>{
      try{
        const result=await api<{status:LinkStatus|null}>(linkRequestsPath,{signal});
        if(signal.aborted)return;
        setConnectionError('');
        if(result.status==='approved')await refresh(signal);
        else setStatus(result.status);
      }catch(failure){if(!signal.aborted)setConnectionError((failure as Error).message);}
    },status==='pending'?3000:30000);
  },[user.id,linked,busy,status,refresh]);

  async function submit(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    const input=Object.fromEntries(new FormData(event.currentTarget));
    setBusy(true);
    setError('');
    try{
      const result=await api<{status:'pending'|'linked'}>('/auth/link-tenant',{method:'POST',body:JSON.stringify(input)});
      if(result.status==='pending')setStatus('pending');
      else {await refresh();notify(linkStatusText.approved);}
    }catch(failure){setError((failure as Error).message);}
    finally{setBusy(false);}
  }

  const message=linked?linkStatusText.approved:status&&linkStatusText[status];
  return <section className="card">
    <div className="card-header"><h2>Liên kết hồ sơ thuê</h2></div>
    <div className="card-body stack">
      {message&&<p role="status">{message}</p>}
      {!linked&&status!=='pending'&&status!=='approved'&&<form className="stack" onSubmit={submit}>
        <Field label="Mã mời của chủ trọ" name="inviteCode" required/>
        <div><button className="btn btn-primary" disabled={busy}>{busy?'Đang gửi…':'Liên kết hồ sơ thuê'}</button></div>
      </form>}
      {(error||connectionError)&&<p className="form-error" role="alert">{error||connectionError}</p>}
    </div>
  </section>;
}
