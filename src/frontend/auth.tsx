import { useEffect, useState } from 'react';
import { ArrowRight, Building2, ChevronDown, DoorOpen, LoaderCircle, MessageSquare, ReceiptText, ShieldCheck, UserRound } from 'lucide-react';
import { Brand } from './brand-logo';
import { api, ApiError } from './api';
import { InstallHelp } from './install-help';
import { Field } from './ui';

export function Auth({onAuthenticated,onLoginFocus}:{onAuthenticated:()=>Promise<void>;onLoginFocus?:()=>void}){
 const query=new URLSearchParams(location.search),action=query.get('action');
 const token=action==='create-landlord'?new URLSearchParams(location.hash.slice(1)).get('token')||'':query.get('token')||'';
 const [mode,setMode]=useState(action==='create-landlord'?'activate':action==='register-landlord'?'owner':action==='reset'?'forgot':action==='verify'?'verify':'login'),[busy,setBusy]=useState(false),[error,setError]=useState(''),[message,setMessage]=useState(''),[email,setEmail]=useState(''),[password,setPassword]=useState('');
 const [localDemo,setLocalDemo]=useState(false),[mailAvailable,setMailAvailable]=useState(false);
 const [localOutbox,setLocalOutbox]=useState(false);
 const [showDemo,setShowDemo]=useState(false);
 const [signupAvailable,setSignupAvailable]=useState<boolean|null>(null),[role,setRole]=useState('landlord');
 useEffect(()=>{
   const controller=new AbortController();
   api<{database?:string,demoAccounts?:boolean,mailDelivery?:string,mailAvailable?:boolean,landlordSignup?:boolean}>('/health',{signal:controller.signal}).then(health=>{
     if(controller.signal.aborted)return;
     setLocalDemo(health.database==='sqlite');
     setShowDemo(health.database==='sqlite'&&health.demoAccounts!==false);
     setLocalOutbox(health.mailDelivery==='local-outbox');
     setMailAvailable(health.mailAvailable!==false);
     setSignupAvailable(Boolean(health.landlordSignup));
     if(!health.landlordSignup)setMode(current=>current==='owner'?'register':current);
   }).catch(()=>{if(!controller.signal.aborted)setError('Không kiểm tra được kết nối với Trozy. Hãy tải lại trang để thử lại.');});
   return ()=>controller.abort();
 },[]);
 const [recoveryEmail,setRecoveryEmail]=useState(''),[resetToken,setResetToken]=useState('');
 async function submit(e:React.FormEvent<HTMLFormElement>){
  e.preventDefault();setBusy(true);setError('');setMessage('');
  const values=Object.fromEntries(new FormData(e.currentTarget));
  try{
   if(mode==='login'){
    await api('/auth/login',{method:'POST',body:JSON.stringify({email,password})});await onAuthenticated();
   }else if(mode==='owner'){
    const address=String(values.email).trim();
    const result=await api('/auth/landlord-signup',{method:'POST',body:JSON.stringify({email:address})});
    setEmail(address);setMode('requested');setMessage(result.message);
   }else if(mode==='activate'){
    if(values.password!==values.confirmation)throw Error('Hai mật khẩu chưa khớp. Hãy nhập lại.');
    const result=await api('/auth/landlord-activate',{method:'POST',body:JSON.stringify({...values,token})});
    history.replaceState(null,'',location.pathname);
    setEmail(result.email);setPassword('');setMode('login');setMessage('Đã tạo tài khoản chủ trọ. Bạn có thể đăng nhập bằng mật khẩu vừa đặt.');
   }else if(mode==='register'){
    const result=await api('/auth/register',{method:'POST',body:JSON.stringify(values)});setMode('login');setEmail(String(values.email));setMessage(result.message);
   }else if(mode==='resend'){const result=await api('/auth/resend-registration',{method:'POST',body:JSON.stringify(values)});setMessage(result.message);setMode('login');
   }else if(mode==='forgot'){
    const result=await api('/auth/forgot-password',{method:'POST',body:JSON.stringify(values)});setRecoveryEmail(String(values.email));setMode('otp');setMessage(result.message);
   }else if(mode==='otp'){
    const result=await api('/auth/verify-reset-otp',{method:'POST',body:JSON.stringify({email:recoveryEmail,otp:values.otp})});
    setResetToken(result.resetToken);setMode('reset');
   }else if(mode==='reset'){
    await api('/auth/reset-password',{method:'POST',body:JSON.stringify({...values,token:resetToken})});history.replaceState(null,'',location.pathname);setMessage('Đã đặt lại mật khẩu. Bạn có thể đăng nhập.');setMode('login');await onAuthenticated();
   }else{
    const result=await api<{linkStatus?:string}>('/auth/verify-email',{method:'POST',body:JSON.stringify({token})});
    history.replaceState(null,'',location.pathname);
    setMessage(result.linkStatus==='pending'
      ?'Email đã được xác thực. Yêu cầu liên kết đang chờ chủ trọ duyệt. Bạn có thể đăng nhập để xem trạng thái.'
      :result.linkStatus==='expired'
        ?'Email đã được xác thực. Hãy đăng nhập và kiểm tra mã mời với chủ trọ để liên kết hồ sơ.'
        :'Email đã được xác thực. Bạn có thể đăng nhập.');
    setMode('login');await onAuthenticated();
   }
  }catch(reason){
   if(mode==='verify' && reason instanceof ApiError && reason.status===409){
    history.replaceState(null,'',location.pathname);
    setMessage(reason.message);
    setMode('login');
   }else setError((reason as Error).message);
  }finally{setBusy(false);}
 }
 function changeMode(next:string){
   if(busy)return;
   if(location.search)history.replaceState(null,'',location.pathname);
   setResetToken('');setMode(next);setError('');setMessage('');
 }
 const pages:Record<string,[string,string,string]>={
   login:['Mừng bạn trở lại.','Đăng nhập bằng email và mật khẩu của bạn.','Đăng nhập'],
   owner:['Tạo tài khoản chủ trọ',signupAvailable===null?'Đang kiểm tra kết nối…':mailAvailable?'Nhập email để nhận liên kết tạo tài khoản quản lý nhà trọ.':'Trozy đang tạm ngừng gửi thư. Bạn có thể để lại email để nhận liên kết khi dịch vụ hoạt động. Yêu cầu được giữ trong 7 ngày.','Đăng ký bằng email'],
   requested:['Yêu cầu đăng ký chủ trọ',email,''],
   activate:['Hoàn tất tài khoản chủ trọ','Điền thông tin và đặt mật khẩu để bắt đầu quản lý nhà trọ của bạn.','Tạo tài khoản chủ trọ'],
   register:[role==='tenant'?'Tạo tài khoản người thuê':'Tạo tài khoản chủ trọ','Điền thông tin đăng ký và xác thực email để đăng nhập.','Tạo tài khoản'],
   resend:['Gửi lại thư xác thực','Nhập địa chỉ email bạn đã dùng để đăng ký.','Gửi lại thư'],
   forgot:['Quên mật khẩu?','Nhập email đã đăng ký để nhận mã OTP.','Gửi mã OTP'],
   otp:['Nhập mã OTP','Kiểm tra email để lấy mã đặt lại mật khẩu.','Kiểm tra mã OTP'],
   reset:['Đặt mật khẩu mới','Nhập mật khẩu bạn muốn dùng để đăng nhập.','Lưu mật khẩu'],
   verify:['Xác thực email','Nhấn xác thực để xác nhận địa chỉ email của bạn.','Xác thực email'],
 };
 const [title,description,submitLabel]=pages[mode];
 return <div className="auth-layout"><aside className="auth-story"><Brand/><div className="auth-story-main"><h1>Chăm chút tổ ấm.<br/><span>Nhẹ gánh quản lý.</span></h1><p>Từ căn phòng đầu tiên đến cả một khu trọ.<br/>Trozy giúp bạn kết nối mọi việc, mỗi ngày.</p><div className="auth-feature-list"><div><DoorOpen size={22}/><span><b>Phòng trọ, gọn trong tầm tay</b><small>Thông tin phòng, người thuê và hợp đồng.</small></span></div><div><ReceiptText size={22}/><span><b>Rõ ràng từng khoản thu</b><small>Điện nước, hóa đơn và lịch sử thanh toán.</small></span></div><div><MessageSquare size={22}/><span><b>Kết nối mỗi ngày</b><small>Thông báo, hỗ trợ và yêu cầu sửa chữa.</small></span></div></div><p className="auth-audience">Dành cho chủ trọ &amp; người thuê</p></div><div className="auth-story-bottom"><span>© 2026 Trozy · Nhóm 11</span><ShieldCheck size={18}/></div></aside><main className="auth-main"><div className="auth-mobile-brand"><Brand/></div><div className="auth-form-wrap">
  <h2>{title}</h2><p>{description}</p>
  <form key={mode} onFocusCapture={mode==='login'?onLoginFocus:undefined} onSubmit={submit} className="stack">
    {mode==='owner'&&<Field label="Email của chủ trọ" name="email" type="email" autoComplete="email" defaultValue={email} maxLength={254} required/>}
    {(mode==='register'||mode==='activate')&&<>
      {mode==='register'&&<>
        {localDemo
          ?<Field label="Vai trò" name="role" type="select" value={role} onChange={e=>setRole(e.target.value)}><option value="landlord">Chủ trọ</option><option value="tenant">Người thuê</option></Field>
          :<input type="hidden" name="role" value={role}/>}
        <Field label="Email" name="email" type="email" autoComplete="email" maxLength={254} required/>
      </>}
      <Field label="Họ và tên" name="name" autoComplete="name" minLength={2} maxLength={150} required/>
      <Field label="Số điện thoại" name="phone" type="tel" autoComplete="tel" maxLength={30} required/>
      {mode==='register'&&role==='tenant'&&<Field label="Mã mời của chủ trọ" name="inviteCode" hint="Nếu đã có mã mời, nhập mã để liên kết với phòng đang thuê."/>}
      <Field label="Mật khẩu" name="password" type="password" minLength={8} maxLength={128} autoComplete="new-password" required hint="Từ 8 đến 128 ký tự."/>
      {mode==='activate'&&<Field label="Nhập lại mật khẩu" name="confirmation" type="password" autoComplete="new-password" required/>}
      <Field type="checkbox" name="consent" label="Tôi đồng ý xử lý dữ liệu cá nhân cần thiết để đăng ký và sử dụng Trozy." required/>
    </>}
    {mode==='login'&&<>
      <Field label="Email" type="email" value={email} autoComplete="username" required onChange={e=>setEmail(e.target.value)} placeholder="ban@example.com"/>
      <Field label="Mật khẩu" type="password" value={password} autoComplete="current-password" required onChange={e=>setPassword(e.target.value)}/>
      <div className="auth-options"><span><ShieldCheck size={15}/>Phiên đăng nhập được bảo vệ</span>
        {mailAvailable&&<><button type="button" className="text-button" onClick={()=>changeMode('forgot')}>Quên mật khẩu?</button>
        <button type="button" className="text-button" onClick={()=>changeMode('resend')}>Gửi lại thư xác thực</button></>}
      </div>
    </>}
    {(mode==='forgot'||mode==='resend')&&<Field label="Email đã đăng ký" type="email" name="email" defaultValue={email} required autoComplete="email"/>}
    {mode==='otp'&&<><Field label="Mã OTP từ email" autoComplete="one-time-code" inputMode="numeric" name="otp" required/>
      <button type="button" className="text-button" onClick={()=>changeMode('forgot')}>Yêu cầu mã mới</button></>}
    {mode==='reset'&&<><Field label="Mật khẩu mới" autoComplete="new-password" type="password" name="password" minLength={8} maxLength={128} required/><Field label="Nhập lại mật khẩu mới" type="password" autoComplete="new-password" name="confirmation" required/></>}
    {localOutbox&&['register','resend','forgot','otp'].includes(mode)&&<p className="field-hint">Bản cục bộ lưu thư xác thực và mã OTP vào hộp thư phát triển của Trozy.</p>}
    {error&&<p className="form-error" role="alert">{error}</p>}
    {message&&<p className="form-success" role="status">{message}</p>}
    {submitLabel&&<button className="btn btn-primary auth-submit" disabled={busy||(mode==='owner'&&signupAvailable===null)}>
      {busy&&<LoaderCircle size={18} className="spin"/>}{submitLabel}<ArrowRight size={18}/>
    </button>}
  </form>
  <div className="auth-switch">
    {mode==='login'?<>
      <a className="text-button" href="?action=register-landlord">Tạo tài khoản chủ trọ</a>
      {mailAvailable&&<p><button type="button" className="text-button" onClick={()=>{setRole('tenant');changeMode('register');}}>Đăng ký tài khoản người thuê</button></p>}
    </>:<>
      {(mode==='requested'||mode==='activate'&&error)&&<p><a className="text-button" href="?action=register-landlord">Yêu cầu liên kết mới</a></p>}
      <button type="button" className="text-button" onClick={()=>changeMode('login')}>Quay lại đăng nhập</button>
    </>}
  </div>
  {mode==='login'&&<InstallHelp/>}
  {mode==='login'&&showDemo&&<div className="demo-accounts"><div className="demo-divider"><span>KHÁM PHÁ BẰNG TÀI KHOẢN MẪU</span></div><div className="grid-2"><button className="demo-account" onClick={()=>{setEmail('chu@trozy.vn');setPassword('Trozy@2026');setError('');}}><Building2 size={19}/><div><b>Chủ trọ</b><small>Quản lý & vận hành</small></div><ChevronDown size={15}/></button><button className="demo-account" onClick={()=>{setEmail('thue@trozy.vn');setPassword('Trozy@2026');setError('');}}><UserRound size={19}/><div><b>Người thuê</b><small>Cổng thông tin riêng</small></div><ChevronDown size={15}/></button></div><p className="demo-note">Dữ liệu minh họa · Chọn vai trò để điền thông tin đăng nhập</p></div>}</div><p className="auth-footer">Không gian của bạn, được chăm chút mỗi ngày.</p></main></div>;
}
