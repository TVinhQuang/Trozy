import { useDuplicateReview } from './duplicate-review';
import { Fragment, lazy, Suspense, useTransition, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Bell, Building2, Check, LifeBuoy, LoaderCircle, LogOut, Menu, PanelLeftClose, PanelLeftOpen, Plus, Search, Sparkles, X } from 'lucide-react';
import { Brand, BrandLogo } from './brand-logo';
import { AccountMenu } from './account-menu';
import { api, ApiError, getBootstrap } from './api';
import { InstallWelcome } from './install-help';
import { AppContext, type AppContextType } from './context';
import { collections, type Bootstrap, type PageId } from './types';
const loadDashboard=()=>import('./pages/Dashboard');
const Dashboard=lazy(()=>loadDashboard().then(m=>({default:m.Dashboard})));
const CorePages = lazy(()=>import('./pages/Core').then(m=>({default:m.CorePages})));
const TenancyPages = lazy(()=>import('./pages/Tenancy').then(m=>({default:m.TenancyPages})));
const OperationsPages = lazy(()=>import('./pages/Operations').then(m=>({default:m.OperationsPages})));
const AssistantPage = lazy(()=>import('./pages/Assistant').then(m=>({default:m.AssistantPage})));
import { Modal } from './ui';
import { PastStays, TenantLinkAccount } from './tenant-link';
import { useTenantUpdates } from './tenant-updates';
import { useMeterOwnerUpdates } from './meter-owner-updates';
import { LiveNotices, noticePage } from './live-notices';
import { useWorkspaceShell } from './workspace-shell';
import { allNav } from './navigation';
import { QuickNavigation, SecondaryNavigation } from './workspace-navigation';
import { useScrollNavigation } from './use-scroll-navigation';
import { emptyWorkspaceId, PropertyWorkspacePicker, usePropertyWorkspace } from './property-workspace';
import { PropertyManager } from './property-manager';
import { Auth } from './auth';

function initialPage():PageId {const hash=location.hash.slice(1);return allNav.some(i=>i.id===hash)||hash==='profile'?hash as PageId:'dashboard';}

const aliases:Partial<Record<PageId,string>>={
 payments:'thu tien ghi thu chuyen khoan tra tien',invoices:'cong no tien phong thanh toan',readings:'dien nuoc chi so cong to chup anh',issues:'sua chua bao hong',tickets:'tro giup',tenants:'khach thue',assistant:'hoi trozy'
};
function normalize(value:string){return value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/đ/g,'d').replace(/[^a-z0-9]+/g,' ').trim();}

export default function App({initial}:{initial?:Promise<Bootstrap>}={}){
 const [stale,setStale]=useState(false),[saved,setSaved]=useState(false);
 const [target,setTarget]=useState<{page:PageId;id?:string;question?:string;visit:number}|null>(null);
 const markStale=useCallback(()=>setStale(true),[]);
 const [bootstrap,setBootstrap]=useState<Bootstrap|null>(null),[loading,setLoading]=useState(true),[loadError,setLoadError]=useState(''),[page,setPage]=useState<PageId>(initialPage),[toast,setToast]=useState<{message:string;kind:'success'|'error'}|null>(null),[logout,setLogout]=useState(false),[logoutAll,setLogoutAll]=useState(false),[search,setSearch]=useState(''),[searchOpen,setSearchOpen]=useState(false);
 const [rulesNotice,setRulesNotice]=useState<{userId:string;propertyId:string;name:string}|null>(null);
 const [sendingRules,setSendingRules]=useState(false);
 const [propertyManager,setPropertyManager]=useState<'list'|'create'|null>(null),[requestedProperty,setRequestedProperty]=useState<{userId:string;id:string}|null>(null);
 const {propertyId,setPropertyId}=usePropertyWorkspace(bootstrap?.user.id,bootstrap?.data.properties||[]);
 const [accountMenuOpen,setAccountMenuOpen]=useState(false);
 const {compact,narrow,mobile,setMobile,toggleCompact,sidebarRef,menuRef,searchRef}=useWorkspaceShell();
 const [chromeFocused,setChromeFocused]=useState(false),[quickMenuOpen,setQuickMenuOpen]=useState(false),[propertyMenuOpen,setPropertyMenuOpen]=useState(false);
 const chromeKeyboard=useRef(false);
 const searchNavigationFrame=useRef<number|undefined>(undefined);
 const toastTimer=useRef<ReturnType<typeof setTimeout>|undefined>(undefined);
 const notify=useCallback((message:string,kind:'success'|'error'='success')=>{clearTimeout(toastTimer.current);setToast({message,kind});toastTimer.current=setTimeout(()=>setToast(null),5000);},[]);
 const refreshSequence=useRef(0),interactiveRefresh=useRef<Promise<Bootstrap>|null>(null);
 const refresh=useCallback(async(signal?:AbortSignal,first?:Promise<Bootstrap>)=>{
   // An abortable background poll must never supersede a user-initiated refresh.
   while(signal&&interactiveRefresh.current){
     await interactiveRefresh.current.catch(()=>{});
     if(signal.aborted)return;
   }
   const sequence=++refreshSequence.current;
   const request=first??getBootstrap(signal);
   if(!signal)interactiveRefresh.current=request;
   try{
     const next=await request;
     if(signal?.aborted||sequence!==refreshSequence.current)return;
     for(const key of collections)next.data[key]??=[];
     setBootstrap(next);setLoadError('');setStale(navigator.onLine===false);setSaved(false);
   }catch(e){
     if(signal?.aborted||sequence!==refreshSequence.current)return;
     if(!(e instanceof ApiError&&e.status===401)){setStale(true);throw e;}
     setBootstrap(null);
     setLoadError('');
   }finally{if(interactiveRefresh.current===request)interactiveRefresh.current=null;}
 },[]);
 const refreshAfterWrite=useCallback(async()=>{
   try{await refresh();}catch{setSaved(true);}
 },[refresh]);
 const retry=useCallback(()=>{void refresh().catch(markStale);},[refresh,markStale]);
 useEffect(()=>{
   if(!bootstrap)return;
   window.addEventListener('offline',markStale);
   window.addEventListener('online',retry);
   const timer=stale?window.setInterval(()=>{if(navigator.onLine&&document.visibilityState==='visible')retry();},8000):undefined;
   return ()=>{window.removeEventListener('offline',markStale);window.removeEventListener('online',retry);window.clearInterval(timer);};
 },[!!bootstrap,stale,markStale,retry]);
 useMeterOwnerUpdates(bootstrap?.user||null,refresh,page==='contracts',bootstrap?.revision,markStale);
 useTenantUpdates(bootstrap?.user.id,bootstrap?.user.role==='tenant'?bootstrap.user.tenantId:undefined,refresh,bootstrap?.revision,markStale);
 useEffect(()=>{refresh(undefined,initial).catch(e=>setLoadError(e.message)).finally(()=>setLoading(false));return()=>{clearTimeout(toastTimer.current);if(searchNavigationFrame.current!==undefined)window.cancelAnimationFrame(searchNavigationFrame.current);};},[refresh]);
 const [switching,startTransition]=useTransition();
 const navigate=useCallback((next:PageId,id?:string,question?:string)=>{
   startTransition(()=>{
   setTarget(old=>id||question?{page:next,id,question,visit:(old?.visit||0)+1}:null);
   setPage(next);
   });
   location.hash=next;setMobile(false);setSearchOpen(false);setAccountMenuOpen(false);window.scrollTo(0,0);},[]);
 useEffect(()=>{const listener=()=>{
   const next=initialPage();
   startTransition(()=>{setPage(next);setTarget(prev=>prev?.page===next?prev:null);});
   setAccountMenuOpen(false);
 };window.addEventListener('hashchange',listener);return()=>window.removeEventListener('hashchange',listener);},[]);
 const allowed=allNav.filter(item=>bootstrap?.user.role==='landlord'||item.tenant);
 const safePage=page==='profile'||allowed.some(i=>i.id===page)?page:'dashboard';
 const {hidden:chromeHidden,reveal:revealChrome}=useScrollNavigation({locked:mobile||searchOpen||logout||chromeFocused||quickMenuOpen||accountMenuOpen||propertyMenuOpen||!!propertyManager,resetKey:`${safePage}:${propertyId}:${bootstrap?.user.id||'guest'}`});
 function chooseSearchPage(next:PageId,id?:string){
  (document.activeElement as HTMLElement|null)?.blur();
  setChromeFocused(false);navigate(next,id);setSearch('');
  if(searchNavigationFrame.current!==undefined)window.cancelAnimationFrame(searchNavigationFrame.current);
  searchNavigationFrame.current=window.requestAnimationFrame(()=>{searchNavigationFrame.current=undefined;document.getElementById('main-content')?.focus();});
 }
 useEffect(()=>{
  if(!requestedProperty)return;
  if(!bootstrap||requestedProperty.userId!==bootstrap.user.id){setRequestedProperty(null);return;}
  if(bootstrap.data.properties.some(property=>property.id===requestedProperty.id&&!property.archived)){
   setPropertyId(requestedProperty.id);setRequestedProperty(null);navigate('dashboard');
  }
 },[bootstrap,requestedProperty,setPropertyId,navigate]);
 useEffect(()=>{setTarget(null);setSearch('');setSearchOpen(false);},[bootstrap?.user.id,propertyId]);
 useEffect(()=>{setPropertyManager(null);setRequestedProperty(null);},[bootstrap?.user.id]);
 function openLogout(){
  setMobile(false);
  setLogoutAll(false);
  setLogout(true);
 }
 function closePropertyManager(){
  setPropertyManager(null);
  if(searchNavigationFrame.current!==undefined)window.cancelAnimationFrame(searchNavigationFrame.current);
  searchNavigationFrame.current=window.requestAnimationFrame(()=>{searchNavigationFrame.current=undefined;(document.querySelector<HTMLElement>('.workspace-add')||document.querySelector<HTMLElement>('.workspace-selector'))?.focus();});
 }
 const linkedResidence=bootstrap?.user.role==='tenant' ? bootstrap.data.tenants.find(t=>t.id===bootstrap.user.tenantId) : undefined;
 const formerTenant=linkedResidence?.status==='left';
 const historyPage=formerTenant&&['invoices','payments','contracts','documents','deposits','handovers'].includes(safePage);
 const linkedTickets=safePage==='tickets'&&bootstrap?.user.role==='tenant'&&!!bootstrap.user.tenantId;
 const recordProperty=(historyPage||linkedTickets)&&propertyId===emptyWorkspaceId?'':propertyId;
 const recordId=target?.page===safePage?target.id:undefined;
 const {submit,dialog:duplicateDialog}=useDuplicateReview(JSON.stringify([bootstrap?.user.id,recordProperty,safePage]));
 const ctx=useMemo<AppContextType|null>(()=>bootstrap?{bootstrap,recordId,stale,refreshAfterWrite,user:bootstrap.user,data:bootstrap.data,propertyId:recordProperty,setPropertyId,page:safePage,navigate,refresh,notify,mutate:async(collection,values,id)=>{
   const previous=collection==='properties'&&id?bootstrap.data.properties.find(p=>p.id===id):undefined;
   const result=await submit(`/${collection}${id?`/${encodeURIComponent(id)}`:''}`,id?'PATCH':'POST',values);await refreshAfterWrite();
   if(previous&&typeof values.rules==='string'&&values.rules.trim()!==(previous.rules||'').trim())setRulesNotice({userId:bootstrap.user.id,propertyId:previous.id,name:values.name||previous.name});
   return result;},remove:async(collection,id,expectedVersion)=>{await api(`/${collection}/${encodeURIComponent(id)}`,{method:'DELETE',body:expectedVersion===undefined?undefined:JSON.stringify({expectedVersion})});await refreshAfterWrite();},action:async(name,values)=>{const result=await submit(`/actions/${name}`,'POST',values);await refreshAfterWrite();return result;}}:null,[submit,bootstrap,recordId,stale,refreshAfterWrite,recordProperty,setPropertyId,safePage,navigate,refresh,notify]);
 if(loading)return <div className="app-loading"><BrandLogo/><LoaderCircle className="spin"/><p>Đang chuẩn bị không gian của bạn…</p></div>;
 if(loadError)return <div className="app-loading"><LifeBuoy size={38}/><h2>Chưa kết nối được máy chủ</h2><p>{loadError}</p><button className="btn btn-warning" onClick={()=>{setLoading(true);refresh().catch(e=>setLoadError(e.message)).finally(()=>setLoading(false));}}>Thử kết nối lại</button></div>;
 if(!bootstrap||!ctx||(new URLSearchParams(location.search).has('token')&&['reset','verify'].includes(new URLSearchParams(location.search).get('action')||'')))return <Auth onLoginFocus={()=>{void loadDashboard().catch(()=>{});}} onAuthenticated={async()=>{await refresh();navigate('dashboard');}}/>;
 const user=bootstrap.user,unread=bootstrap.data.notifications.filter(n=>(!n.propertyId||n.propertyId===propertyId)&&!n.readBy?.includes(user.id)).length,issues=bootstrap.data.issues.filter(issue=>issue.status==='new'&&(!issue.propertyId||issue.propertyId===propertyId)).length;
 const query=normalize(search);
 const results:Array<(typeof allowed)[number]&{recordId?:string}>=allowed.filter(item=>normalize(item.label+' '+(aliases[item.id]||'')).includes(query));
 if(searchOpen&&query){
   for(const id of ['rooms','tenants','invoices'] as const){
     const pageItem=allowed.find(item=>item.id===id);
     if(!pageItem)continue;
     for(const row of bootstrap.data[id]){
       if(row.propertyId!==propertyId||row.status==='archived')continue;
       const label=id==='rooms'?'Phòng '+row.code:id==='tenants'?row.name:'Hóa đơn '+row.id;
       if(label&&normalize(label).includes(query))results.push({...pageItem,label,recordId:row.id});
       if(results.length>=8)break;
     }
   }
 }
 return <AppContext.Provider value={ctx}>
  <div className={`app-shell ${compact?'sidebar-compact':''}`} onKeyDownCapture={()=>{chromeKeyboard.current=true;}} onPointerDownCapture={()=>{chromeKeyboard.current=false;setChromeFocused(false);}}>
    <a className="skip-link" href="#main-content" onClick={event=>{event.preventDefault();document.getElementById('main-content')?.focus();}}>Đến nội dung chính</a>
    {mobile&&<button className="sidebar-overlay" onClick={()=>setMobile(false)} aria-label="Đóng menu"/>}
    <aside id="workspace-navigation" ref={sidebarRef} className={`sidebar ${mobile?'mobile-open':''}`} role={narrow&&mobile?'dialog':undefined} aria-modal={narrow&&mobile?true:undefined} aria-label="Menu Trozy" aria-hidden={narrow&&!mobile?true:undefined} inert={narrow&&!mobile}>
      <div className="sidebar-brand"><Brand onNavigate={()=>navigate('dashboard')}/><button className="icon-button sidebar-close" onClick={()=>setMobile(false)} aria-label="Đóng menu"><X size={19}/></button></div>
      <SecondaryNavigation role={user.role} page={safePage} navigate={navigate} compact={compact} onExpand={toggleCompact} unread={unread} issues={issues}/>
      <div className="sidebar-footer">
        {narrow&&<button className="nav-link" onClick={openLogout}><LogOut size={18}/><span>Đăng xuất</span></button>}
        <button className="help-link" title={user.role==='landlord'?'Mở Trợ lý Trozy':'Mở yêu cầu hỗ trợ'} onClick={()=>navigate(user.role==='landlord'?'assistant':'tickets')}><span className="help-icon">{user.role==='landlord'?<Sparkles size={19}/>:<LifeBuoy size={19}/>}</span><span><b>Cần một chút hỗ trợ?</b>{' '}<small>{user.role==='landlord'?'Trao đổi với Trợ lý Trozy':'Gửi yêu cầu đến chủ trọ'}</small></span><ArrowRight size={16}/></button>
        <div className="sidebar-bottom"><button className="icon-button" aria-label={compact?'Mở rộng thanh bên':'Thu gọn thanh bên'} onClick={toggleCompact} aria-pressed={compact}>{compact?<PanelLeftOpen size={19}/>:<PanelLeftClose size={19}/>}<span>{compact?'Mở rộng':'Thu gọn menu'}</span></button></div>
      </div>
    </aside>
    <div className="main-shell" inert={mobile&&narrow}>
      <div className={`workspace-chrome ${chromeHidden?'chrome-hidden':''}`} onFocusCapture={()=>{revealChrome();if(chromeKeyboard.current)setChromeFocused(true);}} onKeyDownCapture={()=>setChromeFocused(true)} onBlurCapture={event=>{if(!event.currentTarget.contains(event.relatedTarget as Node|null))setChromeFocused(false);}}>
        <header className="topbar">
          <div className="topbar-left">
            <button ref={menuRef} className="icon-button mobile-menu" aria-label="Mở menu" aria-controls="workspace-navigation" aria-expanded={mobile} onClick={()=>setMobile(true)}><Menu size={22}/></button>
            <button className="icon-button desktop-sidebar-toggle" aria-label={compact?'Mở rộng thanh bên':'Thu gọn thanh bên'} aria-controls="workspace-navigation" aria-expanded={!compact} onClick={toggleCompact}>{compact?<PanelLeftOpen size={20}/>:<PanelLeftClose size={20}/>}</button>
            <div className="workspace-controls">
              {propertyId===emptyWorkspaceId && linkedResidence?.residencePropertyName
                ? <a href="#profile" className="workspace-selector linked-residence" onClick={event=>{event.preventDefault();chooseSearchPage('profile');}}>
                    <Building2 size={21} aria-hidden="true"/>
                    <span className="workspace-selector-copy">
                      <span>{formerTenant?'Cơ sở đã thuê':'Không gian của bạn'}</span>
                      <b className="workspace-selected-value">{linkedResidence.residencePropertyName}</b>
                    </span>
                  </a>
                : <PropertyWorkspacePicker properties={bootstrap.data.properties} propertyId={propertyId} onChange={setPropertyId} role={user.role} onOpenChange={setPropertyMenuOpen} onManage={()=>setPropertyManager('list')} onCreate={()=>setPropertyManager('create')}/>}
              {user.role==='landlord'&&<button className="icon-button workspace-add" aria-label="Thêm cơ sở" title="Thêm cơ sở" onClick={()=>setPropertyManager('create')}><Plus size={20}/></button>}
            </div>
            <span className="workspace-page-context"><small>{stale?'Chưa đồng bộ':<><span className="live-dot"/>Dữ liệu đã kết nối</>}</small></span>
          </div>
          <div className="topbar-right">
            <div className="global-search" onFocus={()=>setSearchOpen(true)} onBlur={event=>{if(!event.currentTarget.contains(event.relatedTarget as Node|null))setSearchOpen(false);}} onKeyDown={event=>{if(event.key==='Enter'&&event.target===searchRef.current&&results.length){event.preventDefault();chooseSearchPage(results[0].id,results[0].recordId);}if(event.key==='Escape'){setSearchOpen(false);(document.activeElement as HTMLElement|null)?.blur();}}}><Search size={17}/><input ref={searchRef} placeholder="Tìm trang, tác vụ…" aria-label="Tìm trang trong Trozy" value={search} onChange={event=>{setSearch(event.target.value);setSearchOpen(true);}}/><kbd>/</kbd>
              {searchOpen&&<div className="search-results" role="region" aria-label="Kết quả tìm trang">{!results.length&&<p className="search-empty">Chưa tìm thấy kết quả. Thử từ khóa khác.</p>}{results.slice(0,8).map(item=><button key={item.id+'-'+(item.recordId||'')} onMouseDown={event=>event.preventDefault()} onClick={()=>chooseSearchPage(item.id,item.recordId)}><item.icon size={16}/>{item.label}<ArrowRight size={14}/></button>)}</div>}
            </div>
            <button className="icon-button notification-button" aria-label={`${unread} thông báo chưa đọc`} onClick={()=>navigate('notifications')}><Bell size={20}/>{unread>0&&<i/>}</button>
            <div className="topbar-divider"/>
            <AccountMenu user={user} open={accountMenuOpen} onOpenChange={setAccountMenuOpen} onProfile={()=>chooseSearchPage('profile')} onLogout={openLogout}/>
          </div>
        </header>
        <QuickNavigation role={user.role} page={safePage} navigate={chooseSearchPage} unread={unread} issues={issues} resetKey={`${safePage}:${propertyId}:${user.id}`} onOpenChange={setQuickMenuOpen}/>
      </div>
      <main id="main-content" tabIndex={-1} className="main-content" aria-busy={switching}>
        {stale&&<div className="sync-alert" role="alert"><span>{saved?'Đã lưu thay đổi. Chưa tải được dữ liệu mới, bạn không cần gửi lại.':'Chưa đồng bộ được với máy chủ. Dữ liệu hiển thị có thể đã cũ.'}</span><button className="btn btn-sm" onClick={retry}>Tải lại</button></div>}
        {recordId&&target?.question&&<button className="btn btn-sm" onClick={()=>navigate('assistant',undefined,target.question)}>← Quay lại câu hỏi</button>}
        {propertyId===emptyWorkspaceId&&!historyPage&&!linkedTickets&&!['properties','profile','settings','assistant'].includes(safePage) ? (
          user.role==='landlord' ? <section className="card"><div className="card-body stack"><h1>Chưa có cơ sở đang hoạt động</h1><p>Thêm cơ sở hoặc kiểm tra các cơ sở đã lưu trữ để bắt đầu quản lý.</p><button className="btn btn-primary" onClick={()=>navigate('properties')}>Quản lý cơ sở</button></div></section>
          : formerTenant ? <section className="card"><div className="card-body stack"><h1>Lịch sử thuê phòng</h1><p>Bạn đã trả phòng. Bạn vẫn có thể tra cứu chứng từ của kỳ thuê đã kết thúc.</p><p>Khi không còn khoản cần xử lý, Trozy sẽ tách tài khoản khỏi nơi ở này. Hãy tải chứng từ cần giữ.</p><div className="form-actions"><button className="btn btn-primary" onClick={()=>navigate('invoices')}>Xem hóa đơn</button><button className="btn" onClick={()=>navigate('documents')}>Xem tài liệu</button></div></div></section>
          : !user.tenantId ? <div className="page-stack"><h1>Liên kết phòng đang thuê</h1><p>Nhập mã mời do chủ trọ cung cấp để liên kết tài khoản với phòng của bạn.</p><TenantLinkAccount/><PastStays/></div>
          : <section className="card"><div className="card-body stack"><h1>Chưa có phòng đang thuê</h1><p>Tài khoản đã liên kết hồ sơ. Bạn có thể xem thông tin chủ trọ đã ghi trước khi nhận phòng.</p><div><button className="btn" onClick={()=>navigate('profile')}>Xem hồ sơ thuê của tôi</button></div></div></section>
        ) : <Suspense fallback={<p className="page-loading" role="status">Đang mở trang…</p>}>
          <Fragment key={`${safePage}-${propertyId}-${target?.visit||0}`}>
          {safePage==='dashboard'?<Dashboard/>:safePage==='assistant'?<AssistantPage returnQuestion={target?.question}/>:
           ['properties','tenants','contracts','services','deposits','transactions','handovers','vehicles','amenities'].includes(safePage)?<TenancyPages page={safePage}/>:
           ['rooms','readings','invoices','payments','reports','profile'].includes(safePage)?<CorePages page={safePage} onLogout={openLogout}/>:<OperationsPages page={safePage}/>}
          </Fragment>
        </Suspense>}
      </main>
      <footer className="app-footer"><InstallWelcome key={user.id} userId={user.id}/><span>© 2026 Trozy. Chăm chút không gian sống.</span></footer>
    </div>
    {safePage!=='assistant'&&<button inert={mobile&&narrow} className="assistant-fab" onClick={()=>navigate('assistant')}><Sparkles size={18}/>Hỏi Trozy</button>}
    <LiveNotices key={user.id+':'+(user.tenantId||'')} user={user} notices={bootstrap.data.notifications} onOpen={row=>{if(user.role==='landlord'&&row.propertyId)setPropertyId(row.propertyId);navigate(...noticePage(row));}}/>
    {toast&&<div className={`toast toast-${toast.kind}`} role={toast.kind==='error'?'alert':'status'}><span>{toast.kind==='success'?<Check size={18}/>:<X size={18}/>}</span><p>{toast.message}</p><button className="icon-button" onClick={()=>setToast(null)} aria-label="Đóng thông báo"><X size={15}/></button></div>}

    {propertyManager&&user.role==='landlord'&&<PropertyManager mode={propertyManager} onClose={closePropertyManager} onSelect={id=>setRequestedProperty({userId:user.id,id})}/>}
    {rulesNotice?.userId===user.id&&<Modal title="Thông báo nội quy mới cho người thuê?" onClose={()=>{if(!sendingRules)setRulesNotice(null);}}>
      <p>Nội quy của {rulesNotice.name} đã được lưu. Bạn muốn thông báo cho người thuê đang ở cơ sở này?</p>
      <div className="form-actions"><button className="btn" disabled={sendingRules} onClick={()=>setRulesNotice(null)}>Để sau</button>
      <button className="btn btn-primary" disabled={sendingRules} onClick={async()=>{
        setSendingRules(true);
        try{await ctx.action('notification-send',{propertyId:rulesNotice.propertyId,scope:'all',kind:'general',title:'Nội quy nhà trọ đã cập nhật',body:'Chủ trọ đã cập nhật nội quy của '+rulesNotice.name+'. Vui lòng xem nội quy mới trong cổng người thuê.'});setRulesNotice(null);notify('Đã gửi thông báo nội quy.');}
        catch(error){notify((error as Error).message,'error');}finally{setSendingRules(false);}
      }}>Gửi thông báo</button></div></Modal>}
    {duplicateDialog}
    {logout&&<Modal title="Đăng xuất khỏi Trozy?" onClose={()=>setLogout(false)}><label className="inline"><input type="checkbox" checked={logoutAll} onChange={e=>setLogoutAll(e.target.checked)}/>Đăng xuất trên tất cả thiết bị</label><div className="form-actions"><button className="btn" onClick={()=>setLogout(false)}>Ở lại</button><button className="btn btn-danger" onClick={async()=>{try{await api('/auth/logout',{method:'POST',body:JSON.stringify({allDevices:logoutAll})});refreshSequence.current++;setBootstrap(null);setLogout(false);}catch(error){notify((error as Error).message,'error');}}}>Đăng xuất</button></div></Modal>}
  </div>
 </AppContext.Provider>;
}
