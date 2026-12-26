// Chạy từ gốc Trozy với Node 24. Chỉ dữ liệu mẫu trong bộ nhớ, không gọi nhà cung cấp.
import {once} from 'node:events';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {randomBytes} from 'node:crypto';
import assert from 'node:assert/strict';
Object.assign(process.env,{TROZY_DATA_KEY:randomBytes(32).toString('hex'),SMTP_HOST:'',SMTP_FROM:'',SMTP_USER:'',SMTP_PASS:'',GEMINI_API_KEY:'',GEMINI_API_KEYS:'',TROZY_PUBLIC_URL:'http://127.0.0.1',TROZY_AI_ENABLED:'false',TROZY_AI_AUTO_START:'false',TROZY_METER_READER_ENABLED:'false',TROZY_METER_AUTOMATIC_ENABLED:'false',TROZY_METER_VISION_FALLBACK:'false'});
const localFetch=globalThis.fetch;
globalThis.fetch=(u,...a)=>{assert.equal(new URL(u.url||u).hostname,'127.0.0.1');return localFetch(u,...a)};
const {createApp}=await import(pathToFileURL(resolve('src/backend/server.mjs')));
const results=[], roomId='room_101',propertyId='property_01',contractId='contract_01',id=contractId;
const nov={roomId,period:'2026-11'},dec={roomId,period:'2026-12'};
const reason='Đối chiếu QA độc lập',oldBill='HD-10-101';
const fixed={effectiveFrom:'2026-11-01',electricMethod:'fixed',electricFixedFee:40000,waterMethod:'fixed',waterFixedFee:49000};
const reading={...nov,propertyId,electricOld:1362,electricNew:1442,waterOld:120,waterNew:126};
async function run(name,task){
 const app=createApp({distPath:resolve(process.env.TROZY_QA_DIST),dbPath:':memory:',seed:true,secureCookies:false});
 app.server.listen(0,'127.0.0.1');await once(app.server,'listening');
 const origin='http://127.0.0.1:'+app.server.address().port;
 const sessions={},trace=[];
 async function login(who){
   const r=await fetch(origin+'/api/auth/login',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify({email:who+'@trozy.vn',password:'Trozy@2026'})});
   assert.equal(r.status,200);return r.headers.get('set-cookie').split(';')[0];
 }
 async function req(path,b,role='chu',method=b?'POST':'GET',allowError=false){
  const r=await fetch(origin+'/api/'+path,{method,headers:{Cookie:sessions[role]??=await login(role),Origin:origin,'Content-Type':'application/json'},body:b?JSON.stringify(b):undefined});
  const o=await r.json();trace.push([role,method,path,r.status]);
  if(!r.ok&&!allowError)throw Error(path+' '+r.status+' '+o.error);
  return allowError?{status:r.status,body:o}:o;
 }
 const act=(a,b,w)=>req('actions/'+a,b,w), tryAct=(a,b,w)=>req('actions/'+a,b,w,'POST',true);
 const patch=(p,b)=>req(p,b,'chu','PATCH');
 const cfg=()=>patch('settings/settings_property_01',fixed);
 const finalize=async b=>{const r=await req('readings',b);return act('reading-finalize',{id:r.id,confirmAnomaly:true})};
 const issue=async b=>{const p=await act('invoice-preview',b);return act('invoice-issue',{...b,previewToken:p.previewToken})};
 const checkout=async()=>{
  await cfg();
  const {moveOutId}=await act('contract-end',{id,endDate:'2026-12-31',reason});
  await patch('handovers/'+moveOutId,{date:'2026-12-31',condition:'Đã kiểm tra tài sản QA'});
  for(const role of ['chu','thue'])await act('handover-confirm',{id:moveOutId},role);
 };
 const endBill={...dec,contractId,finalInvoice:true,rent:3500000};
 const pay=async invoiceId=>{
  const inv=await req('invoices/'+invoiceId);
  return act('payment-record',{invoiceId,amount:inv.total-inv.paid,method:'cash',requestId:'qa-26-'+invoiceId});
 };
 const verdict=(ok,observed)=>({status:ok?'Pass':'Fail',observed});
 try{
  const data=await task({origin,act,tryAct,req,patch,cfg,finalize,issue,checkout,endBill,pay,verdict});
  results.push({name,...data,trace});
 }catch(e){results.push({name,status:'Error',error:e.message,trace})}
 finally{for(const c of browser.contexts())await c.close();app.server.closeAllConnections();await app.close()}
}

// Mở hai phiên đăng nhập trên hai ngữ cảnh độc lập.
const {chromium}=await import(process.env.TROZY_QA_PLAYWRIGHT||'playwright');
const browser=await chromium.launch({executablePath:process.env.TROZY_QA_CHROME,headless:true,args:['--disable-background-networking','--no-first-run','--disable-component-update','--disable-breakpad']});
const btn=(p,name)=>p.getByRole('button',{name,exact:true}).first();
async function loginUI(origin,who,where='invoices',width=1320){
 const ctx=await browser.newContext({serviceWorkers:'block',viewport:{width,height:925},locale:'vi-VN',timezoneId:'Asia/Ho_Chi_Minh'});
 await ctx.route('**/*',route=>route.request().url().startsWith(origin+'/')?route.continue():route.abort());
 const p=await ctx.newPage();p.setDefaultTimeout(6500);
 await p.addInitScript(()=>{for (const n of ['user_tenant','owner_demo'])localStorage.setItem('trozy.install-guide.'+n,'dismissed')});
 await p.goto(origin);
 await p.locator('[autocomplete=username]').fill(who+'@trozy.vn');
 await p.locator('[type=password]').first().fill('Trozy@2026');
 await p.locator('[type=password]').first().press('Enter');
 await p.locator('#main-content h1').first().waitFor();
 await p.goto(origin+'/#'+where);
 await p.getByRole('textbox',{name:'Tìm hóa đơn'}).waitFor();
 return p;
}
async function fire(p,action,label){
 const [res]=await Promise.all([p.waitForResponse(r=>r.url().endsWith('/api/actions/'+action)&&r.request().method()==='POST'),btn(p.getByRole('dialog').last(),label).click()]);
 const body=await res.json();
 return {status:res.status(),err:body.error,id:body.id,period:body.period,total:body.total,electric:body.electricNew,final:body.finalInvoice};
}
for(const variant of ['A01','A03','A04','A09']){
 await run('UI-'+variant,async({origin,checkout,issue,endBill,act,req,patch,finalize,verdict})=>{
  let draft,first,readingId;
  if(variant==='A01'||variant==='A09'){
   const r=await finalize(reading);readingId=r.id;
   if(variant==='A01'){
    draft=await act('invoice-draft',nov);
    await act('reading-unlock',{id:r.id,reason});
    await patch('readings/'+r.id,{electricNew:1452});
    await act('reading-finalize',{id:r.id,confirmAnomaly:true});
   }
  }else{
   await checkout();if(variant==='A03')first=await issue(endBill);
  }
  const p=await loginUI(origin,'chu');
  if(draft){
    await p.getByRole('textbox',{name:'Tìm hóa đơn'}).fill(draft.id);
    await btn(p,'Sửa / phát hành').click();
  }else await btn(p,'Lập hóa đơn').click();
  const dlg=p.getByRole('dialog').last();
  if(!draft){
   await dlg.locator('select').first().selectOption('room_101');
   await dlg.locator('input[type=month]').fill(variant==='A03'?'2026-12':'2026-11');
   if(variant==='A04'){
    await dlg.getByRole('checkbox',{name:/Hóa đơn cuối/}).check();
    await dlg.getByLabel(/Tiền thuê cuối/).fill('3500000');
   }
   if(variant==='A09')await dlg.getByLabel('Điện mới (kWh)').fill('1542');
  }
  const preview=await fire(p,'invoice-preview','Kiểm tra & xem trước');
  if(preview.status!==200)return verdict(true,{preview});
  const snap=async(page,role)=>{
   if(process.env.TROZY_QA_SHOTS)await page.screenshot({path:resolve(process.env.TROZY_QA_SHOTS,variant+'-'+role+'.png'),animations:'disabled'});
  };
  await snap(p,'chu');
  const confirm=await fire(p,'invoice-issue','Xác nhận phát hành');
  if(confirm.status!==200)return verdict(true,{preview,confirm});
  const t=await loginUI(origin,'thue','invoices',390);
  if(variant==='A03'){
   await t.getByText(first.id,{exact:false}).first().waitFor();
   await t.getByText(confirm.id,{exact:false}).first().waitFor();
   await t.getByText(confirm.id,{exact:false}).first().evaluate(e=>e.scrollIntoView({block:'center'}));
   await t.waitForTimeout(400);
   await snap(t,'danh-sach');
  }
  await t.getByRole('textbox',{name:'Tìm hóa đơn'}).fill(confirm.id);
  await btn(t,'Chi tiết').click();
  const billText=await t.getByRole('dialog').last().innerText();
  await snap(t,'thue');
  const tenant=(await req('bootstrap',undefined,'thue')).data;
  const bills=tenant.invoices.filter(x=>x.roomId===roomId&&x.period===confirm.period).map(x=>({final:x.finalInvoice,total:x.total,closing:x.electricNew}));
  const latest=tenant.readings.find(x=>x.id===readingId)?.electricNew;
  const ok=variant==='A03'? bills.length===1:variant==='A04'?confirm.period===dec.period:confirm.electric===latest;
  return verdict(ok,{preview,confirm,bills,latest,tenantVisible:billText.includes(confirm.id),text:billText.slice(0,530),room:roomId});
 });

}
await browser.close();console.log(JSON.stringify(results,null,2));
if(results.some(x=>x.status==="Error"))process.exitCode=2;
else if(results.some(x=>x.status==="Fail"))process.exitCode=1;
