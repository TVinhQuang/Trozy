import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Bell, Building2, Check, LifeBuoy, LoaderCircle, LogOut, Menu, PanelLeftClose, PanelLeftOpen, Plus, Search, Sparkles, X } from 'lucide-react';
import { Brand, BrandLogo } from './brand-logo';
import { AccountMenu } from './account-menu';
import { api, ApiError } from './api';
import { InstallWelcome } from './install-help';
import { AppContext, type AppContextType } from './context';
import { collections, type Bootstrap, type PageId } from './types';
import { CorePages } from './pages/Core';
import { TenancyPages } from './pages/Tenancy';
import { OperationsPages } from './pages/Operations';
import { AssistantPage } from './pages/Assistant';
import { Modal } from './ui';
import { TenantLinkAccount } from './tenant-link';
import { useTenantUpdates } from './tenant-updates';
import { useMeterOwnerUpdates } from './meter-owner-updates';
import { useWorkspaceShell } from './workspace-shell';
import { allNav } from './navigation';
import { QuickNavigation, SecondaryNavigation } from './workspace-navigation';
import { useScrollNavigation } from './use-scroll-navigation';
import { emptyWorkspaceId, PropertyWorkspacePicker, usePropertyWorkspace } from './property-workspace';
import { PropertyManager } from './property-manager';
import { Auth } from './auth';

function initialPage():PageId {const hash=location.hash.slice(1);return allNav.some(i=>i.id===hash)||hash==='profile'?hash as PageId:'dashboard';}

export default function App(){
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
 const refreshSequence=useRef(0);
 const refresh=useCallback(async(signal?:AbortSignal)=>{
   const sequence=++refreshSequence.current;
   try{
     const next=await api<Bootstrap>('/bootstrap',{signal});
     if(signal?.aborted||sequence!==refreshSequence.current)return;
     for(const key of collections)next.data[key]??=[];
     setBootstrap(next);setLoadError('');
   }catch(e){
     if(signal?.aborted||sequence!==refreshSequence.current)return;
     if(!(e instanceof ApiError&&e.status===401))throw e;
     setBootstrap(null);
     setLoadError('');
   }
 },[]);
 useMeterOwnerUpdates(bootstrap?.user||null,refresh,page==='contracts');
 useTenantUpdates(bootstrap?.user.id,bootstrap?.user.role==='tenant'?bootstrap.user.tenantId:undefined,refresh);
 useEffect(()=>{refresh().catch(e=>setLoadError(e.message)).finally(()=>setLoading(false));return()=>{clearTimeout(toastTimer.current);if(searchNavigationFrame.current!==undefined)window.cancelAnimationFrame(searchNavigationFrame.current);};},[refresh]);
 const navigate=useCallback((next:PageId)=>{setPage(next);location.hash=next;setMobile(false);setSearchOpen(false);setAccountMenuOpen(false);window.scrollTo(0,0);},[]);
 useEffect(()=>{const listener=()=>{setPage(initialPage());setAccountMenuOpen(false);};window.addEventListener('hashchange',listener);return()=>window.removeEventListener('hashchange',listener);},[]);
 const allowed=allNav.filter(item=>bootstrap?.user.role==='landlord'||item.tenant);
 const safePage=page==='profile'||allowed.some(i=>i.id===page)?page:'dashboard';
 const {hidden:chromeHidden,reveal:revealChrome}=useScrollNavigation({locked:mobile||searchOpen||logout||chromeFocused||quickMenuOpen||accountMenuOpen||propertyMenuOpen||!!propertyManager,resetKey:`${safePage}:${propertyId}:${bootstrap?.user.id||'guest'}`});
 function chooseSearchPage(next:PageId){
  (document.activeElement as HTMLElement|null)?.blur();
  setChromeFocused(false);navigate(next);setSearch('');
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
 const ctx=useMemo<AppContextType|null>(()=>bootstrap?{bootstrap,user:bootstrap.user,data:bootstrap.data,propertyId:recordProperty,setPropertyId,page:safePage,navigate,refresh,notify,mutate:async(collection,values,id)=>{
   const previous=collection==='properties'&&id?bootstrap.data.properties.find(p=>p.id===id):undefined;
   const result=await api(`/${collection}${id?`/${encodeURIComponent(id)}`:''}`,{method:id?'PATCH':'POST',body:JSON.stringify(values)});await refresh();
   if(previous&&typeof values.rules==='string'&&values.rules.trim()!==(previous.rules||'').trim())setRulesNotice({userId:bootstrap.user.id,propertyId:previous.id,name:values.name||previous.name});
   return result;},remove:async(collection,id)=>{await api(`/${collection}/${encodeURIComponent(id)}`,{method:'DELETE'});await refresh();},action:async(name,values)=>{const result=await api(`/actions/${name}`,{method:'POST',body:JSON.stringify(values)});await refresh();return result;}}:null,[bootstrap,recordProperty,setPropertyId,safePage,navigate,refresh,notify]);
 if(loading)return <div className="app-loading"><BrandLogo/><LoaderCircle className="spin"/><p>Đang chuẩn bị không gian của bạn…</p></div>;
 if(loadError)return <div className="app-loading"><LifeBuoy size={38}/><h2>Chưa kết nối được máy chủ</h2><p>{loadError}</p><button className="btn btn-warning" onClick={()=>{setLoading(true);refresh().catch(e=>setLoadError(e.message)).finally(()=>setLoading(false));}}>Thử kết nối lại</button></div>;
 if(!bootstrap||!ctx||(new URLSearchParams(location.search).has('token')&&['reset','verify'].includes(new URLSearchParams(location.search).get('action')||'')))return <Auth onAuthenticated={async()=>{await refresh();navigate('dashboard');}}/>;
 const user=bootstrap.user,unread=bootstrap.data.notifications.filter(n=>(!n.propertyId||n.propertyId===propertyId)&&!n.readBy?.includes(user.id)).length,issues=bootstrap.data.issues.filter(issue=>issue.status==='new'&&(!issue.propertyId||issue.propertyId===propertyId)).length;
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
            <span className="workspace-page-context"><small><span className="live-dot"/>Dữ liệu đã kết nối</small></span>
          </div>
          <div className="topbar-right">
            <div className="global-search" onFocus={()=>setSearchOpen(true)} onBlur={event=>{if(!event.currentTarget.contains(event.relatedTarget as Node|null))setSearchOpen(false);}} onKeyDown={event=>{if(event.key==='Escape'){setSearchOpen(false);(document.activeElement as HTMLElement|null)?.blur();}}}><Search size={17}/><input ref={searchRef} placeholder="Tìm trang, tác vụ…" aria-label="Tìm trang trong Trozy" value={search} onChange={event=>{setSearch(event.target.value);setSearchOpen(true);}}/><kbd>/</kbd>
              {searchOpen&&<div className="search-results" role="region" aria-label="Kết quả tìm trang">{!allowed.some(item=>item.label.toLocaleLowerCase('vi').includes(search.toLocaleLowerCase('vi')))&&<p className="search-empty">Chưa tìm thấy trang phù hợp. Thử từ khóa khác.</p>}{allowed.filter(item=>item.label.toLocaleLowerCase('vi').includes(search.toLocaleLowerCase('vi'))).slice(0,7).map(item=><button key={item.id} onMouseDown={event=>event.preventDefault()} onClick={()=>chooseSearchPage(item.id)}><item.icon size={16}/>{item.label}<ArrowRight size={14}/></button>)}</div>}
            </div>
            <button className="icon-button notification-button" aria-label={`${unread} thông báo chưa đọc`} onClick={()=>navigate('notifications')}><Bell size={20}/>{unread>0&&<i/>}</button>
            <div className="topbar-divider"/>
            <AccountMenu user={user} open={accountMenuOpen} onOpenChange={setAccountMenuOpen} onProfile={()=>chooseSearchPage('profile')} onLogout={openLogout}/>
          </div>
        </header>
        <QuickNavigation role={user.role} page={safePage} navigate={chooseSearchPage} unread={unread} issues={issues} resetKey={`${safePage}:${propertyId}:${user.id}`} onOpenChange={setQuickMenuOpen}/>
      </div>
      <main id="main-content" tabIndex={-1} className="main-content" key={`${safePage}-${propertyId}`}>
        {propertyId===emptyWorkspaceId&&!historyPage&&!linkedTickets&&!['properties','profile','settings','assistant'].includes(safePage) ? (
          user.role==='landlord' ? <section className="card"><div className="card-body stack"><h1>Chưa có cơ sở đang hoạt động</h1><p>Thêm cơ sở hoặc kiểm tra các cơ sở đã lưu trữ để bắt đầu quản lý.</p><button className="btn btn-primary" onClick={()=>navigate('properties')}>Quản lý cơ sở</button></div></section>
          : formerTenant ? <section className="card"><div className="card-body stack"><h1>Lịch sử thuê phòng</h1><p>Bạn đã trả phòng. Bạn vẫn có thể tra cứu chứng từ của kỳ thuê đã kết thúc.</p><div className="form-actions"><button className="btn btn-primary" onClick={()=>navigate('invoices')}>Xem hóa đơn</button><button className="btn" onClick={()=>navigate('documents')}>Xem tài liệu</button></div></div></section>
          : !user.tenantId ? <div className="page-stack"><h1>Liên kết phòng đang thuê</h1><p>Nhập mã mời do chủ trọ cung cấp để liên kết tài khoản với phòng của bạn.</p><TenantLinkAccount/></div>
          : <section className="card"><div className="card-body stack"><h1>Chưa có phòng đang thuê</h1><p>Tài khoản đã liên kết hồ sơ. Bạn có thể xem thông tin chủ trọ đã ghi trước khi nhận phòng.</p><div><button className="btn" onClick={()=>navigate('profile')}>Xem hồ sơ thuê của tôi</button></div></div></section>
        ) : <><CorePages page={safePage} onLogout={openLogout}/><TenancyPages page={safePage}/><OperationsPages page={safePage}/>{safePage==='assistant'&&<AssistantPage/>}</>}
      </main>
      <footer className="app-footer"><span>© 2026 Trozy. Chăm chút không gian sống.</span></footer>
    </div>
    {safePage!=='assistant'&&<button inert={mobile&&narrow} className="assistant-fab" onClick={()=>navigate('assistant')}><Sparkles size={18}/>Hỏi Trozy</button>}
    {toast&&<div className={`toast toast-${toast.kind}`} role={toast.kind==='error'?'alert':'status'}><span>{toast.kind==='success'?<Check size={18}/>:<X size={18}/>}</span><p>{toast.message}</p><button className="icon-button" onClick={()=>setToast(null)} aria-label="Đóng thông báo"><X size={15}/></button></div>}
    <InstallWelcome key={user.id} userId={user.id}/>
    {propertyManager&&user.role==='landlord'&&<PropertyManager mode={propertyManager} onClose={closePropertyManager} onSelect={id=>setRequestedProperty({userId:user.id,id})}/>}
    {rulesNotice?.userId===user.id&&<Modal title="Thông báo nội quy mới cho người thuê?" onClose={()=>{if(!sendingRules)setRulesNotice(null);}}>
      <p>Nội quy của {rulesNotice.name} đã được lưu. Bạn muốn thông báo cho người thuê đang ở cơ sở này?</p>
      <div className="form-actions"><button className="btn" disabled={sendingRules} onClick={()=>setRulesNotice(null)}>Để sau</button>
      <button className="btn btn-primary" disabled={sendingRules} onClick={async()=>{
        setSendingRules(true);
        try{await ctx.action('notification-send',{propertyId:rulesNotice.propertyId,scope:'all',kind:'general',title:'Nội quy nhà trọ đã cập nhật',body:'Chủ trọ đã cập nhật nội quy của '+rulesNotice.name+'. Vui lòng xem nội quy mới trong cổng người thuê.'});setRulesNotice(null);notify('Đã gửi thông báo nội quy.');}
        catch(error){notify((error as Error).message,'error');}finally{setSendingRules(false);}
      }}>Gửi thông báo</button></div></Modal>}
    {logout&&<Modal title="Đăng xuất khỏi Trozy?" onClose={()=>setLogout(false)}><label className="inline"><input type="checkbox" checked={logoutAll} onChange={e=>setLogoutAll(e.target.checked)}/>Đăng xuất trên tất cả thiết bị</label><div className="form-actions"><button className="btn" onClick={()=>setLogout(false)}>Ở lại</button><button className="btn btn-danger" onClick={async()=>{try{await api('/auth/logout',{method:'POST',body:JSON.stringify({allDevices:logoutAll})});setBootstrap(null);setLogout(false);}catch(error){notify((error as Error).message,'error');}}}>Đăng xuất</button></div></Modal>}
  </div>
 </AppContext.Provider>;
}
