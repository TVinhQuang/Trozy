import {start,engine,button,dialog,field,goto,verdict} from '../qa-doclap-20261213/runtime.mjs';
import {projectDirectory} from '../../../src/shared/project-paths.mjs';
import {join} from 'node:path';
import assert from 'node:assert/strict';
const {login,store,version,close,errors}=await start();
const log=data=>console.log(JSON.stringify(data));
log({engine,version});
const shots=process.env.TROZY_QA_SCREENSHOTS&&projectDirectory(process.env.TROZY_QA_SCREENSHOTS);
const shot=async(p,name)=>{if(shots)await p.screenshot({path:join(shots,engine+'-'+name+'.png'),animations:'disabled'});};
async function test(name,fn){
  try{await fn();}catch(e){log({inconclusive:name,reason:e.message.slice(0,430)});process.exitCode=2;}
}
const bootstrap=p=>p.evaluate(async()=> (await (await fetch('/api/bootstrap')).json()).data);
const send=(p,path,body,method='POST')=>p.evaluate(async({path,body,method})=>{
  const res=await fetch('/api/'+path,{method,headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
  return {status:res.status,data:await res.json()};
},{path,body,method});
// Inspect drafts only. Never press confirm. Block even local notification writes.
try{
 const a=store.get('rooms','room_101');
 store.put('rooms',{...a,id:'room_other_site',code:'B05',propertyId:'property_02'});
 const p=await login('chu',1280,850);
 let dispatches=0;
 await p.route('**/api/actions/notification-send',r=>{dispatches++;return r.abort();});
 await goto(p,'assistant','Trợ lý Trozy');
 const ask=async q=>{
   await p.locator('#trozy-assistant-question').fill(q);
   const [res]=await Promise.all([p.waitForResponse(r=>r.url().endsWith('/api/extensions/B01')),button(p,'Gửi câu hỏi').click()]);
   assert.equal(res.status(),200);
   const {result}=await res.json();
   log({question:q,engine:result.engine,targets:result.draft?.roomIds,answer:result.answer.slice(0,230)});
   return result;
 };
 const checkDraft=async (index,name)=>{
   await p.getByRole('button',{name:'Xem trước thông báo',exact:true}).nth(index).click();
   const form=dialog(p);
   const property=await form.getByLabel('Cơ sở nhận').inputValue();
   const body=await form.getByLabel('Nội dung thông báo').inputValue();
   const targets=await form.locator('input[type=checkbox]').evaluateAll(nodes=>nodes.filter(n=>n.checked).map(n=>n.parentNode.textContent));
   const enabled=await button(p,'Xác nhận gửi thông báo').isEnabled();
   log({case:name,property,targets,enabled,body:body.slice(0,240)});
   await shot(p,name);
   await p.keyboard.press('Escape');
   await form.waitFor({state:'detached'});
   return {property,targets,enabled,body};
 };
 await test('draft-recipients',async()=>{
   const r=await ask('Soạn nhắc nợ phòng 101 tháng 10/2026');
   assert.ok(r.draft?.body.includes('2.037.500'));
   const first=await checkDraft(0,'same-site');
   verdict('draft-one-room',[first.property,first.targets],['property_01',['Phòng 101']]);
   const picker=p.getByRole('combobox',{name:'Chọn cơ sở nhà trọ'});
   await picker.click();
   await p.getByRole('option',{name:'Nhà trọ Bình Minh'}).click();
   await p.locator('.workspace-selected-value').filter({hasText:'Bình Minh'}).first().waitFor();
   await goto(p,'assistant','Trợ lý Trozy');
   await p.getByText('Trong phạm vi Nhà trọ Bình Minh').first().waitFor();
   const previous=p.getByRole('button',{name:'Xem trước thông báo',exact:true});
   if(await previous.count()){
     const old=await checkDraft(0,'other-site');
     verdict('no-retarget-to-entire-site',old.enabled&&old.property==='property_02'&&old.body.includes('2.037.500')&&old.targets.length===0,false);
   }else verdict('no-retarget-to-entire-site',true,true);
 });
 await test('settled-bill',async()=>{
   const page=await login('chu',1280,850);
   await page.route('**/api/actions/notification-send',r=>{dispatches++;return r.abort();});
   const query='Soạn nhắc nợ phòng 101 tháng 09/2026';
   const r=await send(page,'extensions/B01',{question:query,propertyId:'property_01'});
   const reply=r.data.result;
   log({question:query,answer:reply.answer.slice(0,220),targets:reply.draft?.roomIds,sourceIds:reply.sources.map(s=>s.id)});
   verdict('no-untargeted-debt-draft-when-paid',!!reply.draft&&!reply.draft.roomIds?.length,false);
   await page.context().close();
 });
 verdict('no-delivery-attempt',dispatches,0);
 verdict('page-errors',errors,[]);
}finally{await close();}
