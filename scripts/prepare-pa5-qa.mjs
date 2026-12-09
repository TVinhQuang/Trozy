// Prepare a fresh PA5 cohort for D1. This command never connects to the network.
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {mkdir, writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {openStore} from '../src/backend/db.mjs';
import {seedDemo} from '../src/backend/seed.mjs';
import {passwordDigest} from '../src/cloudflare/auth.mjs';
import {projectDirectory,projectRoot} from '../src/shared/project-paths.mjs';

const [batch,scratch,member]=process.argv.slice(2);
const team={dung:'Dũng',quoc:'Quốc',lam:'Lâm',quang:'Quang',huy:'Huy'};
if(!/^v[1-9]\d{0,3}$/.test(batch)||!/^tmp\/pa5-[a-z0-9-]+$/.test(scratch)||member&&!Object.hasOwn(team,member)){
  throw Error('Usage: node scripts/prepare-pa5-qa.mjs v1 tmp/pa5-<task> [dung|quoc|lam|quang|huy]');
}
const scratchDir=projectDirectory(scratch), privateDir=projectDirectory('.secrets/pa5-'+batch+(member?'-'+member:''));
if(!scratchDir||!privateDir)throw Error('Select a project-local directory.');
const roles=[
  ['chu','Chủ trọ chính','landlord',null],
  ['101','Người thuê đang ở 101','tenant','tenant_01'],
  ['102','Người thuê đang ở 102','tenant','tenant_02'],
  ['201','Người thuê đã trả phòng 201','tenant','tenant_03'],
  ['moi','Người thuê chưa liên kết','tenant',null],
  ['doi-chieu','Chủ trọ đối chứng','landlord',null],
];
const source=openStore(':memory:');seedDemo(source);
const base=source.db.prepare('SELECT collection,id FROM records ORDER BY rowid').all()
  .filter(r=>r.collection!=='audits').map(r=>[r.collection,source.get(r.collection,r.id)]);
source.close();
const sql=[];
const literal=x=>x==null?'NULL':"'"+String(x).replaceAll("'","''")+"'";
function insert(table,fields){
  sql.push('INSERT INTO '+table+'('+Object.keys(fields).join(',')+') VALUES('+Object.values(fields).map(literal).join(',')+');');
}
// Fail on existing credentials. A later rehearsal can use a new batch and member.
await mkdir(privateDir,{recursive:false});
for(const [slug,display] of Object.entries(team)){
  if(member&&slug!==member)continue;
  const prefix='pa5g11'+batch+'_'+slug+'_';
  const id=k=>prefix+k;
  const email=k=>'pa5.'+batch+'.'+slug+'.'+k+'@example.test';
  const user=k=>id('usr_'+k);
  const stamp=new Date().toISOString();
  const logins=[];
  for(const [key,label,role,tenant] of roles){
    const password=randomBytes(18).toString('base64url');
    logins.push({key,label,email:email(key),password});
    insert('users',{id:user(key),name:display+' QA · '+label,email:email(key),password_hash:await passwordDigest(password),
      role,tenant_id:tenant?id(tenant):null,landlord_id:tenant?user('chu'):null,verified:1,created_at:stamp,consented_at:stamp,
      notification_preferences:JSON.stringify({emailNotifications:false})});
  }
  const ids=new Map(base.map(([,r])=>[r.id,id(r.id)]));
  ids.set('owner_demo',user('chu'));ids.set('owner_other',user('doi-chieu'));ids.set('user_tenant',user('101'));ids.set('message_01',id('message_01'));
  function remap(v){
    if(typeof v==='string')return ids.get(v)??v;
    if(Array.isArray(v))return v.map(remap);
    if(v&&typeof v==='object')return Object.fromEntries(Object.entries(v).map(([k,val])=>[k,remap(val)]));
    return v;
  }
  const records=base.map(([kind,r])=>[kind,remap(r)]);
  const get=k=>records.find(([,r])=>r.id===id(k))[1];
  const add=(kind,k,fields)=>{const r={createdAt:stamp,updatedAt:stamp,ownerId:user('chu'),...fields,id:id(k)};records.push([kind,r]);return r;};
  const property=id('property_01');
  for(const [key,title] of [['property_01','An Nhiên'],['property_02','Bình Minh'],['property_other','Đối chứng']]){
    Object.assign(get(key),{name:'[PA5 '+display+' '+batch+'] '+title,address:'Địa chỉ giả lập · cơ sở '+title,contact:'Chủ trọ QA',phone:''});
  }
  for(const [c,r] of records){
    if(c==='settings')Object.assign(r,{bankAccount:'0000000000',bankOwner:'PA5 TEST',electricMethod:'meter',waterMethod:'meter'});
    if(c==='tenants')r.phone='';
  }
  for(const [i,key] of ['101','102','201'].entries()){
    Object.assign(get('tenant_0'+(i+1)),{email:email(key),name:'Người thuê QA '+key,userId:user(key)});
  }
  Object.assign(get('tenant_03'),{status:'left',occupantStatus:'left',moveOutDate:'2026-10-31'});
  Object.assign(get('contract_03'),{status:'ended',endDate:'2026-10-31',endedAt:'2026-10-31T07:00:00Z'});
  get('room_201').status='vacant';
  Object.assign(get('tenant_04'),{email:email('hoso301'),name:'Hồ sơ chờ liên kết 301',userId:null});
  get('contract_04').endDate='2026-12-28';
  get('room_b01').code='101';
  get('amenity_01').capacity=1;
  get('ticket_01').messages[0].authorName=get('tenant_01').name;
  const scope=(n,room)=>({propertyId:property,roomId:id('room_'+room),tenantId:id('tenant_0'+n)});
  add('documents','document_ended',{...scope(3,'201'),name:'Biên bản kết thúc phòng 201',category:'contract',version:1,visibility:'tenant',content:'Dữ liệu PA5. Hợp đồng phòng 201 kết thúc ngày 31/10/2026.'});
  add('rooms','room_control',{ownerId:user('doi-chieu'),propertyId:id('property_other'),code:'X01',floor:1,area:20,capacity:2,price:3300000,status:'vacant'});
  for(const [n,room,kwh,water] of [[1,'101',80,6],[2,'102',65,4]]){
    const s=scope(n,room),oct=get('reading_'+(n-1)+'_10'), rent=get('room_'+room).price;
    const readings={electricOld:oct.electricNew,electricNew:oct.electricNew+kwh,waterOld:oct.waterNew,waterNew:oct.waterNew+water};
    add('readings','reading_nov_'+room,{...s,...readings,period:'2026-11',confirmed:true});
    const items=[['Tiền phòng',1,rent],['Điện',kwh,3500],['Nước',water,15000],['Internet',1,100000],['Vệ sinh',1,30000]]
      .map(([name,quantity,rate])=>({name,quantity,rate,amount:quantity*rate}));
    const invoice=add('invoices','HD11_'+room,{...s,...readings,contractId:id('contract_0'+n),period:'2026-11',dueDate:'2026-12-05',
      rent,electricRate:3500,waterRate:15000,serviceFee:130000,adjustment:0,total:items.reduce((sum,x)=>sum+x.amount,0),paid:0,status:'issued',version:1,items});
    if(room==='101'){
      assert.equal(invoice.total,4000000);
      add('payments','report_101',{...s,invoiceId:invoice.id,kind:'transfer_report',status:'pending',method:'transfer',amount:125000,reportedAmount:125000,
        reportedBalance:4000000,reportedVersion:1,appliedAmount:0,creditAmount:0,date:'2026-12-05',reportedAt:stamp,reportedBy:user('101'),note:'Báo chuyển khoản mô phỏng PA5'});
    }
  }
  for(const [kind,r] of records){
    assert(r.id.startsWith(prefix)&&r.ownerId.startsWith(prefix));
    for(const [key,value] of Object.entries(r))if(value&&/^(property|room|tenant|contract|invoice|asset|source|user|amenity)Id$/.test(key))assert(value.startsWith(prefix),key+' '+value);
    insert('records',{collection:kind,id:r.id,owner_id:r.ownerId,property_id:r.propertyId??null,tenant_id:r.tenantId??null,data:JSON.stringify(r)});
  }
  const header=['Trozy PA5 – '+display,'https://trozy.nhom11.workers.dev','Khu riêng [PA5 '+display+' '+batch+'] An Nhiên. Đăng nhập mỗi vai ở một hồ sơ trình duyệt riêng.',''];
  const lines=logins.flatMap(a=>[a.label,a.email,a.password,'']);
  await writeFile(join(privateDir,slug+'.txt'),[...header,...lines].join('\r\n'),{flag:'wx',mode:0o600});
  console.log(display+': '+logins.length+' tài khoản, '+records.length+' bản ghi. Chỉ số cuối tháng 11 phòng 101: '+get('reading_nov_101').electricNew+' / '+get('reading_nov_101').waterNew);
}
const db=new DatabaseSync(':memory:');
try{
  for(const file of ['0001_trozy','0002_scheduled_work','0003_landlord_signups','0004_tenant_link_requests'])db.exec(readFileSync(join(projectRoot,'cloudflare/migrations',file+'.sql'),'utf8'));
  db.exec('PRAGMA foreign_keys=ON; BEGIN;');for(const stmt of sql)db.exec(stmt);db.exec('COMMIT;');
  assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[]);
}finally{db.close();}
await writeFile(join(scratchDir,'cohort.sql'),sql.join('\n'),{flag:'wx',mode:0o600});
