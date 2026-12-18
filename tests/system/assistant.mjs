import {scenario,run} from './harness.mjs';
import assert from 'node:assert/strict';

const ask=async(call,question,input={},role='chu')=>(await call('extensions/B01',{propertyId:'property_01',question,...input},role)).result;
const invoiceId='HD-10-101';
const debt='Công nợ phòng 101 tháng 10/2026';
for(const [question,expected,source] of [
  ['Sự cố chưa xong phòng 101',/Máy lạnh chảy nước/,'issue_01'],
  ['Lịch sử sửa chữa phòng 102',/Vòi nước rò rỉ/,'issue_02'],
  ['Hợp đồng phòng 101',/3.500.000/,'contract_01'],
  ['Hợp đồng sắp hết hạn',/đang hiệu lực/],
  ['Quy định về giờ giấc',/22:00/,'document_rules'],
  ['Tiền cọc phòng 101',/đã khấu trừ/],
  ['Thu chi tháng 10/2026',/Tiền thanh toán thực nhận/],
  ['Tiền trả dư phòng 101',/hiện còn 0/],
  ['Số điện nước phòng 101 tháng 10/2026',/kWh/ ,invoiceId],
  ['Số điện phòng 101 tháng 05/2025',/Chưa có/],
  ['So sánh hóa đơn phòng 101 tháng 10/2026 và tháng 09/2026',/so với|Chưa có đủ/ ,invoiceId],
  ['Tiêu thụ điện tháng 10/2026',/nhiều hóa đơn/],
  ['Công nợ tháng 13/2026',/kiểm tra lại kỳ/],
  ['Thực thu tháng 10/2026 và tháng 11/2026',/chọn một kỳ/],
  ['HD-10-101 và HD-10-102',/một mã hóa đơn/],
  ['Giải thích hóa đơn HD-10-999',/không tìm thấy/],
  ['Giải thích hóa đơn HD-10-101',/2.037.500/,invoiceId],
  ['Tổng số phòng đang thuê',/phòng/],
  ['Hóa đơn tháng 10/2026',/đã phát hành/],
  ['Thông tin sân vườn?',/chưa xác định/],
]){
  scenario(72,question,async({call})=>{
    const result=await ask(call,question);
    assert.match(result.answer,expected);
    if(source)assert.ok(result.sources.some(s=>s.id===source));
    if(question.includes('101'))assert.ok(!result.sources.some(s=>s.id==='HD-10-102'));
  });
}
scenario(71,'Hỏi tiếp theo kỳ của người thuê',async({call})=>{
  const r=await ask(call,'Vậy số điện nước bao nhiêu?',{history:[{role:'user',content:debt}]},'thue');
  assert.deepEqual(r.sources.map(s=>s.id),[invoiceId]);assert.match(r.answer,/kWh/);
});
scenario(72,'Tiền dư thực nhận không bị nhầm thành công nợ',async({call})=>{
  await call('actions/payment-record',{invoiceId,amount:2287500,method:'cash'});
  assert.match((await ask(call,'Trả dư phòng 101')).answer,/250.000/);
  assert.match((await ask(call,debt)).answer,/0\s*₫/);
});
scenario(72,'So sánh hai kỳ phát hành cùng lượt thuê',async({call})=>{
  const roomId='room_101',period='2026-11';
  await call('settings/settings_property_01',{effectiveFrom:'2026-11-01',electricMethod:'fixed',waterMethod:'fixed',electricFixedFee:40000,waterFixedFee:49000},'chu',200,'PATCH');
  const draft=await call('actions/invoice-draft',{roomId,period});
  await call('actions/invoice-issue',{id:draft.id});
  const result=await ask(call,'So sánh hóa đơn phòng 101 tháng 11/2026 và tháng 10/2026');
  // Historical demo bills have no contract ID. Linking them to the current lease is unsafe.
  assert.match(result.answer,/Chưa có đủ/);
  const next=await call('actions/invoice-draft',{roomId,period:'2026-12'});
  await call('actions/invoice-issue',{id:next.id});
  const matched=await ask(call,'So sánh hóa đơn phòng 101 tháng 12/2026 và tháng 11/2026');
  assert.match(matched.answer,/không đổi/);
  assert.deepEqual(matched.sources.map(s=>s.id).sort(),[next.id,draft.id].sort());
});

// Intercept only the model boundary. All app requests still go through the local HTTP server.
const localFetch=globalThis.fetch;
const valid={intro:'Đây là công nợ cần kiểm tra.',sourceIds:['invoices:'+invoiceId]};
const reply=data=>Response.json({candidates:[{content:{parts:[{text:JSON.stringify(data)}]},finishReason:'STOP'}]});
const failures={
  'hết lượt':()=>Response.json({error:{message:'quota'}},{status:429,headers:{'retry-after':'2'}}),
  'bận':()=>new Response('',{status:503}),
  'mất model':()=>new Response('',{status:404}),
  'không có quyền':()=>new Response('',{status:403}),
  'chuyển hướng':()=>new Response('',{status:302}),
  'không phải JSON':()=>new Response('...'),
  'thiếu dữ liệu':()=>Response.json({candidates:[]}),
  'sai nguồn':()=>reply({...valid,sourceIds:['invoices:HD-10-102']}),
  'sai tiền':()=>reply({...valid,intro:'Bạn cần thanh toán 998877 đồng.'}),
  'lỗi mạng':()=>{throw Error('Offline');},
  'quá dài':()=>new Response('x'.repeat(1500000)),
};
let seq=0;
async function provider(respond,fn,models=1){
  const seen=[];
  const name='gemini-qa-'+(++seq);
  Object.assign(process.env,{TROZY_AI_ENABLED:'true',GEMINI_API_KEY:'test-only-'+seq,GEMINI_MODELS:Array.from({length:models},(_,i)=>name+'-'+i).join(','),TROZY_GEMINI_API_MODE:'studio',TROZY_GEMINI_ROTATION_MODE:'failover'});
  globalThis.fetch=async(url,init)=>{
    if(new URL(url.url||url).hostname!=='generativelanguage.googleapis.com')return localFetch(url,init);
    seen.push({url:String(url),init});
    return respond(seen.length);
  };
  try{
    await fn(seen);
    assert.ok(seen.length);
    for(const {url,init} of seen){
      assert.ok(url.includes(name));
      assert.equal(init.redirect,'manual');
      assert.ok(!init.body.includes('HD-10-102'));
    }
  }finally{
    globalThis.fetch=localFetch;
    Object.assign(process.env,{TROZY_AI_ENABLED:'false',GEMINI_API_KEY:'',GEMINI_MODELS:''});
  }
}
for(const [label,respond] of Object.entries(failures)){
  scenario(71,'Tra cứu khi dịch vụ '+label,async({call})=>provider(respond,async()=>{
    const r=await ask(call,debt,{},'thue');
    assert.equal(r.engine,'local');assert.ok(r.warnings.length);
    assert.match(r.answer,/2.037.500/);assert.doesNotMatch(r.answer,/998877/);
    assert.deepEqual(r.sources.map(s=>s.id),[invoiceId]);
  }));
}
for(const reason of ['hết lượt','bận','mất model']){
  scenario(71,'Đổi mô hình khi '+reason,async({call})=>provider(i=>i===1?failures[reason]():reply(valid),async seen=>{
    const result=await ask(call,debt,{},'thue');
    assert.equal(seen.length,2);
    assert.notEqual(seen[0].url,seen[1].url);
    assert.equal(result.engine,'gemini');assert.match(result.answer,/2.037.500/);
    assert.ok(result.answer.includes(valid.intro));
    const status=await call('ai/status');
    assert.doesNotMatch(JSON.stringify(status),/test-only-/);
  },2));
}
scenario(46,'Phân loại bên ngoài không được hạ ưu tiên khẩn',async({call})=>provider(()=>reply({
  category:'Khác',priority:'low',confidence:85,reasons:['Ghi nhận yêu cầu'],suggestedTitle:'Cần kiểm tra',suggestedSteps:[]
}),async()=>{
  const {result}=await call('extensions/B04',{roomId:'room_101',description:'Ổ cắm bốc khói, có tia lửa và mùi khét.'},'thue');
  assert.equal(result.priority,'urgent');assert.equal(result.engine,'gemini');
}));
scenario(73,'Dịch vụ soạn sai loại thông báo không tự gửi',async({call})=>provider(()=>reply({kind:'contract',title:'Sai loại',body:'Đã gửi cho toàn bộ cơ sở'}),async()=>{
  const count=async()=>(await call('bootstrap')).data.notifications.length,before=await count();
  const r=await ask(call,'Soạn nhắc nợ phòng 101 tháng 10/2026');
  assert.equal(r.engine,'local');assert.equal(r.draft.kind,'invoice');assert.equal(await count(),before);
}));
await run('assistant');
