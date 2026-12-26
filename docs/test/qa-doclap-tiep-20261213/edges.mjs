import {start,engine,button,dialog,field,goto,verdict} from '../qa-doclap-20261213/runtime.mjs';
import {projectDirectory} from '../../../src/shared/project-paths.mjs';
import {join} from 'node:path';
import assert from 'node:assert/strict';
const {login,store,version,close,errors}=await start();
const log=data=>console.log(JSON.stringify(data));
log({engine,version});
const shots=process.env.TROZY_QA_SCREENSHOTS&&projectDirectory(process.env.TROZY_QA_SCREENSHOTS);
const shot=async(p,name)=>{if(shots)await p.screenshot({path:join(shots,engine+'-'+name+'.png'),animations:'disabled'});};
import {readFileSync} from 'node:fs';
const routes=JSON.parse(readFileSync(new URL('../qa-20261212/samples.json',import.meta.url),'utf8')).screens;
const label='Khu lưu trú sinh viên và nhân viên khu công nghệ cao An Nhiên – Dãy nhà phía Đông';
const code='ANNHIENBLOCKA0000101';
const long='ThamChiếu'+('202612130456789'.repeat(4));
function replace(table,id,values){
 const row=store.get(table,id);assert.ok(row);
 store.put(table,{...row,...values});
}
function measure(){
 const visible=e=>e.clientWidth>0&&e.getClientRects().length;
 const over=e=>visible(e)&&e.scrollWidth>e.clientWidth+2;
 const elements=selector=>[...document.querySelectorAll(selector)];
 const clipped=elements('main button, main a, main .badge, main .money, main [role=button]').filter(over);
 const tables=elements('main .table-scroll,main .room-summary-scroll,main .table-wrap').filter(over);
 const overflow=document.documentElement.scrollWidth-innerWidth;
 const far=overflow>1?elements('main *').filter(e=>visible(e)&&e.getBoundingClientRect().right>innerWidth+2).slice(-4):[];
 const info=e=>[e.tagName,String(e.className).slice(0,32),e.scrollWidth-e.clientWidth,e.textContent.trim().slice(0,40)];
 return {overflow,far:far.map(info),tables:tables.map(info),clipped:clipped.slice(0,4).map(info)};
}
try{
 replace('properties','property_01',{name:label});
 replace('rooms','room_101',{code});
 replace('tenants','tenant_01',{name:'Nguyễn Hoàng Minh Anh Thư Phương Nam'});
 replace('tickets','ticket_01',{title:'Vui lòng xem lại chứng từ '+long});
 replace('transactions','expense_02',{description:'Thay khóa theo mã '+long});
 const rows=[];
 for(const role of ['chu','thue']){
   const p=await login(role);
   for(const [width,height,text] of [[320,700,100],[390,844,150],[1024,768,100],[1440,900,100]]){
     await p.setViewportSize({width,height});
     await p.evaluate(t=>document.documentElement.style.fontSize=t+'%',text);
     for(const [who,route,title] of routes){
       if(who!==role)continue;
       await goto(p,route,title);
       await p.evaluate(()=>document.fonts.ready);
       const r={role,route,width,text,...await p.evaluate(measure)};
       rows.push(r);log(r);
       if((r.overflow>1||r.tables.length||r.clipped.length)&&width===320&&['tickets','transactions','dashboard','invoices','rooms'].includes(route)){
         const row=p.locator('main tbody tr').first();
         if(await row.count())await row.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
         await shot(p,role+'-'+route+'-edge');
       }
     }
   }
   await p.context().close();
 }
 assert.equal(rows.length,172);
 log({count:rows.length,page:rows.filter(r=>r.overflow>1).length,table:rows.filter(r=>r.tables.length).length,controls:rows.filter(r=>r.clipped.length).length,errors});
 if(rows.some(r=>r.overflow>1||r.tables.length||r.clipped.length)||errors.length)process.exitCode=1;
}finally{await close();}
