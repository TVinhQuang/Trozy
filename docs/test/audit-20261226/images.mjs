// SQLite + Worker D1 local. Đo ngay trước ranh giới dịch vụ. Không gửi ảnh ra ngoài.
import {run,finish,roomId,propertyId,nov} from './local.mjs';
import {openTestD1} from '../../../tests/fixtures/cloudflare-d1.mjs';
import worker from '../../../src/cloudflare/worker.mjs';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import sharp from 'sharp';
import assert from 'node:assert/strict';
import {setTimeout as sleep} from 'node:timers/promises';
// Run exactly the D1 migration and SQL locally; KV intentionally stores no file in SQL.
function fixture() {
  const {sql, db} = openTestD1();
  const blobs = new Map();
  const env = {DB:db, FILES:{
    async put(key,bytes,options){blobs.set(key,{bytes:Buffer.from(bytes),options});},
    async get(key){return blobs.get(key)?.bytes ?? null;},
    async delete(key){blobs.delete(key);},
  }, TROZY_DATA_KEY:'12'.repeat(32)};
  for (const [id,role,tenant,owner] of [['o','landlord',null,null],['t','tenant','tenant','o'],['other','landlord',null,null],['neighbor','tenant','n','o']]) {
    sql.prepare('INSERT INTO users(id,name,email,password_hash,role,tenant_id,landlord_id,verified,created_at) VALUES(?,?,?,?,?,?,?,1,?)').run(id,id,id+'@test.example','unused',role,tenant,owner,new Date().toISOString());
    sql.prepare('INSERT INTO sessions(token_hash,user_id,expires_at) VALUES(?,?,?)').run(createHash('sha256').update(id).digest('hex'),id,Date.now()+600000);
  }
  for (const [collection,id,extra] of [['properties','p',{}],['rooms','r',{code:'101',propertyId:'p'}],['tenants','tenant',{roomId:'r',propertyId:'p',status:'active',userId:'t'}],['rooms','next',{code:'102',propertyId:'p'}],['tenants','n',{roomId:'next',propertyId:'p',status:'active',userId:'neighbor'}],['contracts','c',{roomId:'r',tenantId:'tenant',propertyId:'p',status:'active',startDate:'2020-01-01',endDate:'2099-12-31'}]]) {
    sql.prepare('INSERT INTO records(collection,id,owner_id,property_id,tenant_id,data) VALUES(?,?,?,?,?,?)').run(collection,id,'o',extra.propertyId??null,extra.tenantId??null,JSON.stringify({id,ownerId:'o',...extra}));
  }
  function request(user,path,body,method=body?'POST':'GET',ctx={}) {
    return worker.fetch(new Request('https://trozy.example/api'+path,{method,
      headers:{cookie:'trozy_session='+user,'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined}),env,ctx);
  }
  return {sql,blobs,request,env};
}
const marker='TROZY_AUDIT_ARTIST_26';
const tagged=await sharp(readFileSync('tests/fixtures/meter-synthetic.png')).withExif({IFD0:{Artist:marker}}).jpeg().toBuffer();
assert.ok(tagged.includes(marker));
const black=await sharp({create:{width:1,height:1,channels:3,background:'#000000'}}).jpeg().toBuffer();
for(const [name,bytes] of [['EXIF',tagged],['1x1',black]]){
 const input={name:'qa.jpg',type:'image/jpeg',purpose:'meter',data:bytes.toString('base64')};
 const judge=(t,out,extra)=>t.verdict(name==='EXIF'?!!out&&!out.includes(marker):!out,
  {input:bytes.length,providerCalled:!!out,outgoing:out?.length??0,unchanged:out?.equals(bytes)??false,
   tagInInput:bytes.includes(marker),tagInRequest:out?.includes(marker)??false,...extra});
 let normalized;
 await run('IMG-Node-'+name,async t=>{
  const file=await t.req('files',{...input,roomId,propertyId},'thue');
  const sub=await t.req('meter/submissions',{...nov,utility:'water',photos:[{fileId:file.id}]},'thue');
  const path='meter/submissions/'+sub.id+'/automatic?fileId='+file.id;
  let result;
  for(let i=0;i<80;i++){
   await sleep(50);result=await t.req(path);
   if(!['processing','queued'].includes(result.status))break;
  }
  assert.ok(!['processing','queued'].includes(result.status));
  const {data}=await t.req('bootstrap');
  const readings=data.readings.filter(x=>x.roomId===roomId&&x.period===nov.period).length;
  assert.equal(readings,0);
  return judge(t,normalized,{status:result.status,readings});
 },{meterAutomatic:{retryMs:5,maxAttempts:1},meterReader:{visionEnabled:()=>true,visionRun:async input=>{
  normalized=input.bytes;
  throw Object.assign(Error('QA unavailable'),{status:503});
 }}});
 await run('IMG-Worker-'+name,async t=>{
  const {env,request,sql}=fixture(),jobs=[];
  env.GEMINI_API_KEY='fixture';env.GEMINI_MODELS='fixture-model';env.TROZY_METER_VISION_ENABLED='on';
  let sent;const last=globalThis.fetch;
  try{
   globalThis.fetch=async(url,init)=>{
    const data=JSON.parse(init.body).contents[0].parts[1].inlineData.data;
    sent=Buffer.from(data,'base64');
    const refusal={readable:false,uncertain:true,reading:0,unit:'m3',reason:'Ảnh thử'};
    return Response.json({candidates:[{finishReason:'STOP',content:{parts:[{text:JSON.stringify(refusal)}]}}]});
   };
   const f=await request('t','/files',{...input,roomId:'r'});
   if(f.status!==201){assert.equal(f.status,400);return judge(t,sent,{upload:f.status})}
   const file=await f.json();
   const res=await request('t','/meter/submissions',{roomId:'r',period:nov.period,utility:'water',photos:[{fileId:file.id}]},'POST',{waitUntil:p=>jobs.push(p)});
   assert.equal(res.status,202);const row=await res.json();
   await Promise.all(jobs);
   const path='/meter/submissions/'+row.id+'/automatic?fileId='+file.id;
   const status=(await (await request('o',path)).json()).status;
   const tenant=(await request('t',path)).status,other=(await request('other',path)).status;
   assert.equal(tenant,403);assert.equal(other,404);
   const readings=sql.prepare("SELECT count(*) AS n FROM records WHERE collection='readings'").get().n;
   assert.equal(readings,0);
   return judge(t,sent,{status,tenant,other,readings});
  }finally{globalThis.fetch=last;sql.close()}
 });
}
finish();
