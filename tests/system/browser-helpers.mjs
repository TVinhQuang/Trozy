import assert from 'node:assert/strict';
import {photo} from './harness.mjs';
const O='chu',T='thue',roomId='room_101',propertyId='property_01',invoiceId='HD-10-101',id='contract_01';
const btn=(p,name)=>p.getByRole('button',{name,exact:true}).first();
const dlg=p=>p.getByRole('dialog').last();
const field=(p,key)=>p.locator('[name="'+key+'"]').first();
const click=(p,name)=>btn(p,name).click();
const fill=async(p,data)=>{
  for(const [key,value] of Object.entries(data)){
    const el=field(p,key);
    await el.waitFor();
    if(await el.evaluate(e=>e.tagName==='SELECT'))await el.selectOption(value);
    else await el.fill(value);
  }
};
const save=async(p,submit,path,expected=200)=>{
  const [r]=await Promise.all([p.waitForResponse(r=>r.url().endsWith('/api/'+path)&&r.request().method()!=='GET'),submit()]);
  const body=await r.json();
  assert.equal(r.status(),expected,body.error);return body;
};
const check=async(call,collection,key,role=O)=>call(collection+'/'+key,undefined,role);
const snap=async(call,role=O)=>(await call('bootstrap',undefined,role)).data;
const configure=call=>call('settings/settings_property_01',{effectiveFrom:'2026-11-01',electricMethod:'fixed',waterMethod:'fixed',electricFixedFee:40000,waterFixedFee:49000},O,200,'PATCH');
const png={name:'image.png',mimeType:'image/png',buffer:Buffer.from(photo,'base64')};
const send=(p,key,expected=201)=>save(p,()=>dlg(p).locator('form button:not([type=button])').last().click(),key,expected);
const transfer={invoiceId,amount:100000,requestId:'transfer-qa-001'};
const act=(name,data,role=O)=>['actions/'+name,data,role];
export {O,T,roomId,propertyId,invoiceId,id,btn,dlg,field,click,fill,save,check,snap,configure,png,send,transfer,act};
