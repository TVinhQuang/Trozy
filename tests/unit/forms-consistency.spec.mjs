// @vitest-environment jsdom
import {createElement as h} from 'react';
import {afterEach,expect,it,vi} from 'vitest';
import {act,cleanup,fireEvent,render,screen,waitFor,within} from '@testing-library/react';
import {AppContext} from '../../src/frontend/context.tsx';
import {PrivacyRequests} from '../../src/frontend/privacy-requests.tsx';
import {ReceiptCorrection} from '../../src/frontend/receipt-correction.tsx';
import {TenantLinkAccount} from '../../src/frontend/tenant-link.tsx';
import {collections} from '../../src/frontend/types.ts';
import {fixture,owner,renter,scope} from './fixture.mjs';
import {TenancyPages} from '../../src/frontend/pages/Tenancy.tsx';
import {AssistantPage} from '../../src/frontend/pages/Assistant.tsx';

import {Dashboard} from '../../src/frontend/pages/Dashboard.tsx';
import {OccupancyDialog} from '../../src/frontend/occupancy-dialog.tsx';
import {today} from '../../src/frontend/api.ts';
afterEach(cleanup);
const button=(name,root=screen)=>root.getByRole('button',{name,exact:true});
const click=(name,root)=>fireEvent.click(button(name,root));
const change=(el,value)=>fireEvent.change(el,{target:{value}});
const field=name=>document.querySelector('[name="'+name+'"]');
const submit=async()=>act(async()=>{fireEvent.submit(document.querySelector('[role=dialog] form'));});
const tenant={...renter,tenantId:'t1'};
const request={...scope,id:'req',personId:'t1',subjectName:'An',source:'linked',status:'pending',fields:['phone','invoices']};
const preview={previewId:'checked',decisions:[{field:'phone',eligible:true,reason:'Đã xác minh'},{field:'invoices',eligible:false,reason:'Giữ lịch sử'}]};
const fail=async()=>{throw Error('Phản hồi bị gián đoạn');};
function mount(component,user=owner,props={},overrides={}){
  const store=fixture(),data=Object.fromEntries(collections.map(k=>[k,store.list(k)]));
  const ctx={user,propertyId:'p1',notify:vi.fn(),refresh:vi.fn(),action:vi.fn(fail),mutate:vi.fn(fail),remove:vi.fn(fail),navigate:vi.fn(),data:{...data,...overrides}};
  render(h(AppContext.Provider,{value:ctx},h(component,props)));
  return ctx;
}
const privacy=(user=owner,row=request)=>mount(PrivacyRequests,user,{propertyId:'p1'},{privacyRequests:row?[row]:[]});

it('UC19 · không chuyển yêu cầu trống và chỉ gửi trường đã chọn',async()=>{
  const ctx=privacy(tenant,null);
  click('Gửi yêu cầu');await submit();
  expect(ctx.action).not.toHaveBeenCalled();
  expect(screen.getByRole('alert').textContent).toMatch(/ít nhất một/);
  fireEvent.click(field('fields'));
  ctx.action.mockResolvedValueOnce({});
  await submit();
  expect(ctx.action).toHaveBeenCalledWith('privacy-submit',{fields:['phone']});
  expect(screen.queryByRole('dialog')).toBeNull();
});
it('UC19 · chủ nhận yêu cầu của người đại diện đúng phòng',async()=>{
  const ctx=privacy(owner,null);
  click('Tiếp nhận yêu cầu bên ngoài');
  change(screen.getByLabelText(/Hồ sơ thuê/),'t1');
  change(field('requesterName'),'Lan');change(field('source'),'delegate');
  fireEvent.click(field('fields'));await submit();
  expect(ctx.action).toHaveBeenCalledWith('privacy-submit',{fields:['phone'],tenantId:'t1',personId:'t1',source:'delegate',requesterName:'Lan',propertyId:'p1'});
  expect(screen.getByRole('alert').textContent).toMatch(/gián đoạn/);
  click('Quay lại');expect(screen.queryByRole('dialog')).toBeNull();
});
it.each([true,false])('UC19 · xác nhận thành công %s chỉ chuyển các trường đủ điều kiện',async success=>{
  const ctx=privacy(owner,{...request,source:'delegate'});
  click('Kiểm tra yêu cầu');
  for(const key of ['identity','authority'])fireEvent.click(field(key));
  change(field('settled'),'yes');ctx.action.mockResolvedValueOnce(preview);
  await submit();
  expect(ctx.action).toHaveBeenCalledWith('privacy-preview',expect.objectContaining({settled:true,identityChecked:true,authorityChecked:true}));
  expect(screen.getByRole('dialog').textContent).toMatch(/Giữ lịch sử/);
  if(success)ctx.action.mockResolvedValueOnce({});
  await submit();
  expect(ctx.action).toHaveBeenLastCalledWith('privacy-confirm',{id:'req',previewId:'checked',confirmed:true,fields:['phone']});
  if(success)expect(screen.queryByRole('dialog')).toBeNull();
  else expect(button('Xem trước kết quả')).toBeTruthy();
});
it('UC19 · từ chối không chạy nhánh xóa',async()=>{
  const ctx=privacy();
  click('Kiểm tra yêu cầu');click('Từ chối yêu cầu');
  change(field('reason'),'identity');await submit();
  expect(ctx.action).toHaveBeenCalledExactlyOnceWith('privacy-reject',{id:'req',reason:'identity'});
});
it.each([['Rút yêu cầu',tenant],['Hủy xử lý',owner]])('UC19 · %s cần xác nhận',async(label,user)=>{
  const ctx=privacy(user);
  click(label);expect(ctx.action).not.toHaveBeenCalled();
  await act(async()=>{click('Xác nhận hủy yêu cầu');});
  expect(ctx.action).toHaveBeenCalledWith('privacy-cancel',{id:'req'});
});
it('UC19 · phiếu đã xử lý không còn nút rút',()=>{
  privacy(tenant,{...request,status:'partial',decisions:preview.decisions});
  expect(screen.queryByRole('button',{name:'Rút yêu cầu'})).toBeNull();
  click('Xem chi tiết');expect(button('Tải phiếu kết quả')).toBeTruthy();
  expect(screen.getByRole('dialog').textContent).toMatch(/Giữ lịch sử/);
});

it.each([[30000,70000,0],[130000,0,30000]])('UC37 · sửa khoản thu thành %i vẫn giữ mã khi thử lại',async(amount,remaining,credit)=>{
  const onClose=vi.fn(),ctx=mount(ReceiptCorrection,owner,{onClose,receipt:{id:'pay',date:'2026-11-05',amount:50000},invoice:{id:'bill',total:100000,paid:50000}});
  change(screen.getByLabelText(/Số tiền đã đối chiếu/),String(amount));
  change(screen.getByLabelText(/Ngày thực nhận/),'2026-11-07');
  change(screen.getByLabelText(/Lý do điều chỉnh/),'Kiểm tra lại số tiền');
  const text=screen.getByRole('dialog').textContent.replace(/[.\s]/g,'');
  expect(text).toContain('Cònphảithu'+remaining+'₫');expect(text).toContain('Tiềntrảdư'+credit+'₫');
  await submit();expect(onClose).not.toHaveBeenCalled();
  ctx.action.mockResolvedValueOnce({});await submit();
  expect(onClose).toHaveBeenCalledOnce();
  expect(ctx.action.mock.calls[0]).toEqual(ctx.action.mock.calls[1]);
  expect(ctx.action.mock.calls[0][1]).toMatchObject({amount,expectedRevision:0,expectedPaid:50000,expectedTotal:100000,date:'2026-11-07'});
});
it.each(['pending','linked','error'])('UC18 · phản hồi liên kết %s',async status=>{
  let submitted=false;
  vi.stubGlobal('fetch',vi.fn(async(path,init)=>init.method==='POST'&&(submitted=true)?
    status==='error'?Response.json({error:'Mã không hợp lệ'},{status:400}):Response.json({status}):Response.json({status:submitted&&status==='pending'?'pending':null})));
  const ctx=mount(TenantLinkAccount,{...tenant,tenantId:null});
  await act(async()=>{});
  change(field('inviteCode'),'INV-123');
  await act(async()=>{fireEvent.submit(field('inviteCode').closest('form'));});
  if(status==='linked')expect(ctx.refresh).toHaveBeenCalledOnce();
  if(status==='pending')expect(screen.getByRole('status').textContent).toMatch(/chờ/);
  if(status==='error')expect(screen.getByRole('alert').textContent).toMatch(/Mã không/);
});
for(const [page,label,target,fields] of [
  ['services','Thêm khoản','charges',{amount:'55000',reason:'Sửa cửa'}],
  ['deposits','Ghi nhận cọc','deposit-record',{contractId:'c1',amount:'50000',note:'Nhận lần đầu'}],
  ['transactions','Thêm giao dịch','transactions',{amount:'30000',category:'Điện',description:'Chi thử'}],
]){
  it('Thử lại '+target+' trên cùng biểu mẫu giữ mã thao tác',async()=>{
    const ctx=mount(TenancyPages,owner,{page});
    click(label);
    for(const [key,v] of Object.entries(fields))change(field(key),v);
    const send=page==='deposits'?ctx.action:ctx.mutate;
    await submit();await submit();
    expect(send).toHaveBeenCalledTimes(2);
    expect(send.mock.calls[0][0]).toBe(target);
    expect(send.mock.calls[0][1].requestId).toBeTruthy();
    expect(send.mock.calls[0][1]).toEqual(send.mock.calls[1][1]);
    send.mockResolvedValueOnce({});await submit();
    expect(screen.queryByRole('dialog')).toBeNull();
  });
}
it('UC43 · đảo ngày vô hiệu cả ba đầu ra',()=>{
  mount(TenancyPages,owner,{page:'transactions'},{transactions:[{id:'expense',...scope,type:'expense',amount:10000,date:'2026-10-05'}]});
  change(screen.getByLabelText('Từ ngày'),'2026-10-30');change(screen.getByLabelText('Đến ngày'),'2026-10-01');
  for(const name of ['Xuất sổ thu chi','Xuất Excel','In / lưu PDF'])expect(button(name).disabled).toBe(true);
  change(screen.getByLabelText('Tháng thu chi'),'2026-10');expect(button('Xuất sổ thu chi').disabled).toBe(false);
});
const debt={kind:'invoice',title:'Nợ tiền thuê',body:'Vui lòng kiểm tra khoản phí.',roomIds:['r1'],debtItems:[{id:'bill',balance:70000}]};
for(const [name,draft,origin] of [['hợp lệ',debt,'p1'],['hồ sơ cũ',{...debt,debtItems:undefined},'p1'],['sai cơ sở',debt,'p2'],['đã mất phòng',{...debt,roomIds:['gone']},'p1']]){
  it('UC73 · nháp '+name,async()=>{
    const entries=[{id:'one',input:{question:'Soạn nhắc nợ',propertyId:origin},result:{draft,engine:'local',sources:[],warnings:[],answer:'Kiểm tra người nhận'}}];
    vi.stubGlobal('fetch',vi.fn(async url=>Response.json(String(url).includes('history')?{entries}:{available:false})));
    window.HTMLElement.prototype.scrollIntoView=vi.fn();
    const ctx=mount(AssistantPage);
    await screen.findByText('Kiểm tra người nhận');
    if(origin!=='p1')return expect(screen.queryByRole('button',{name:'Xem trước thông báo'})).toBeNull();
    click('Xem trước thông báo');
    if(name!=='hợp lệ'){
      expect(screen.queryByRole('dialog')).toBeNull();expect(ctx.action).not.toHaveBeenCalled();return;
    }
    const modal=within(screen.getByRole('dialog'));
    expect(modal.getByRole('checkbox').disabled).toBe(true);expect(modal.getByRole('combobox').disabled).toBe(true);
    change(modal.getByLabelText(/Nội dung thông báo/),'Kiểm tra lại khoản còn nợ');
    change(modal.getByLabelText(/Tiêu đề/),'Số dư mới nhất');
    await submit();
    expect(ctx.action).toHaveBeenCalledWith('notification-send',expect.objectContaining({scope:'rooms',roomIds:['r1'],debtItems:debt.debtItems}));
    ctx.action.mockResolvedValueOnce({});await submit();
    await waitFor(()=>expect(screen.queryByRole('dialog')).toBeNull());
  });
}

const bill={id:'I-01',...scope,period:'2026-11',status:'issued',rent:3500000,total:3500000,paid:0,dueDate:'2026-12-01'};
it('Người thuê có nhiều hóa đơn chỉ chọn được khoản đã phát hành',async()=>{
  const ctx=mount(Dashboard,tenant,{},{
    invoices:[bill,{...bill,id:'I-02',period:'2026-12'},{...bill,id:'I-03',status:'draft'}],
    credits:[{...scope,balance:45000}],deposits:[{...scope,type:'receipt',amount:50000}],
    tickets:[{id:'T-01',...scope,title:'Xin hỗ trợ',status:'open'}],
  });
  click('Chọn hóa đơn để thanh toán');
  const choices=screen.getByRole('dialog').querySelectorAll('.bill-choice');
  expect(choices).toHaveLength(2);
  ctx.refresh.mockRejectedValueOnce(Error('Không thể tải lại'));
  await act(async()=>fireEvent.click(choices[0]));
  expect(ctx.notify).toHaveBeenCalledWith('Không thể tải lại','error');
  await act(async()=>fireEvent.click(choices[1]));
  expect(screen.getByRole('dialog').textContent).toContain(bill.id);
  fireEvent.click(screen.getAllByRole('button',{name:'Đóng'})[0]);
  expect(screen.queryByRole('dialog')).toBeNull();
});
it('Người thuê xác nhận sự cố giữ điểm đánh giá khi gửi lỗi',async()=>{
  const ctx=mount(Dashboard,tenant,{},{issues:[{...scope,id:'i1',status:'resolved',title:'Sửa khóa'}]});
  click('Xác nhận & đánh giá');
  change(document.querySelector('#tenant-rating-select'),'3');
  await act(async()=>click('Xác nhận hoàn tất'));
  expect(ctx.action).toHaveBeenCalledWith('issue-transition',{id:'i1',status:'closed',rating:3});
  expect(document.querySelector('#tenant-rating-select').value).toBe('3');
  ctx.action.mockResolvedValueOnce({});
  await act(async()=>click('Xác nhận hoàn tất'));
  expect(screen.queryByRole('dialog')).toBeNull();
});
it('Các lối tắt người thuê dẫn đúng nơi và không ghi dữ liệu',async()=>{
  const ctx=mount(Dashboard,tenant,{},{invoices:[bill]});
  for(const [label,page] of [['Xem hợp đồng','contracts'],['Báo sự cố','issues'],['Hóa đơn của tôi','invoices'],['Gửi hỗ trợ','tickets'],
    ['Đăng ký gửi xe','vehicles'],['Đặt tiện ích','amenities'],['Xem thông báo','notifications'],['Gửi ảnh công tơ','readings']]){
    fireEvent.click(screen.getAllByRole('button',{name:label,exact:true})[0]);expect(ctx.navigate).toHaveBeenLastCalledWith(page);
  }
  await act(async()=>click('Xem mã VietQR'));
  expect(screen.getByRole('dialog').textContent).toContain('I-01');
  expect(ctx.action).not.toHaveBeenCalled();
});
it('Chủ trọ chưa có phòng vẫn có thể mở danh sách và báo cáo',()=>{
  const ctx=mount(Dashboard,owner,{},{rooms:[],invoices:[],payments:[]});
  click('Thêm phòng đầu tiên');expect(ctx.navigate).toHaveBeenLastCalledWith('rooms','new-room');
  click('Xem báo cáo');expect(ctx.navigate).toHaveBeenLastCalledWith('reports');
  click('Theo dõi điện nước');expect(ctx.navigate).toHaveBeenLastCalledWith('readings');
  expect(document.body.textContent).not.toMatch(/NaN|Infinity/);
});

const person={id:'t1',name:'An',...scope,status:'active'};
const movement={date:'2026-12-27',moving:[person],staying:[],terms:'Phụ lục',source:{code:'101'},
  destination:{code:'102'},linkedAccount:true,documents:[],contract:{id:'c1',version:1},revision:'v1'};
async function occupancy(records=[]){
  const onClose=vi.fn();
  vi.stubGlobal('fetch',vi.fn().mockResolvedValueOnce(Response.json({records})));
  const ctx=mount(OccupancyDialog,owner,{tenant:person,onClose},{rooms:[{id:'r2',...scope,code:'102',status:'vacant'}]});
  await act(async()=>{});
  return {...ctx,onClose};
}
it('Sửa phụ lục và xung đột phiên bản đều buộc xem trước lại',async()=>{
  const ctx=await occupancy();
  const terms=screen.getByLabelText(/Nội dung phụ lục/);
  change(screen.getByLabelText(/Phòng chuyển đến/),'r2');
  change(terms,'Ghi chú ban đầu');
  fetch.mockResolvedValueOnce(Response.json(movement));await submit();
  expect(button('Xác nhận chuyển phòng')).toBeTruthy();
  change(terms,'Phụ lục mới');
  expect(button('Xem trước chuyển phòng')).toBeTruthy();
  fetch.mockResolvedValueOnce(Response.json({...movement,revision:'v2'}));await submit();
  fetch.mockResolvedValueOnce(Response.json({error:'Xung đột phiên bản'},{status:409}));await submit();
  expect(JSON.parse(fetch.mock.calls.at(-1)[1].body)).toMatchObject({revision:'v2',roomId:'r2',terms:'Phụ lục mới'});
  expect(ctx.onClose).not.toHaveBeenCalled();
  expect(button('Xem trước chuyển phòng')).toBeTruthy();
  fetch.mockResolvedValueOnce(Response.json({...movement,revision:'v3'}));await submit();
  fetch.mockResolvedValueOnce(Response.json({status:'scheduled'}));await submit();
  expect(ctx.refresh).toHaveBeenCalledOnce();
  expect(ctx.onClose).toHaveBeenCalledOnce();
});
it('Hủy lịch thành công phải nạp lại lịch sử',async()=>{
  await occupancy([{id:'mv1',date:'2026-12-27',status:'scheduled'}]);
  fetch.mockResolvedValueOnce(Response.json({ok:true})).mockResolvedValueOnce(Response.json({records:[]}));
  await act(async()=>click('Hủy lịch'));
  expect(fetch.mock.calls.map(([url])=>url)).toEqual(['/api/occupancy/list','/api/occupancy/cancel','/api/occupancy/list']);
  expect(screen.queryByRole('button',{name:'Hủy lịch'})).toBeNull();
});
it.each(['in','out'])('Ghi lưu trú %s không gửi lệnh chuyển phòng',async direction=>{
  const ctx=await occupancy();
  change(screen.getByLabelText(/Thao tác/),direction);
  fetch.mockResolvedValueOnce(Response.json({empty:direction==='out'}));await submit();
  expect(fetch.mock.calls.at(-1)[0]).toBe('/api/occupancy/stay');
  expect(JSON.parse(fetch.mock.calls.at(-1)[1].body)).toMatchObject({direction,personId:'t1'});
  expect(ctx.refresh).toHaveBeenCalledOnce();
});

const deduction={label:'Vòi nước',amount:120000,reason:'Gãy tay vặn',evidenceFileId:'proof'};
const settlement={...scope,id:'s1',contractId:'c1',deductions:[deduction],refundAmount:880000,held:1000000};
function deposits(user,status){
  return mount(TenancyPages,user,{page:'deposits'},{
    contracts:[{...scope,id:'c1',status:'terminating',deposit:1000000}],
    deposits:[{...scope,contractId:'c1',type:'receipt',amount:1000000}],
    depositSettlements:status?[{...settlement,status}]:[],
  });
}
it('UC41 · bắt buộc căn cứ khấu trừ và giữ đầy đủ thông tin khi thử lại',async()=>{
  const ctx=deposits(owner);click('Lập quyết toán');
  click('Thêm khoản khấu trừ');
  fireEvent.click(screen.getAllByRole('button',{name:'Xóa khoản'})[0]);
  const modal=within(screen.getByRole('dialog'));
  change(modal.getAllByRole('textbox')[0],'Vòi nước');
  change(modal.getByRole('spinbutton'),'120000');
  await submit();expect(ctx.action).not.toHaveBeenCalled();
  expect(modal.getByRole('alert').textContent).toContain('lý do');
  change(modal.getAllByRole('textbox')[1],'Gãy tay vặn');
  await submit();expect(modal.getByRole('alert').textContent).toContain('gián đoạn');
  ctx.action.mockResolvedValueOnce({});await submit();
  expect(ctx.action).toHaveBeenLastCalledWith('deposit-settlement-create',{contractId:'c1',
    deductions:[expect.objectContaining({label:'Vòi nước',reason:'Gãy tay vặn',amount:120000})]});
  expect(screen.queryByRole('dialog')).toBeNull();
});
it('UC41 · điều chỉnh khoản bị phản đối không mất chứng từ',async()=>{
  const ctx=deposits(owner,'disputed');
  click('Điều chỉnh');change(screen.getByRole('spinbutton'),'80000');
  ctx.action.mockResolvedValueOnce({});await submit();
  expect(ctx.action).toHaveBeenCalledWith('deposit-settlement-revise',{id:'s1',
    deductions:[expect.objectContaining({...deduction,amount:80000})]});
});
it.each([true,false])('UC41 · phản hồi của người thuê đồng ý %s',async agree=>{
  const ctx=deposits(tenant,'pending_tenant');
  ctx.action.mockResolvedValueOnce({});
  if(agree)await act(async()=>click('Đồng ý'));
  else{
    click('Gửi ý kiến');change(field('note'),'Xin kiểm tra lại');await submit();
  }
  expect(ctx.action).toHaveBeenCalledWith('deposit-settlement-respond',expect.objectContaining({id:'s1',decision:agree?'accept':'dispute'}));
  expect(screen.queryByRole('button',{name:'Ghi nhận hoàn tiền'})).toBeNull();
});

it('Nhắc hợp đồng sắp hết hạn chỉ mở một hộp gửi cho người thuê',async()=>{
  const ctx=mount(TenancyPages,owner,{page:'contracts'},{
    contracts:[{...scope,id:'c1',status:'active',startDate:'2026-01-01',endDate:today(),version:1,rent:3000000}],
  });
  fireEvent.click(screen.getByRole('button',{name:/Phòng 101 ·/}));
  click('Nhắc người thuê');
  expect(document.querySelectorAll('[role=dialog]')).toHaveLength(1);
  expect(screen.queryByText('Đã đọc và đồng ý')).toBeNull();
  ctx.action.mockResolvedValueOnce({});
  await act(async()=>click('Gửi nhắc hạn'));
  expect(ctx.action).toHaveBeenCalledExactlyOnceWith('notification-send',expect.objectContaining({
    propertyId:'p1',tenantId:'t1',scope:'tenant',kind:'contract',
  }));
});
