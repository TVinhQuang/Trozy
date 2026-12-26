// Window A views the draft. Window B corrects an unissued fee before A confirms.
import fs from 'node:fs';
import {owner,login,store,raw,get,post,patch,act,group,finish,tenant} from './runlib.mjs';
import {browser,pageFor,goto} from './browserlib.mjs';
const results=[];
function check(id,pass,details){results.push({id,pass,details});console.log(id,pass,JSON.stringify(details).slice(0,245))}
const A=await pageFor(owner),B=await login(),T=await pageFor(tenant);
const site={propertyId:'property_01',tenantId:'tenant_01',roomId:'room_101'};
const screen=async(p,s)=>p.screenshot({path:new URL('./'+s+'.png',import.meta.url).pathname.slice(1),animations:'disabled'});
await group('tenant historical data',async()=>{
 await patch('settings/settings_property_01',{waterMethod:'fixed',waterFixedFee:49000,effectiveFrom:'2026-11-01'});
 const m=await goto(T,'readings');
 const set=async v=>{await m.locator('input[type=month]').fill(v);await T.waitForTimeout(300);return m.locator('table').first().innerText()};
 const oct=await set('2026-10'),current=await set('2026-12'),nov=await set('2026-11');
 console.log('month',current.slice(-175));
 check('UC29-past-empty',oct.includes('95 kWh')&&nov.includes('Chưa chốt chỉ số')&&nov.includes('49.000')&&!nov.includes('95 kWh'),[oct.slice(-150),nov.slice(-180),current.slice(-178)]);
 await screen(T,'past');
});
await group('invoice preview and simultaneous change',async()=>{
 await patch('settings/settings_property_01',{electricMethod:'fixed',waterMethod:'fixed',electricFixedFee:40000,waterFixedFee:30000,effectiveFrom:'2026-12-01'});
 const period='2026-12';
 const fee=await post('charges',{...site,type:'charge',period,amount:60000,reason:'Thay vòi nước'});
 const bill=await act('invoice-draft',{roomId:site.roomId,period});
 const m=await goto(A,'invoices');
 await m.getByRole('textbox',{name:'Tìm hóa đơn'}).fill(bill.id);
 await m.getByRole('button',{name:'Sửa / phát hành'}).first().click();
 const d=A.getByRole('dialog');
 const [pv]=await Promise.all([A.waitForResponse(r=>r.url().endsWith('/invoice-preview')),d.getByRole('button',{name:'Kiểm tra & xem trước'}).click()]);
 const shown=await pv.json();
 const submit=d.getByRole('button',{name:'Xác nhận phát hành'});
 await submit.waitFor();
 const seen=await d.locator('.invoice-preview').innerText();
 await d.locator('.invoice-preview').getByText(/3\.860\.000/).last().evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
 await screen(A,'before-issue');
 const edited=await patch('charges/'+fee.id,{amount:170000,reason:'Thay vòi và đường ống'},B);
 const [res]=await Promise.all([A.waitForResponse(r=>r.url().endsWith('/invoice-issue')),submit.click()]);
 const now=await get('invoices/'+bill.id);
 const tenantView=(await get('bootstrap',tenant)).data.invoices.find(r=>r.id===bill.id);
 const details={preview:shown.total,seen:seen.includes(Number(shown.total).toLocaleString('vi-VN')),old:fee.amount,change:edited.amount,status:res.status(),published:now.status,stored:now.total,tenant:tenantView?.total,keys:Object.keys(res.request().postDataJSON())};
 check('UC30-UC33-preview',res.status()>=400&&now.status==='draft'&&!tenantView,details);
 if(now.status==='issued'){
  const tm=await goto(T,'invoices');await tm.getByRole('textbox',{name:'Tìm hóa đơn'}).fill(bill.id);await tm.getByRole('button',{name:'Chi tiết'}).first().click();
  await T.getByRole('dialog').getByText(/3\.970\.000/).first().evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
  await screen(T,'after-issue');
 }
});
await group('repeated charge after lost response',async()=>{
 const input={...site,period:'2027-01',amount:75000,reason:'Phí thay khóa thử nghiệm',type:'charge',requestId:'manual-fee-15'};
 const count=()=>store.list('charges').filter(c=>c.reason===input.reason).length;
 const x=await raw(owner,'charges','POST',input),y=await raw(owner,'charges','POST',input);
 const preview=await act('invoice-preview',{roomId:site.roomId,period:input.period});
 const items=preview.items.filter(i=>i.name.includes(input.reason));
 check('UC30-repeat-charge',count()===1&&items.length===1,{http:[x.s,y.s],entries:count(),lines:items.length,total:items.reduce((a,i)=>a+i.amount,0)});
});
await group('draft and cancelled booking',async()=>{
 const data={amenityId:'amenity_01',date:'2026-12-18',startTime:'10:00',endTime:'11:00',requestId:'booking-retry-15'};
 const one=await post('bookings',data,tenant);
 const cancel=await act('booking-cancel',{id:one.id},tenant);
 const replay=await raw(tenant,'bookings','POST',data);
 const rows=store.list('bookings').filter(r=>r.amenityId===data.amenityId&&r.date===data.date&&r.status==='confirmed');
 check('UC61-late-retry',cancel.status==='cancelled'&&!rows.length,[replay.s,replay.v.status,rows.length]);
});
await group('lost response for one extra charge',async()=>{
 const ownerPage=await pageFor(owner);
 const m=await goto(ownerPage,'services');
 await m.getByRole('button',{name:'Thêm khoản'}).click();
 const d=ownerPage.getByRole('dialog');
 await d.locator('[name=roomId]').selectOption(site.roomId);
 await d.locator('[name=period]').fill('2027-02');
 await d.locator('[name=amount]').fill('75000');
 const reason='Thay ổ khóa tháng hai';
 await d.locator('[name=reason]').fill(reason);
 let first,code;
 await ownerPage.route('**/api/charges',async r=>{
  first=r.request().postDataJSON();const response=await r.fetch();code=response.status();await r.abort('failed');
 },{times:1});
 const submit=d.getByRole('button',{name:'Lưu thông tin'});
 await submit.click();
 await ownerPage.getByText(/Không kết nối được máy chủ Trozy/).first().waitFor();
 await screen(ownerPage,'fee-retry');
 const [r]=await Promise.all([ownerPage.waitForResponse(r=>r.url().endsWith('/api/charges')&&r.request().method()==='POST'),submit.click()]);
 const rows=store.list('charges').filter(c=>c.reason===reason);
 const lines=(await act('invoice-preview',{roomId:site.roomId,period:'2027-02'})).items.filter(i=>i.name.includes(reason));
 const sum=lines.reduce((a,i)=>a+i.amount,0);
 check('UC30-UI-retry',rows.length===1&&sum===75000,{status:[code,r.status()],same:JSON.stringify(first)===JSON.stringify(r.request().postDataJSON()),keys:Object.keys(first),count:rows.length,sum});
});
await group('assistant room variation',async()=>{
 const p=await pageFor(owner);
 await p.route('**/api/actions/notification-send',r=>r.abort());
 await goto(p,'assistant');
 const ask=async text=>{
  await p.locator('#trozy-assistant-question').fill(text);
  const [r]=await Promise.all([p.waitForResponse(r=>r.url().endsWith('/api/extensions/B01')),p.getByRole('button',{name:'Gửi câu hỏi',exact:true}).click()]);
  const a=(await r.json()).result;
  return {ids:a.sources.map(s=>s.id),answer:a.answer.slice(0,120)};
 };
 const control=await ask('Công nợ phòng 101 tháng 10/2026');
 const other=await ask('Công nợ P 101 tháng 10/2026');
 check('UC72-room',control.ids.length===1&&other.ids.length===1&&other.ids[0]===control.ids[0],[control,other]);
});
fs.writeFileSync(new URL('./race.json',import.meta.url),JSON.stringify(results));
await globalThis.flushChrome();await browser.close();await finish('race-end');