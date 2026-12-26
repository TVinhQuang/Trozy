import './role-document.mjs';
import {afterEach, it, expect, vi} from 'vitest';
import {createElement as h} from 'react';
import {render, fireEvent, cleanup, screen, waitFor, within} from '@testing-library/react';
import {AppContext} from '../../src/frontend/context.tsx';
import {MeterSubmissionsPanel} from '../../src/frontend/meter-submissions-panel.tsx';
import {MeterUsageSummary,MeterAutomaticPanel,meterAutomaticResultMatches} from '../../src/frontend/meter-automatic-panel.tsx';

// Replace only camera/file selection. The real panel constructs and submits the request.
vi.mock('../../src/frontend/meter-evidence-capture.tsx',()=>({
  MeterEvidenceCapture:({onChange})=>h('button',{type:'button',onClick:()=>onChange([
    {fileId:'photo-a'}, {fileId:'photo-b'},
  ])},'Chọn hai ảnh'),
}));
afterEach(cleanup);
const base={id:'set',photos:[{fileId:'a'},{fileId:'b'}],version:2,propertyId:'p',roomId:'r',period:'2026-11',
  status:'pending',createdAt:'2026-11-03',utility:'electric'};
function mount(role,rows=[base],enabled=false,transport,readings=[]){
  const data={rooms:[{id:'r',code:'101',propertyId:'p'},{id:'next',code:'102',propertyId:'p'}],
    properties:[{id:'p',name:'Cơ sở'}],readings,meterSubmissions:rows,
    tenants:[{id:'t',userId:'u',roomId:'r',status:'active'}]};
  const ctx={data,user:{id:'u',role},propertyId:'p',bootstrap:{capabilities:{meterReader:enabled}},
    notify:vi.fn(),refresh:vi.fn(async()=>{})};
  const send=transport||vi.fn(async()=>Response.json(base));
  vi.stubGlobal('fetch',send);
  render(h(AppContext.Provider,{value:ctx},h(MeterSubmissionsPanel)));
  return {send,...ctx};
}
const click=name=>fireEvent.click(screen.getByRole('button',{name}));
const change=(field,value)=>fireEvent.change(field,{target:{value}});
const body=(send,i=0)=>JSON.parse(send.mock.calls[i][1].body);
const approval=()=>screen.getByRole('button',{name:/Xác minh chỉ số này/});
const note='Đã đối chiếu ảnh gốc và kiểm tra';
const fail=()=>Response.json({error:'Ảnh không còn hiệu lực'},{status:409});

it('UC29 · chụp lại đúng kỳ, chỉ gửi ảnh và ghi chú, giữ ảnh khi lỗi',async()=>{
  const {send,refresh}=mount('tenant',[{...base,status:'rejected',rejectionReason:'Bị lóa'}]);
  click('Chụp lại');
  const modal=within(screen.getByRole('dialog'));
  expect(modal.getByLabelText(/Kỳ gửi ảnh/).value).toBe(base.period);
  expect(modal.queryByRole('spinbutton')).toBeNull();
  change(modal.getByRole('textbox'),'Chụp lại theo yêu cầu');
  click('Chọn hai ảnh');
  send.mockResolvedValueOnce(fail());
  click(/Gửi 2 ảnh/);
  await screen.findByRole('alert');
  expect(refresh).not.toHaveBeenCalled();
  click(/Gửi 2 ảnh/);
  await waitFor(()=>expect(refresh).toHaveBeenCalledOnce());
  expect(body(send)).toEqual(body(send,1));
  expect(body(send)).toEqual({utility:'electric',roomId:'r',period:base.period,note:'Chụp lại theo yêu cầu',
    photos:[{fileId:'photo-a'},{fileId:'photo-b'}]});
});

const suggestion=(extra={})=>({
 id:'vision-result',fileId:'a',submissionVersion:2,submissionId:'set',status:'ready',
 engine:'gemini-vision',requiresConfirmation:true,expiresAt:new Date(Date.now()+60000).toISOString(),
 reading:{displayText:'0',integerValue:0,unit:'kWh'},...extra
});
const automatic=(extra={})=>({status:'ready',fileId:'a',submissionVersion:2,proposal:suggestion(),...extra});
function proposalPanel(send){
 vi.stubGlobal('fetch',send);
 const onApply=vi.fn(),onInvalidate=vi.fn();
 const view=render(h(AppContext.Provider,{value:{user:{id:'owner'},propertyId:'p'}},
  h(MeterAutomaticPanel,{submission:base,fileId:'a',onApply,onInvalidate})));
 return {view,onApply,onInvalidate};
}

it('UC28 · không cho áp dụng sai ảnh, sai đơn vị, số lẻ hoặc kết quả quá hạn',()=>{
 const matches=result=>meterAutomaticResultMatches(result,base,'a');
 expect(matches(automatic())).toBe(true);
 for(const patch of [{fileId:'b'},{submissionVersion:1},{status:'processing'},{proposal:null}])
   expect(matches(automatic(patch))).toBe(false);
 for(const patch of [{fileId:'b'},{submissionVersion:1},{submissionId:'other'},{id:''},{engine:'legacy'},
  {requiresConfirmation:false},{expiresAt:'invalid'},{reading:null},{reading:{displayText:'0',unit:'m3',integerValue:0}},
  {reading:{displayText:'12.3',unit:'kWh',integerValue:12.3}},{reading:{displayText:'12',unit:'kWh',integerValue:13}},
  {reading:{displayText:'-1',unit:'kWh',integerValue:-1}},{reading:{displayText:'1000000000',unit:'kWh',integerValue:1e9}}])
   expect(matches(automatic({proposal:suggestion(patch)}))).toBe(false);
});

it('UC28 · bấm đọc lại chỉ gửi mã ảnh và phiên bản, áp dụng số 0 sau khi đọc thành công',async()=>{
 const send=vi.fn().mockResolvedValueOnce(Response.json(automatic({fileId:'wrong'})))
   .mockResolvedValueOnce(fail()).mockResolvedValueOnce(Response.json({status:'queued'}))
   .mockResolvedValueOnce(Response.json(automatic()));
 const {onApply}=proposalPanel(send);
 expect((await screen.findByRole('alert')).textContent).toMatch(/không còn khớp/);
 click(/Đọc lại bằng/);
 await screen.findByText(/Ảnh không còn hiệu lực/);
 expect(onApply).not.toHaveBeenCalled();
 expect(body(send,1)).toEqual({fileId:'a',version:2});
 expect(send.mock.calls[1][0]).toBe('/api/meter/submissions/set/automatic/retry');
 click(/Đọc lại bằng/);
 fireEvent.click(await screen.findByRole('button',{name:/Dùng chỉ số/}));
 expect(onApply.mock.calls[0][0].reading.integerValue).toBe(0);
});

it('UC28 · chặn dùng số giảm và hủy yêu cầu nếu đóng khi đọc lại',async()=>{
 let resolve;
 const send=vi.fn().mockResolvedValueOnce(Response.json(automatic({usage:{status:'decreased',unit:'kWh',previousValue:30}})))
  .mockImplementationOnce(()=>new Promise(done=>{resolve=done;}));
 const {view,onApply}=proposalPanel(send);
 expect((await screen.findByRole('button',{name:/Dùng chỉ số/})).disabled).toBe(true);
 click(/Đọc lại bằng/);
 expect(screen.getByRole('button',{name:/Đang gửi ảnh/}).disabled).toBe(true);
 const signal=send.mock.calls[1][1].signal;
 view.unmount();expect(signal.aborted).toBe(true);
 resolve(Response.json({}));expect(onApply).not.toHaveBeenCalled();
});

it('UC28 · rời trang hủy truy vấn, quay lại chỉ lấy đề xuất hiện hành',async()=>{
 let resolve;
 const send=vi.fn().mockImplementationOnce(()=>new Promise(done=>{resolve=done;}))
  .mockResolvedValueOnce(Response.json(automatic({status:'needs_review',proposal:null})));
 const {view}=proposalPanel(send);
 const visibility=hidden=>{Object.defineProperty(document,'hidden',{configurable:true,value:hidden});document.dispatchEvent(new window.Event('visibilitychange'));};
 try{
  visibility(true);
  expect(send.mock.calls[0][1].signal.aborted).toBe(true);
  visibility(false);
  await screen.findByText(/Chưa có đề xuất đủ rõ/);
  resolve(Response.json(automatic()));
  await new Promise(done=>setTimeout(done,10));
  expect(screen.queryByText(/Dùng chỉ số đề xuất/)).toBeNull();
 }finally{view.unmount();delete document.hidden;}
});

it('UC28 · đề xuất đang hiển thị hết hạn thì bỏ nút áp dụng',async()=>{
 const expiresAt=new Date(Date.now()+350).toISOString();
 const {onInvalidate}=proposalPanel(vi.fn(async()=>Response.json(automatic({proposal:suggestion({expiresAt})}))));
 await screen.findByRole('button',{name:/Dùng chỉ số/});
 const before=onInvalidate.mock.calls.length;
 await screen.findByText(/Đề xuất đã hết hạn/);
 expect(onInvalidate.mock.calls.length).toBeGreaterThan(before);
 expect(screen.queryByText(/Dùng chỉ số/)).toBeNull();
});

it.each([['queued',/chờ đọc tự động/],['processing',/Đang đọc ảnh/],['retake',/Ảnh chưa đủ rõ/],['unavailable',/Cần đối chiếu ảnh/]])(
 'UC28 · danh sách phân biệt %s và không tự áp dụng chỉ số',async(status,pattern)=>{
  const send=vi.fn(async()=>Response.json(automatic({status,proposal:null})));
  mount('landlord',[base],true,send);
  await screen.findByText(pattern);
  expect(send).toHaveBeenCalledTimes(1);
  expect(screen.queryByRole('spinbutton')).toBeNull();
 });

it('UC28 · nhập tay thay đề xuất thì bỏ mã tham chiếu và phải xác nhận lại',async()=>{
 const send=vi.fn(async(_path,options)=>Response.json(options.method==='POST'?{}:automatic()));
 mount('landlord',[{...base,source:'owner',note:'Ảnh tại phòng'}],true,send);
 await screen.findByText('0 kWh');
 click(/Xem ảnh & xác minh/);
 fireEvent.click(await screen.findByRole('button',{name:/Dùng chỉ số/}));
 const field=screen.getByRole('spinbutton'),box=screen.getByRole('checkbox');
 expect(field.value).toBe('0');
 fireEvent.click(box);
 change(field,'25');
 expect(box.checked).toBe(false);
 fireEvent.click(box);fireEvent.click(approval());
 await waitFor(()=>expect(send).toHaveBeenCalledTimes(3));
 const submission=body(send,2);
 expect(submission.value).toBe(25);
 expect(submission.proposalId).toBeUndefined();
});

it('UC28 · xem lịch sử có kết quả cuối cùng, không đọc lại ảnh đã duyệt',()=>{
 const {send}=mount('landlord',[{...base,status:'approved',verifiedValue:405,reviewNote:note,source:'owner',note:'Ảnh gốc'}],true);
 if(!screen.queryByText('Xem ảnh'))click(/Tất cả/);
 click('Xem ảnh');
 expect(screen.getByText(/405 kWh/)).toBeTruthy();
 expect(send).not.toHaveBeenCalled();
});

it.each([['2099-12','2100-01'],['2099-10','2099-11']])('UC29 · báo gửi Gemini trước khi nộp và chọn kỳ kế tiếp cho %s',(period,next)=>{
 const readings=[{roomId:'r',period,confirmed:true}];
 const {send}=mount('tenant',[{...base,period,status:'rejected'}],true,undefined,readings);
 expect(screen.queryByText('Chụp lại')).toBeNull();
 click('Chụp điện');
 expect(screen.getByLabelText(/Kỳ gửi ảnh/).value).toBe(next);
 expect(screen.getByText(/chuyển đến Gemini Vision/)).toBeTruthy();
 expect(screen.queryByRole('spinbutton')).toBeNull();
 expect(send).not.toHaveBeenCalled();
});

it('UC28 · lỗi tải một đề xuất không làm mất ảnh và không chặn nhập tay',async()=>{
 const send=vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(fail());
 mount('landlord',[base],true,send);
 await screen.findByText(/Chưa lấy được kết quả/);
 click(/Xem ảnh & xác minh/);
 await screen.findByRole('alert');
 expect(screen.getByRole('spinbutton').disabled).toBe(false);
 expect(screen.queryByText(/Dùng chỉ số đề xuất/)).toBeNull();
});
it('UC29 · ẩn ảnh hết hạn và không cho người thuê duyệt bằng số',()=>{
  mount('tenant',[{...base,status:'rejected',utility:'water',rejectionReason:'Bị lóa',
    photos:[{fileId:'a',expiresAt:'2000-01-01T00:00:00Z'},{fileId:'b'}]}]);
  click('Tất cả');
  click('Xem ảnh đã gửi');
  const dialog=within(screen.getByRole('dialog'));
  expect(dialog.getByText(/hết thời hạn/)).toBeTruthy();
  expect(dialog.getByText(/Lý do yêu cầu/)).toBeTruthy();
  expect(dialog.getAllByRole('img')).toHaveLength(1);
  expect(dialog.queryByRole('spinbutton')).toBeNull();
});
it('UC27 · đổi ảnh xóa xác nhận, đổi số phải đối chiếu lại',async()=>{
  const {send,refresh}=mount('landlord');
  click(/Xem ảnh & xác minh/);
  const input=screen.getByRole('spinbutton'), box=screen.getByRole('checkbox');
  change(input,'555');fireEvent.click(box);
  click('Ảnh 2');
  expect(input.value).toBe('');
  expect(box.checked).toBe(false);
  change(input,'556');change(screen.getByRole('textbox'),note);fireEvent.click(box);
  expect(approval().disabled).toBe(false);
  change(input,'557');
  expect(approval().disabled).toBe(true);
  fireEvent.click(box);
  send.mockResolvedValueOnce(fail());
  fireEvent.click(approval());
  await screen.findByRole('alert');
  expect(refresh).not.toHaveBeenCalled();
  expect(body(send)).toEqual({note,value:557,imageChecked:true,decision:'approve',selectedFileId:'b',version:2,readingUpdatedAt:null});
  fireEvent.click(approval());
  await waitFor(()=>expect(refresh).toHaveBeenCalledOnce());
});
it('UC28 · quá hạn chỉ cho yêu cầu gửi lại kèm lý do',async()=>{
  const {send,refresh}=mount('landlord',[{...base,photos:[{fileId:'a',expiresAt:'2000-01-01T00:00:00Z'}]}]);
  click(/Xem ảnh & xác minh/);
  expect(approval().disabled).toBe(true);
  expect(screen.queryByRole('img')).toBeNull();
  change(screen.getByRole('textbox'),note);
  click('Yêu cầu chụp lại');
  await waitFor(()=>expect(refresh).toHaveBeenCalledOnce());
  expect(body(send)).toEqual({note,decision:'reject',version:2});
});
it('UC27 · chuyển trang giữ đúng bộ ảnh và bộ lọc',()=>{
  mount('landlord',Array.from({length:31},(_,i)=>({...base,id:'set'+i,submittedByName:'Người '+i})));
  click('Trang sau');
  expect(screen.getByText(/Người 30/)).toBeTruthy();
  expect(screen.queryByText(/Người 12/)).toBeNull();
  click('Trang trước');
  expect(screen.getByText(/Người 12/)).toBeTruthy();
  click('Tất cả');
  expect(screen.getByText(/Trang 1\/2/)).toBeTruthy();
});
it('UC27 · chủ trọ tạo bộ ảnh mới và chọn lại sau khi đổi phòng',async()=>{
  const {send,refresh}=mount('landlord',[]);
  click('Đọc ảnh công tơ');
  click('Chọn hai ảnh');
  change(screen.getByLabelText(/Phòng của ảnh/),'next');
  expect(screen.getByRole('button',{name:'Tạo bộ ảnh'}).disabled).toBe(true);
  change(screen.getByLabelText(/Loại công tơ/),'water');
  change(screen.getByLabelText(/Kỳ của ảnh/),'2026-12');
  change(screen.getByRole('textbox'),note);
  click('Chọn hai ảnh');
  send.mockResolvedValueOnce(fail());
  click('Tạo bộ ảnh');
  await screen.findByRole('alert');
  click('Tạo bộ ảnh');
  await waitFor(()=>expect(refresh).toHaveBeenCalledOnce());
  expect(body(send,1)).toMatchObject({utility:'water',roomId:'next',period:'2026-12',note});
});
it.each([['decreased',/thấp hơn đầu kỳ/],['missing_baseline',/Chưa có chỉ số đầu kỳ/],
  ['available',/Dự kiến dùng 2/]])('UC28 · trạng thái tiêu thụ %s', (status,expected)=>{
  render(h(MeterUsageSummary,{usage:{unit:'m3',status,previousValue:20,proposedValue:status==='decreased'?10:22,consumption:2},compact:true}));
  expect(screen.getByText(expected)).toBeTruthy();
});

it.each([{previousValue:null},{proposedValue:null},{consumption:null},{consumption:-5},{proposedValue:Infinity}])(
 'UC28 · bỏ dự tính thiếu căn cứ hoặc giá trị không hợp lệ (%#)',patch=>{
  const usage={status:'available',unit:'m3',previousValue:10,proposedValue:14,consumption:4,...patch};
  const {container}=render(h(MeterUsageSummary,{usage}));
  expect(container.textContent).toBe('');
 });

it('UC28 · chỉ chủ trọ xem ảnh đã chọn được áp dụng đề xuất nước',async()=>{
 const water={...base,utility:'water',selectedFileId:'b',submittedByName:'QA'};
 const request=vi.fn(async(url,options)=>{
  if(options.method==='POST')return Response.json({});
  const fileId=new URL(url,'https://local.test').searchParams.get('fileId');
  return Response.json(automatic({fileId,proposal:suggestion({fileId,reading:{unit:'m3',displayText:'15',integerValue:15}})}));
 });
 mount('landlord',[water],true,request);
 await screen.findByText('15 m³');
 click('Xem ảnh & xác minh');
 fireEvent.click(await screen.findByRole('button',{name:/Dùng chỉ số/}));
 expect(screen.getByRole('spinbutton').value).toBe('15');
 fireEvent.click(screen.getByRole('checkbox'));
 fireEvent.click(approval());
 await waitFor(()=>expect(request).toHaveBeenCalledTimes(3));
 expect(body(request,2)).toMatchObject({selectedFileId:'b',value:15,proposalId:'vision-result',imageChecked:true});
});

it('UC29 · không nhắc nộp lại ảnh đã có bản thay thế và bảo vệ dữ liệu ngoài phòng',()=>{
 const records=[
  {...base,id:'new',createdAt:'2026-11-04'},
  {...base,id:'old',status:'rejected'},
  {...base,id:'next',roomId:'next',status:'rejected',period:'2026-09'}
 ];
 mount('tenant',records,true);
 expect(screen.queryByText('Chụp lại')).toBeNull();
 click('Xem ảnh đã gửi');
 expect(screen.getByText(/Chủ nhà sẽ xem xét ảnh/)).toBeTruthy();
 expect(screen.queryByText(/Đề xuất từ Gemini/)).toBeNull();
});

it.each([['retake',/Ảnh chưa đủ rõ/],['expired',/Đề xuất đã hết hạn/],['processing',/Gemini Vision đang đọc ảnh/],
  ['needs_review',/Chưa có đề xuất đủ rõ/]])('UC28 · %s không cung cấp số tự động',async(status,message)=>{
  const {MeterAutomaticPanel}=await import('../../src/frontend/meter-automatic-panel.tsx');
  const apply=vi.fn();
  vi.stubGlobal('fetch',vi.fn(async()=>Response.json({fileId:'a',status,submissionVersion:2,proposal:null})));
  render(h(AppContext.Provider,{value:{user:{id:'owner'},propertyId:'p'}},
    h(MeterAutomaticPanel,{submission:base,fileId:'a',onApply:apply,onInvalidate:vi.fn()})));
  expect(await screen.findByText(message)).toBeTruthy();
  expect(apply).not.toHaveBeenCalled();
});
