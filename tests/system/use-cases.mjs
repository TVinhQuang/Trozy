// New examples with independent fixtures. Run a subset by passing e.g. "^UC33-" as argv[2].
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {scenario as test,run,photo} from './harness.mjs';
const O='chu',T='thue',X='khac',p='property_01',roomId='room_101',tenantId='tenant_01',contractId='contract_01';
const propertyId=p,site={propertyId,roomId,tenantId},period='2026-11',bill={roomId,period},invoiceId='HD-10-101';
const id=contractId,profile={name:'An Thanh',email:'an@example.test',consent:true,password:'TestPass@2026',role:'tenant',phone:'0912345601'};
const get=(call,path,role)=>call(path,undefined,role);
const snap=async (call,role=O)=>(await get(call,'bootstrap',role)).data;
const patch=(path,body,role=O,status=200)=>[path,body,role,status,'PATCH'];
const action=(key,body,role=O,status=200)=>['actions/'+key,body,role,status];
const record=(key,body,role=O,status=201)=>[key,body,role,status];
const check=(uc,name,args,verify)=>test(uc,name,async ctx=>{
  const result=await ctx.call(...args);
  if(verify)await verify(result,ctx);
});
const value=(field,expected)=>obj=>assert.deepEqual(obj[field],expected);
const list=(field,want)=>obj=>assert.ok(obj.records.some(r=>r[field]===want));
const denied=(uc,name,path,role=X,status=404)=>check(uc,name,[path,undefined,role,status]);
const malformed=(uc,key,base,examples,role=O,method='POST')=>{
  for(const [name,change,status=400] of examples)check(uc,name,[key,{...base,...change},role,status,method]);
};
const views=(uc,collection,key,role,examples)=>{
  for(const [name,verify] of examples) test(uc,name,async({call})=>verify(await get(call,collection+'/'+key,role)));
};
const all=(uc,collection,role,examples)=>{
  for(const [name,verify] of examples)test(uc,name,async({call})=>verify((await snap(call,role))[collection]));
};
const signup=['auth/register',profile,null,201];
check(1,'Đăng ký chưa mở phiên',signup,r=>assert.equal(!!r.user.verified,false));
malformed(1,'auth/register',profile,[['Thiếu đồng ý',{consent:false}],['Trùng email',{email:'chu@trozy.vn'},409],['Thiếu tên',{name:''}],['Email sai',{email:'abc'}]],null);
for(const kind of ['valid','replay','old','invalid','pending']){
  test(2,'Xác minh địa chỉ · '+kind,async({call,store})=>{
    await call(...signup);
    const token=()=>store.db.prepare("select token from mail_outbox where email=? and kind='verify' order by rowid desc limit 1").get(profile.email).token;
    const old=token(),verify=(v,s=200)=>call('auth/verify-email',{token:v},null,s);
    if(kind==='pending')return call('auth/login',profile,null,403);
    if(kind==='invalid')return verify('not-a-link',400);
    if(kind==='old'){await call('auth/resend-registration',{email:profile.email},null);await verify(old,400);}
    await verify(token());
    if(kind==='replay')assert.match((await verify(old,409)).error,/đã được xác thực/);
    await call('auth/me',undefined,null,401);
    assert.equal((await call('auth/login',profile,null)).user.role,'tenant');
  });
}
for(const [role,want] of [[O,'landlord'],[T,'tenant'],[X,'landlord']]){
  check(3,'Phiên '+role,['auth/me',undefined,role],r=>assert.deepEqual([r.user.email,r.user.role],[role+'@trozy.vn',want]));
}
denied(3,'Chưa đăng nhập','bootstrap',null,401);
check(3,'Tài khoản chưa xác minh',signup,async(r,{call})=>call('auth/login',profile,null,403));
for(const [role,allDevices,twice] of [[O,false,false],[T,false,true],[O,true,false],[T,true,false],[X,true,true]]){
  test(4,'Kết thúc phiên '+role+(allDevices?' trên mọi máy':' hiện tại')+(twice?' hai lần':''),async({call,login})=>{
    await login(role);
    await call('auth/logout',{allDevices},role);
    if(twice)await call('auth/logout',{},role);
    await call('auth/me',undefined,role,401);
    assert.ok((await get(call,'auth/me',role===O?T:O)).user);
  });
}
const change={currentPassword:'Trozy@2026',password:profile.password,confirmation:profile.password};
malformed(5,'auth/change-password',change,[['Sai mật khẩu hiện tại',{currentPassword:'x'}],['Xác nhận lệch',{confirmation:'other'}],['Mật khẩu ngắn',{password:'a',confirmation:'a'}]]);
check(5,'Đổi mật khẩu và đăng nhập lại',['auth/change-password',change],async(r,{call})=>{
  await call('auth/me',undefined,O,401); await call('auth/login',{email:'chu@trozy.vn',password:change.password},null);
});
check(5,'Đặt lại qua hộp thư cục bộ',['auth/forgot-password',{email:'thue@trozy.vn'},null],value('delivery','local-outbox'));
check(6,'Đổi tên và đọc lại',patch('auth/profile',{name:'An Thanh'}),async(r,{call})=>assert.equal((await get(call,'auth/me')).user.name,'An Thanh'));
malformed(6,'auth/profile',{},[['Tên ngắn',{name:'A'}],['Email sai',{email:'bad'}],['Trùng tài khoản',{email:'thue@trozy.vn'},409],['Điện thoại thiếu số',{phone:'090'}]],O,'PATCH');
for(const key of ['maintenance','general','email_invoices','emailNotifications']){
  check(7,'Tắt '+key,patch('auth/profile',{notificationPreferences:{[key]:false}},T),async(r,{call})=>
    assert.equal((await get(call,'auth/me',T)).user.notificationPreferences[key],false));
}
check(7,'Từ chối chuỗi thay cho boolean',patch('auth/profile',{notificationPreferences:{general:'false'}},T,400));
const property={name:'Trọ Mới',address:'51 Đường Số Một',floors:2};
check(8,'Tạo cơ sở hai tầng',record('properties',property),value('floors',2));
malformed(8,'properties',property,[['Tên trống',{name:' '}],['Địa chỉ trống',{address:''}],['Tầng âm',{floors:-1}]]);
check(8,'Người thuê không tạo cơ sở',record('properties',property,T,403));
const settings='settings/settings_property_01';
check(9,'Đổi nội quy',patch('properties/'+p,{rules:'Không ồn sau 22h'}),value('rules','Không ồn sau 22h'));
check(9,'Đổi ngày chốt',patch(settings,{billingDay:14}),value('billingDay',14));
check(9,'Ngày 32',patch(settings,{billingDay:32},O,400));
check(9,'Người thuê không sửa nội quy',patch('properties/'+p,{rules:'Thử'},T,403));
check(9,'Cơ sở khác giữ cấu hình',patch(settings,{billingDay:7}),async(r,{call})=>assert.equal((await get(call,'settings/settings_property_02')).billingDay,5));
all(10,'rooms',O,[
  ['Phòng đang thuê',r=>assert.equal(r.filter(x=>x.status==='occupied').length,4)],
  ['Còn ba phòng trống An Nhiên',r=>assert.equal(r.filter(x=>x.propertyId===p&&x.status==='vacant').length,3)],
  ['Phòng bảo trì',r=>assert.equal(r.find(x=>x.code==='203').status,'maintenance')],
  ['Bình Minh chỉ có B01',r=>assert.deepEqual(r.filter(x=>x.propertyId==='property_02').map(x=>x.code),['B01'])],
  ['Không lẫn cơ sở ngoài danh sách',r=>assert.deepEqual([...new Set(r.map(x=>x.propertyId))].sort(),[p,'property_02'])]
]);
all(11,'properties',T,[['Đúng cơ sở',r=>assert.deepEqual(r.map(x=>x.id),[p])],['Địa chỉ',r=>assert.match(r[0].address,/48 Đường/)],['Tên cơ sở',r=>assert.match(r[0].name,/An Nhiên/)],['Nội quy',r=>assert.ok(r[0].rules.length)]]);
denied(11,'Cơ sở không thuê','properties/property_02',T);
const room={propertyId,code:'F-99',area:18,capacity:2,price:2300000};
check(12,'Phòng mới ở trạng thái trống',record('rooms',room),value('status','vacant'));
malformed(12,'rooms',room,[['Trùng mã',{code:'101'},409],['Giá âm',{price:-1}],['Sức chứa 0',{capacity:0}],['Thiếu mã',{code:''}]]);
check(13,'Đưa vào bảo trì',patch('rooms/room_103',{status:'maintenance'}),value('status','maintenance'));
check(13,'Mở lại phòng sửa xong',patch('rooms/room_203',{status:'vacant'}),value('status','vacant'));
check(13,'Trạng thái không hợp lệ',patch('rooms/room_103',{status:'none'},O,400));
check(13,'Người thuê không đổi trạng thái',patch('rooms/'+roomId,{status:'maintenance'},T,403));
check(13,'Đang có hợp đồng',patch('rooms/'+roomId,{status:'vacant'},O,[400,409]));
views(14,'rooms',roomId,O,[['Xem đúng mã',value('code','101')],['Diện tích',value('area',24)],['Giá thuê',value('price',3500000)]]);
check(14,'Lịch sử hợp đồng phòng',['contracts'],list('roomId',roomId));
denied(14,'Không xem phòng chủ khác','rooms/'+roomId);
const person={propertyId,roomId:'room_103',name:'Lan Mai',phone:'0904567788'};
check(15,'Hồ sơ mới chờ hợp đồng',record('tenants',person),value('status','pending'));
malformed(15,'tenants',person,[['Thiếu tên',{name:''}],['Thiếu phòng',{roomId:''}],['Cơ sở không khớp',{propertyId:'property_02'}]]);
check(15,'Cập nhật người đại diện',patch('tenants/'+tenantId,{name:'An Thử'}),value('name','An Thử'));
const paper={roomId,collection:'tenants',id:tenantId,geminiConsent:true,source:'paper-contract'};
malformed(16,'paper-contract/extract',paper,[['Chưa đồng ý',{geminiConsent:false}],['Thiếu trang',{},422],['Không đúng nguồn',{source:'other'}],['Sai loại hồ sơ',{collection:'invoices'}]]);
check(16,'Người thuê không trích xuất',['paper-contract/extract',paper,T,403]);
const move={tenantId,people:[tenantId],roomId:'room_103',date:'2026-12-29',terms:'Chuyển sang phòng mới'};
check(17,'Xem trước không chuyển ngay',['occupancy/preview',move],async(r,{call})=>assert.equal((await get(call,'tenants/'+tenantId)).roomId,roomId));
malformed(17,'occupancy/preview',move,[['Phòng cũ',{roomId},[400,409]],['Phòng khác đang thuê',{roomId:'room_102'},[400,409]],['Ngày không có thật',{date:'2026-12-32'}],['Không có người chuyển',{people:[]}]]);
check(18,'Mời hồ sơ chưa liên kết',action('invite-tenant',{id:'tenant_02'}),r=>assert.ok(r.inviteCode||r.code));
check(18,'Người thuê không tự mời',action('invite-tenant',{id:tenantId},T,403));
check(18,'Chủ khác không mời',action('invite-tenant',{id:tenantId},X,404));
check(18,'Tài khoản đã gắn',['auth/link-tenant',{inviteCode:'123456'},T,[400,409]]);
check(18,'Người thuê thấy đúng liên kết',['auth/me',undefined,T],r=>assert.equal(r.user.tenantId,tenantId));
views(19,'tenants',tenantId,T,[['Đúng tên',value('name','Nguyễn Hoàng Nam')],['Đúng ngày vào',value('moveInDate','2026-07-01')],['Đang thuê',value('status','active')]]);
denied(19,'Hồ sơ khác','tenants/tenant_02',T);
check(19,'Không yêu cầu dữ liệu của người khác',action('privacy-submit',{tenantId:'tenant_02',fields:['phone']},T,403));
const contract={...site,startDate:'2027-07-01',endDate:'2028-06-30',deposit:0,rent:3500000};
check(20,'Tạo hợp đồng nháp',record('contracts',contract),value('status','draft'));
malformed(20,'contracts',contract,[['Ngày đảo',{endDate:'2027-03-01'}],['Tiền cọc âm',{deposit:-1}],['Tiền thuê âm',{rent:-1}],['Thiếu ngày nhận',{startDate:''}]]);
const renew={id,rent:4000000,terms:'Gia hạn thêm một năm',endDate:'2028-06-30',effectiveDate:'2027-07-01'};
check(21,'Gia hạn tăng phiên bản',action('contract-renew',renew),value('version',2));
malformed(21,'actions/contract-renew',renew,[['Thuê âm',{rent:-100}],['Ngày hết hạn sai',{endDate:'2027-02-31'}],['Ngày trước hợp đồng',{endDate:'2025-07-01'}]]);
check(21,'Người thuê không ký thay',action('contract-renew',renew,T,403));
const end={id,reason:'Kết thúc theo thỏa thuận',endDate:'2026-12-13'};
check(22,'Tạo biên bản khi chấm dứt',action('contract-end',end),r=>assert.ok(r.moveOutId));
check(22,'Thử lại không nhân biên bản',action('contract-end',end),async(r,{call})=>assert.equal((await call(...action('contract-end',end))).moveOutId,r.moveOutId));
check(22,'Người thuê không duyệt kết thúc',action('contract-end',end,T,403));
malformed(22,'actions/contract-end',end,[['Lý do trống',{reason:''}],['Ngày sai',{endDate:'2026-11-31'}]]);
all(23,'contracts',O,[['Nhận biết hạn gần nhất',r=>assert.equal(r.map(x=>x.endDate).sort()[0],'2026-11-15')],['Ba hồ sơ cùng hạn',r=>assert.equal(r.filter(x=>x.endDate==='2027-06-30').length,3)],['Lọc tháng không có hạn',r=>assert.equal(r.filter(x=>x.endDate.startsWith('2026-12')).length,0)],['Cơ sở trống',r=>assert.ok(!r.some(x=>x.propertyId==='property_02'))]]);
denied(23,'Không hiện hợp đồng của chủ khác','contracts/'+id);
check(24,'Xác nhận đúng phiên bản',action('contract-accept',{id,version:1},T),value('acceptedVersion',1));
malformed(24,'actions/contract-accept',{id},[['Thiếu phiên bản',{},[400,409]],['Bản khác',{version:2},409],['Hợp đồng phòng bên',{id:'contract_02',version:1},404]],T);
check(24,'Chủ không nhận thay',action('contract-accept',{id,version:1},O,403));
const ticket={...site,title:'Kiểm tra kỳ hóa đơn',body:'Xin kiểm tra giúp số tiền còn lại.'},request={...ticket,contractId,category:'renew'};
check(25,'Yêu cầu gia hạn',record('tickets',request,T),value('status','open'));
check(25,'Rút đề nghị',record('tickets',request,T),async(r,{call})=>assert.ok((await call(...action('contract-request-cancel',{id:r.id},T))).status!=='open'));
check(25,'Gửi lại đề nghị',record('tickets',request,T),async(r,{call})=>assert.equal((await call(...record('tickets',request,T))).id,r.id));
check(25,'Chủ không tạo thay',record('tickets',request,O,403));
check(25,'Ngày đề nghị đã qua',record('tickets',{...request,requestedDate:'2024-02-01'},T,400));

check(18,'Mời thiếu mã hồ sơ',action('invite-tenant',{},O,400));
const fixed={effectiveFrom:period+'-01',waterMethod:'fixed',waterFixedFee:49000,electricMethod:'fixed',electricFixedFee:40000};
const configure=call=>call(...patch(settings,fixed));
check(26,'Phí nước cố định',patch(settings,fixed),value('waterFixedFee',49000));
check(26,'Tính điện theo người',patch(settings,{electricMethod:'person',electricPersonRate:70000}),value('electricMethod','person'));
malformed(26,settings,{},[['Đơn giá âm',{electricRate:-1}],['Phương pháp lạ',{waterMethod:'x'}],['Phí âm',{waterFixedFee:-1}]],O,'PATCH');
const reading={propertyId,...bill,electricOld:1362,electricNew:1442,waterOld:120,waterNew:125};
check(27,'Chưa tự chốt',record('readings',reading),value('confirmed',false));
check(27,'Chốt sau kiểm tra',record('readings',reading),async(r,{call})=>assert.equal((await call(...action('reading-finalize',{id:r.id,confirmAnomaly:true}))).confirmed,true));
malformed(27,'readings',reading,[['Điện lùi',{electricNew:1300}],['Nước lùi',{waterNew:115}],['Thiếu tháng',{period:''}]]);
async function submit(call,utility='electric'){
  const f=await call(...record('files',{...site,name:'anh.png',type:'image/png',purpose:'meter',data:photo},T));
  return call('meter/submissions',{...bill,utility,photos:[{fileId:f.id}]},T,202);
}
for(const [name,who,change,status] of [
  ['Người thuê không duyệt',T,{},403],['Chưa xem ảnh',O,{imageChecked:false},400],
  ['Duyệt sai phiên bản',O,{version:999},409],['Giá trị điện lùi',O,{value:1300},400],
  ['Đã duyệt điện vẫn chờ nước',O,{},200],['Duyệt riêng nước',O,{value:125},200]
]){
  test(28,name,async({call,store})=>{
    const sub=await submit(call,change.value===125?'water':'electric');
    const before=await snap(call);
    assert.ok(!before.readings.some(r=>r.period===period&&r.roomId===roomId));
    await call('meter/submissions/'+sub.id+'/review',{decision:'approve',version:store.get('meterSubmissions',sub.id).version,
      value:1442,note:'Đối chiếu ảnh công tơ tại phòng.',imageChecked:true,...change},who,status);
    const rows=(await snap(call)).readings.filter(r=>r.period===period&&r.roomId===roomId);
    assert.equal(rows.length,status===200?1:0);
    assert.ok(!rows.some(r=>r.confirmed));
  });
}
all(29,'readings',T,[['Chỉ thấy phòng mình',r=>assert.deepEqual([...new Set(r.map(x=>x.roomId))],[roomId])],['Bốn kỳ đã xác nhận',r=>assert.equal(r.filter(x=>x.confirmed).length,4)],['Số điện cuối',r=>assert.equal(r.find(x=>x.period==='2026-10').electricNew,1362)],['Số nước cuối',r=>assert.equal(r.find(x=>x.period==='2026-10').waterNew,120)]]);
denied(29,'Không xem chỉ số phòng khác','readings/reading_1_10',T);
const fee={...site,period,amount:75000,type:'charge',reason:'Phí thay khóa',requestId:'lock-001'};
check(30,'Phụ phí gửi cùng lúc',record('charges',fee),async(r,{call})=>{
  const a=await Promise.all([call(...record('charges',fee)),call(...record('charges',fee))]);
  assert.ok(a.every(x=>x.id===r.id));assert.equal((await snap(call)).charges.length,1);
});
check(30,'Không ghi đè mã phụ phí',record('charges',fee),async(r,{call})=>call(...record('charges',{...fee,amount:76000},O,409)));
malformed(30,'charges',fee,[['Phí âm',{amount:-100}],['Lý do trống',{reason:''}],['Không khớp phòng',{roomId:'room_102'}]]);
all(31,'services',T,[['Dịch vụ cùng nhà',r=>assert.ok(r.length&&r.every(x=>x.propertyId===p))],['Internet 100 nghìn',r=>assert.equal(r.find(x=>x.name==='Internet').rate,100000)],['Vệ sinh theo người',r=>assert.equal(r.find(x=>x.name==='Vệ sinh').unit,'person')]]);
check(31,'Chi phí đúng người nhận',record('charges',fee),async(r,{call})=>assert.equal((await snap(call,T)).charges[0].amount,75000));
denied(31,'Dịch vụ cơ sở khác','services/service_wifi_property_02',T);
for(const [name,change,want] of [['Không thêm phí',{},3819000],['Thêm điều chỉnh',{adjustment:1},3819001],['Giảm trừ',{adjustment:-2000},3817000],['Không tính thuê',{rent:0},319000]]){
  test(32,name,async({call})=>{
    await configure(call);
    const draft=await call(...action('invoice-draft',{...bill,...change}));
    assert.equal(draft.total,want);assert.equal(draft.status,'draft');assert.ok(!(await snap(call,T)).invoices.some(x=>x.id===draft.id));
  });
}
check(32,'Chưa chốt công tơ',action('invoice-draft',bill,O,400));
for(const [name,change] of [['Đúng nội dung',null],['Chênh một đồng',{amount:75001}],['Đổi lý do',{reason:'Thay khóa khác'}],['Giảm phí',{amount:74000}],['Đổi thành giảm trừ',{type:'deduction'}]]){
  test(33,name,async({call})=>{
    await configure(call);
    const f=await call(...record('charges',fee));
    const draft=await call(...action('invoice-draft',bill));
    const {previewToken,total}=await call(...action('invoice-preview',{id:draft.id}));
    assert.equal(total,3894000);
    if(change)await call(...patch('charges/'+f.id,change));
    await call(...action('invoice-issue',{id:draft.id,previewToken},O,change?409:200));
    const saved=await get(call,'invoices/'+draft.id);
    assert.equal(saved.status,change?'draft':'issued');
    assert.equal((await snap(call,T)).invoices.some(x=>x.id===draft.id),!change);
  });
}
views(34,'invoices',invoiceId,T,[['Tiền thuê',value('rent',3500000)],['Đã thu',value('paid',2000000)],['Tổng phát hành',value('total',4037500)],['Đúng kỳ',value('period','2026-10')]]);
denied(34,'Không mở hóa đơn bên cạnh','invoices/HD-10-102',T);
const review={...ticket,submissionId:"review-duplicate-001",invoiceId,category:'Hóa đơn'};
check(35,'Yêu cầu rà soát',record('tickets',review,T),value('invoiceId',invoiceId));
check(35,'Gửi lặp không thêm yêu cầu',record('tickets',review,T),async(r,{call})=>assert.equal((await call(...record('tickets',review,T))).id,r.id));
for(const id of ['HD-10-102','HD-00-000'])check(35,'Từ chối '+id,record('tickets',{...review,invoiceId:id},T,[400,403,404]));
check(35,'Nội dung rỗng',record('tickets',{...review,body:''},T,400));
for(const [key,want] of [['bankAccount','0123456789'],['bankBin','970436'],['bankOwner','TRAN MINH ANH']]){
  all(36,'settings',T,[['Dữ liệu QR '+key,r=>assert.equal(r.find(x=>x.propertyId===p)[key],want)]]);
}
check(36,'BIN thiếu chữ số',patch(settings,{bankBin:'970'},O,400));
check(36,'Người thuê không sửa nơi nhận',patch(settings,{bankAccount:'111'},T,403));
const pay={invoiceId,amount:2037500,method:'cash',requestId:'receipt-t1'};
for(const [name,amount,paid,over] of [['Đúng nợ',2037500,4037500,0],['Trả một phần',300000,2300000,0],['Dư 10 đồng',2037510,4037500,10]]){
  check(37,name,action('payment-record',{...pay,amount}),async(r,{call})=>{
    assert.equal((await get(call,'invoices/'+invoiceId)).paid,paid);
    assert.equal(r.creditAmount,over);
  });
}
check(37,'Người thuê không ghi thu',action('payment-record',pay,T,403));
check(37,'Ghi thu bằng 0',action('payment-record',{...pay,amount:0},O,400));
check(38,'Nhắc nợ mở',action('debt-reminder-send',{invoiceId}),async(r,{call})=>assert.ok((await snap(call,T)).notifications.some(n=>n.body.includes(invoiceId))));
for(const paid of ['HD-09-101','HD-10-201'])check(38,'Chặn nhắc đã trả '+paid,action('debt-reminder-send',{invoiceId:paid},O,400));
check(38,'Không nhắc thay chủ',action('debt-reminder-send',{invoiceId},T,403));
check(38,'Cơ sở khác không nhắc',action('debt-reminder-send',{invoiceId},X,404));
const transfer={invoiceId,amount:105000,requestId:'reported-1'};
check(39,'Chỉ chờ đối soát',action('payment-report-transfer',transfer,T),async(r,{call})=>{
  assert.equal(r.status,'pending');assert.equal((await get(call,'invoices/'+invoiceId)).paid,2000000);
});
check(39,'Báo lại sau mất kết nối',action('payment-report-transfer',transfer,T),async(r,{call})=>assert.equal((await call(...action('payment-report-transfer',transfer,T))).id,r.id));
check(39,'Đã đủ tiền',action('payment-report-transfer',{...transfer,invoiceId:'HD-09-101'},T,400));
check(39,'Không báo cho phòng khác',action('payment-report-transfer',{...transfer,invoiceId:'HD-10-102'},T,404));
check(39,'Không báo số âm',action('payment-report-transfer',{...transfer,amount:-1},T,400));
const deposit={contractId,type:'refund',amount:100000,note:'Hoàn theo thỏa thuận',requestId:'refund-1'};
for(const type of ['receipt','deduction','refund'])test(40,'Gửi đồng thời '+type,async({call})=>{
  if(type==='receipt')await call(...action('deposit-record',deposit));
  const input={...deposit,type,requestId:'repeat-'+type};
  const [a,b]=await Promise.all([call(...action('deposit-record',input)),call(...action('deposit-record',input))]);
  assert.equal(a.id,b.id);
  assert.equal((await snap(call)).deposits.filter(d=>d.contractId===contractId).length,type==='receipt'?3:2);
});
check(40,'Không hoàn quá số cọc',action('deposit-record',{...deposit,amount:3500001},O,400));
check(40,'Người thuê không tự hoàn',action('deposit-record',deposit,T,403));
for(const [key,input,role,status] of [['create',{contractId,deductions:[]},O,[400,409]],['create',{contractId,deductions:[]},T,403],['create',{contractId,deductions:[]},X,404],['refund',{id:'unknown'},O,404],['respond',{id:'unknown',decision:'accept'},T,404]]){
  check(41,'Không quyết toán khi thiếu điều kiện '+key+' '+role,action('deposit-settlement-'+key,input,role,status));
}
const row='transactions/expense_02';
for(const [name,method,expectedVersion,status] of [['Ghi đè cũ','PATCH',1,409],['Xóa bản cũ','DELETE',1,409],['Xóa bản mới','DELETE',2,200],['Sửa bản mới','PATCH',2,200]]){
  test(42,name,async({call})=>{
    const r=await call(...patch(row,{expectedVersion:1,amount:525000}));
    assert.equal(r.version,2);
    await call(row,{expectedVersion,amount:450000},O,status,method);
    const saved=(await snap(call)).transactions.find(x=>x.id==='expense_02');
    assert.equal(saved?.amount,status===409?525000:method==='PATCH'?450000:undefined);
  });
}
check(42,'Bút toán tự động không sửa',action('payment-record',pay),async(r,{call})=>{
  const entry=(await snap(call)).transactions.find(x=>x.sourceId===r.id);
  await call(...patch('transactions/'+entry.id,{amount:12},O,400));
});

const btn=(p,name)=>p.getByRole('button',{name,exact:true}).first();
const body=p=>p.locator('#main-content');
const ask=(call,question,who=O)=>call('extensions/B01',{question,propertyId},who).then(x=>x.result);
for(const [name,from,to] of [['Đảo ngày','2026-10-31','2026-10-01'],['Không giao dịch','2024-01-01','2024-01-31'],['Đủ tháng','2026-10-01','2026-10-31'],['Đúng một ngày','2026-10-18','2026-10-18'],['Ranh giới tháng','2026-09-30','2026-10-18']]){
  test(43,name,async({page})=>{
    const a=await page(O,'transactions');
    await a.getByLabel('Từ ngày').fill(from);
    await a.getByLabel('Đến ngày').fill(to);
    const csv=btn(a,'Xuất sổ thu chi');
    const valid=to==='2026-10-18'||from==='2026-10-01';
    for(const b of [csv,btn(a,'Xuất Excel'),btn(a,'In / lưu PDF')])assert.equal(await b.isEnabled(),valid);
    if(valid){
      const [download]=await Promise.all([a.waitForEvent('download'),csv.click()]);
      assert.ok(download.suggestedFilename().includes(from+'_'+to));
      assert.match(readFileSync(await download.path(),'utf8'),/Thay khóa cổng ra vào/);
    }
  });
}
for(const [width,needle] of [[320,'Hỗ trợ'],[390,'Phòng đang thuê'],[768,'Nguyễn Hoàng Nam'],[1280,'101'],[1440,'Yêu cầu của bạn']]){
  test(44,'Cổng người thuê '+width,async({call,page})=>{
    const code='D'.repeat(64);
    await call(...record('tickets',{...ticket,title:'Kiểm tra mã '+code},T));
    const a=await page(T,'dashboard',width);
    await body(a).getByText(code,{exact:false}).first().waitFor();
    const text=await body(a).innerText();
    assert.ok(text.includes(needle),needle);assert.ok(!text.includes('Trần Thu Hà'));
    assert.equal(await a.evaluate(()=>document.documentElement.scrollWidth),width);
  });
}
const issue={...site,title:'Máy lạnh rò nước',description:'Máy lạnh rò nước vào buổi tối.',category:'Điện lạnh'};
check(45,'Gửi sự cố',record('issues',issue,T),value('status','new'));
malformed(45,'issues',issue,[['Mô tả ngắn',{description:'ít'}],['Tên trống',{title:''}],['Mô tả quá dài',{description:'x'.repeat(5001)}],['Tiêu đề quá dài',{title:'X'.repeat(151)}]],T);
check(46,'Cảnh báo ưu tiên',['extensions/B04',{roomId,description:'Ổ cắm bốc khói, có tia lửa và mùi khét.'},T],r=>assert.equal(r.result.priority,'urgent'));
check(46,'Không tự sửa phiếu',['extensions/B04',issue,T],async(r,{call})=>{
  assert.equal((await get(call,'issues/issue_01',T)).status,'progress');
  assert.ok(r.result.category);
});
malformed(46,'extensions/B04',issue,[['Sai tài sản',{assetId:'asset_1'},403],['Phòng khác',{roomId:'room_102'},403],['Mô tả trống',{description:''}]],T);
const resolve={id:'issue_01',status:'resolved',resolution:'Đã khắc phục rò nước',cost:42000};
check(47,'Hoàn tất sửa',action('issue-transition',resolve),value('cost',42000));
check(47,'Ghi chi theo phiếu',action('issue-transition',{...resolve,recordExpense:true}),async(r,{call})=>assert.equal((await snap(call)).transactions.filter(x=>x.sourceId===r.id).length,1));
check(47,'Chủ không đóng thay',action('issue-transition',{...resolve,status:'closed'},O,403));
check(47,'Người thuê không tự giải quyết',action('issue-transition',resolve,T,403));
check(47,'Chi phí âm',action('issue-transition',{...resolve,cost:-1},O,400));
for(const rating of [0,1,5,6,undefined]){
  test(48,'Đóng sự cố với điểm '+(rating??'bỏ qua'),async({call})=>{
    await call(...action('issue-transition',resolve));
    const invalid=rating===0||rating===6;
    await call(...action('issue-transition',{id:resolve.id,status:'closed',rating},T,invalid?400:200));
    const row=await get(call,'issues/issue_01',T);
    assert.equal(row.status,invalid?'resolved':'closed');if(!invalid)assert.equal(row.rating,rating);
  });
}
const asset={propertyId,roomId,code:'AC-QA',name:'Điều hòa phòng'};
check(49,'Lưu tài sản mới',record('assets',asset),value('code','AC-QA'));
malformed(49,'assets',asset,[['Thiếu mã',{code:''}],['Trùng mã khác hoa thường',{code:'ml-1'},409],['Sai cơ sở',{propertyId:'property_02'}],['Giá âm',{price:-5000}]]);
const hand={...site,contractId,type:'move_in',date:'2026-11-10',condition:'Tình trạng phòng tốt'};
check(50,'Biên bản đã xác nhận',['handovers/handover_01',undefined,T],value('status','confirmed'));
check(50,'Không đổi biên bản đã duyệt',patch('handovers/handover_01',{condition:'Mới'},O,[400,409]));
denied(50,'Cơ sở khác không xem','handovers/handover_01');
check(50,'Người thuê không tạo thay',record('handovers',hand,T,403));
check(50,'Thiếu tình trạng phòng',record('handovers',{...hand,condition:''},O,400));
for(const mode of ['room','record','owner','tenant','feedback']){
  test(51,'Bàn giao ra · '+mode,async({call})=>{
    const {moveOutId:id}=await call(...action('contract-end',end));
    if(mode==='room')return assert.equal((await get(call,'rooms/'+roomId)).status,'handover');
    if(mode==='record')return assert.equal((await get(call,'handovers/'+id,T)).type,'move_out');
    await call(...patch('handovers/'+id,{date:end.endDate,condition:'Kiểm kê máy lạnh và cửa phòng'}));
    const owner=await call(...action('handover-confirm',{id}));
    if(mode==='owner')return assert.ok(owner.landlordConfirmedAt&&!owner.tenantAcceptedAt);
    if(mode==='feedback')return call(...action('handover-feedback',{id,reason:'Cần kiểm kê lại',note:'Cần kiểm kê lại',body:'Cần kiểm kê lại'},T));
    const done=await call(...action('handover-confirm',{id},T));
    assert.equal(done.status,'confirmed');
  });
}
for(const stage of ['active','pending','handover','unpaid','complete']){
  test(52,'Kiểm tra điều kiện trả phòng · '+stage,async({call})=>{
    const close=status=>call(...action('tenancy-close',{id},O,status));
    if(stage==='active')return close([400,409]);
    await configure(call);
    if(stage==='complete')await call(...action('payment-record',pay));
    const {moveOutId}=await call(...action('contract-end',end));
    if(stage==='pending')return close(409);
    await call(...patch('handovers/'+moveOutId,{date:end.endDate,condition:'Đã kiểm kê, đủ tài sản'}));
    for(const role of [O,T])await call(...action('handover-confirm',{id:moveOutId},role));
    if(stage==='handover')return close(409);
    const input={roomId,contractId,period:'2026-12',finalInvoice:true,rent:0,serviceItems:[]};
    const preview=await call(...action('invoice-preview',input));
    await call(...action('invoice-issue',{...input,adjustment:-preview.total}));
    if(stage==='unpaid')return close(409);
    const plan=await call(...action('deposit-settlement-create',{contractId,deductions:[]}));
    await call(...action('deposit-settlement-respond',{id:plan.id,decision:'accept'},T));
    await call(...action('deposit-settlement-refund',{id:plan.id}));
    await close(200);
    assert.equal((await get(call,'contracts/'+id)).status,'ended');
    assert.equal((await get(call,'tenants/'+tenantId)).status,'left');
  });
}
const msg={propertyId,scope:'rooms',roomIds:[roomId],title:'Lịch vệ sinh',body:'Dọn sân lúc 9 giờ sáng.'};
check(53,'Thông báo đúng phòng',action('notification-send',msg),async(r,{call})=>assert.ok((await snap(call,T)).notifications.some(n=>n.id===r.notification.id)));
malformed(53,'actions/notification-send',msg,[['Danh sách trống',{roomIds:[]}],['Phòng khác cơ sở',{roomIds:['room_b01']}],['Nội dung rỗng',{body:''}],['Tiêu đề ngắn',{title:'X'}]]);
for(const [role,kind] of [[O,'invoice'],[T,'invoice'],[O,'contract'],[T,'contract'],[T,'general']]){
  test(54,'Tải lại không lặp nhắc lịch '+kind+' '+role,async({call})=>{
    const find=async()=>(await snap(call,role)).notifications.filter(n=>n.kind===kind).map(x=>x.id).sort();
    const ids=await find();assert.deepEqual(await find(),ids);
    assert.equal(ids.length,new Set(ids).size);
    if(kind==='invoice')assert.ok(ids.length);
  });
}
for(const [key,role] of [['notice_01',T],['notice_02',T],['notice_01',O]]){
  check(55,'Đọc lại '+role+' '+key,action('notification-read',{id:key},role),async(r,{call})=>{
    const second=await call(...action('notification-read',{id:key},role));
    assert.deepEqual(second.readBy,r.readBy);assert.ok(r.readBy.length);
  });
}
check(55,'Không đánh dấu thông báo ngoài cơ sở',action('notification-read',{id:'notice_01'},X,404));
check(55,'Mã không tồn tại',action('notification-read',{id:'unknown'},T,404));
check(56,'Phiếu mới mở',record('tickets',ticket,T),value('status','open'));
check(56,'Phản hồi đầu tiên',record('tickets',ticket,T),r=>assert.equal(r.messages[0].body,ticket.body));
check(56,'Chủ không tạo thay',record('tickets',ticket,O,403));
malformed(56,'tickets',ticket,[['Thiếu nội dung',{body:''}],['Thiếu tiêu đề',{title:''}]],T);
const reply={id:'ticket_01',body:'Đã tiếp nhận phản ánh.',requestId:'reply-s01'};
check(57,'Trả lời một lần',action('ticket-reply',reply),value('status','open'));
check(57,'Thử gửi lại trả lời',action('ticket-reply',reply),async(r,{call})=>assert.equal((await call(...action('ticket-reply',reply))).messages.length,2));
check(57,'Bắt đầu xử lý',action('ticket-transition',{id:reply.id,status:'progress'}),value('status','progress'));
check(57,'Trả lời trống',action('ticket-reply',{...reply,body:''},O,400));
check(57,'Chủ khác không trả lời',action('ticket-reply',reply,X,404));
const doc={propertyId,name:'Quy tắc chung',category:'rules',visibility:'all',content:'Giữ khu vực chung sạch sẽ.'};
check(58,'Tài liệu mới',record('documents',doc),value('version',1));
check(58,'Sửa thành bản hai',patch('documents/document_rules',{content:doc.content}),value('version',2));
malformed(58,'documents',doc,[['Thiếu tên',{name:''}],['Nhóm không hợp lệ',{category:'x'}],['Phạm vi lạ',{visibility:'x'}]]);
views(59,'documents','document_rules',T,[['Tài liệu chung',value('visibility','all')],['Nội quy còn hiệu lực',r=>assert.match(r.content,/22:00/)]]);
check(59,'Hợp đồng cá nhân',['documents/document_contract',undefined,T],value('tenantId',tenantId));
denied(59,'Ngoài cơ sở','documents/document_contract');
check(59,'Ẩn tài liệu chủ nhà',record('documents',{...doc,visibility:'landlord'}),async(r,{call})=>call('documents/'+r.id,undefined,T,404));
const bike={...site,plate:'59X1-55661',type:'Xe máy',fee:45000};
check(60,'Xe chờ duyệt',record('vehicles',bike,T),value('status','pending'));
check(60,'Xe do chủ thêm',record('vehicles',bike),value('status','active'));
check(60,'Ngừng xe từ kỳ sau',['vehicles/vehicle_01',{},O,200,'DELETE'],async(r,{call})=>assert.ok((await get(call,'vehicles/vehicle_01')).discontinuedFrom));
malformed(60,'vehicles',bike,[['Thiếu biển số',{plate:''}],['Phí âm',{fee:-1}]]);
const booking={date:'2027-01-15',amenityId:'amenity_01',startTime:'08:00',endTime:'09:00'};
check(61,'Đúng 60 phút',record('bookings',booking,T),value('status','confirmed'));
malformed(61,'bookings',booking,[['Dư một phút',{endTime:'09:01'}],['Giờ đảo',{endTime:'07:00'}],['Giờ ngoài ngày',{endTime:'24:00'}]],T);
check(61,'Chồng một phút',record('bookings',booking,T),async(r,{call})=>call(...record('bookings',{...booking,startTime:'08:59',endTime:'09:59'},T,409)));

for(const key of ['Tên cơ sở','Phân bổ','Dư nợ','Tệp đã lọc','Đảo ngày']){
  test(62,key,async({page})=>{
    const a=await page(O,'reports');
    await a.getByLabel('Từ ngày').fill(key==='Đảo ngày'?'2026-11-01':'2026-10-01');
    await a.getByLabel('Đến ngày').fill('2026-10-31');
    if(key==='Đảo ngày')return assert.equal(await btn(a,'CSV').isDisabled(),true);
    const [file]=await Promise.all([a.waitForEvent('download'),btn(a,'CSV').click()]);
    const rows=readFileSync(await file.path(),'utf8').trim().split('\n');
    if(key==='Tên cơ sở')assert.match(rows[1],/An Nhiên/);
    if(key==='Phân bổ')assert.match(rows[0],/phân bổ vào hóa đơn/);
    if(key==='Dư nợ')assert.equal(rows[1].split(',')[5],'"12424500"');
    if(key==='Tệp đã lọc')assert.match(file.suggestedFilename(),/2026-10-01-2026-10-31/);
  });
}
all(63,'invoices',T,[['Tháng 10 còn nợ',r=>assert.equal(r.find(x=>x.period==='2026-10').paid,2000000)],['Bốn kỳ',r=>assert.equal(r.length,4)],
  ['Kỳ 9 đã thu đủ',r=>{const i=r.find(x=>x.period==='2026-09');assert.equal(i.paid,i.total);}],
  ['Chỉ phòng 101',r=>assert.deepEqual([...new Set(r.map(x=>x.roomId))],[roomId])],
  ['Không gộp hóa đơn nháp',r=>assert.ok(r.every(x=>x.status==='issued'))]]);
// UC64 is a research extension. These assert unavailability and absence of side effects, never a prediction.
for(const [role,input] of [[O,{}],[O,{propertyId}],[O,{period}],[X,{}],[T,{roomId}]]){
  test(64,'B05 chưa phát hành '+role+' '+JSON.stringify(input),async({call})=>{
    const before=await get(call,'bootstrap',role);
    assert.equal(before.capabilities.B05,false);
    await call('extensions/B05',input,role,501);
    assert.deepEqual((await snap(call,role)).invoices,before.data.invoices);
  });
}
check(65,'Đặt ngưỡng cảnh báo',patch(settings,{anomalyThreshold:71}),value('anomalyThreshold',71));
check(65,'Đổi lịch nhắc',patch(settings,{notificationDays:6}),value('notificationDays',6));
malformed(65,settings,{},[['Ngày âm',{notificationDays:-1}],['Ngày chốt 0',{billingDay:0}],['Ngưỡng âm',{anomalyThreshold:-1}]],O,'PATCH');
const batch={collection:'rooms',propertyId,rows:[room]};
for(const [name,item,want] of [['Mã mới',room,1],['Mã đã có',{...room,code:'101'},0],['Giá âm',{...room,price:-2},0],['Thiếu mã',{...room,code:''},0]]){
  check(66,name,['import/preview',{...batch,rows:[item]}],async(r,{call})=>{
    assert.equal(r.valid.length,want);assert.equal((await snap(call)).rooms.length,9);
  });
}
check(66,'Nhập một lần',['import',batch],async(r,{call})=>assert.equal((await call('import/preview',batch)).valid.length,0));
const selection={propertyId,operation:'export',collections:['rooms']};
check(67,'Xuất 8 phòng',['export/preview',selection],value('counts',{rooms:8}));
check(67,'Tệp chỉ có phòng',['export/preview',selection],async(r,{call})=>{
  const {data}=await call('export/download',{...selection,revision:r.revision});
  assert.equal(data.rooms.length,8);assert.equal(data.tenants,undefined);
});
check(67,'Hết hạn khi sửa dữ liệu',['export/preview',selection],async(r,{call})=>{
  await call(...patch('rooms/room_103',{description:'Thay đổi sau xem trước'}));
  await call('export/download',{...selection,revision:r.revision},O,409);
});
check(67,'Chọn rỗng',['export/preview',{...selection,collections:[]},O,400]);
check(67,'Không cho người thuê xuất',['export/preview',selection,T,403]);
for(const [key,v] of [['billingDay',7],['anomalyThreshold',68],['notificationDays',4]]){
  check(68,'Nhật ký sửa '+key,patch(settings,{[key]:v}),async(r,{call})=>{
    const {records}=await get(call,'audits?propertyId='+p);
    assert.ok(records.some(x=>x.recordId===r.id&&x.changes?.some(c=>c.field===key)));
  });
}
check(68,'Người thuê không xem nhật ký',['audits?propertyId='+p,undefined,T,[200,403]],r=>assert.ok(r.error||!r.records.length));
check(68,'Chủ khác không xem nhật ký',['audits?propertyId='+p,undefined,X,[200,403,404]],r=>assert.ok(r.error||!r.records.length));
const stats='extensions/B02';
for(const [room,count] of [[roomId,4],['room_102',3],['room_201',4],['room_301',2],['room_103',0]]){
  check(69,'Số kỳ phân tích '+room,[stats,{roomId:room}],r=>assert.equal(r.result.summary.readingsAnalyzed,count));
}
check(70,'Không có đột biến giả',[stats,{roomId}],r=>assert.ok(!r.result.alerts.some(x=>x.kind==='spike')));
check(70,'Không xem phòng khác',[stats,{roomId:'room_102'},T,403]);
check(70,'Không dùng số chưa chốt',record('readings',{...reading,electricNew:1892}),async(r,{call})=>{
  assert.equal((await call(stats,{roomId})).result.summary.readingsAnalyzed,4);
});
for(const utility of ['electric','water']){
  test(70,'Phát hiện tăng bất thường '+utility,async({call})=>{
    const row=await call(...record('readings',{...reading,[utility+'New']:utility==='electric'?1892:195}));
    await call(...action('reading-finalize',{id:row.id,confirmAnomaly:true}));
    const {result}=await call(stats,{roomId});
    assert.ok(result.alerts.some(x=>x.kind==='spike'&&x.period===period&&x.utility===utility));
  });
}
for(const [q,ref] of [['Giải thích hóa đơn mới nhất của tôi',invoiceId],['Công nợ phòng 101 tháng 10/2026',invoiceId],['Công nợ phòng 102 tháng 10/2026',null],['Công nợ tháng 09/2026',null],['Công nợ phòng 101 + 102',null]]){
  test(71,q,async({call})=>{
    const r=await ask(call,q,T);
    assert.ok(r.answer.length);assert.deepEqual(r.sources.map(s=>s.id),ref?[ref]:[]);
  });
}
for(const [q,expect] of [['Phòng nào còn trống?',3],['Công nợ P 101 tháng 10/2026',1],['Công nợ phòng 101 đến 102',0],['Công nợ phòng 101 T9/2026',0],['Công nợ phòng 101 09-2026',0],['Công nợ phòng 101 + 102',0],['Công nợ phòng 102 tháng 10/2026',1]]){
  test(72,q,async({call})=>{
    const r=await ask(call,q);
    assert.equal(r.sources.length,expect);
    if(!expect)assert.ok(!r.answer.includes('2.037.500'));
    if(expect===1)assert.equal(r.sources[0].id,q.includes('102')?'HD-10-102':invoiceId);
    if(expect===3)assert.deepEqual(r.sources.map(x=>x.id).sort(),['room_103','room_202','room_302']);
  });
}
for(const [q,role,want] of [['Soạn nhắc nợ phòng 101 tháng 10/2026',O,[roomId]],['Soạn nhắc nợ tháng 09/2026',O,null],
  ['Soạn nhắc nợ phòng 101 tháng 10/2026',T,null],['Soạn nhắc nợ phòng 101 đến 102',O,null],['Soạn nhắc nợ phòng 102 tháng 10/2026',O,['room_102']]]){
  test(73,q+' '+role,async({call})=>{
    const before=(await snap(call)).notifications.length;
    const r=await ask(call,q,role);
    assert.deepEqual(r.draft?.roomIds??null,want);
    assert.equal((await snap(call)).notifications.length,before);
    if(want)assert.equal(r.draft.debtItems[0].balance,want[0]===roomId?2037500:4815500);
  });
}
await run('independent');
