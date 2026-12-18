import './role-document.mjs';
import {it, expect, vi, beforeAll, afterAll, afterEach, beforeEach} from 'vitest';
import {createElement as h} from 'react';
import {render, fireEvent, cleanup, screen, within, waitFor, act} from '@testing-library/react';
import {openStore, safeUser} from '../../src/backend/db.mjs';
import {seedDemo} from '../../src/backend/seed.mjs';
import {dataFor} from '../../src/backend/domain.mjs';
import {AppContext} from '../../src/frontend/context.tsx';
import {CorePages} from '../../src/frontend/pages/Core.tsx';
import {OperationsPages} from '../../src/frontend/pages/Operations.tsx';
import {TenancyPages} from '../../src/frontend/pages/Tenancy.tsx';

let store;
beforeAll(()=>{store=openStore(':memory:');seedDemo(store);});
afterAll(()=>store.close());
beforeEach(()=>{
  vi.stubGlobal('fetch',vi.fn(async url=>{
    if(String(url).startsWith('/api/ai/status'))return Response.json({available:false});
    return Response.json({error:'Không tải được dữ liệu thử.'},{status:503});
  }));
});
afterEach(cleanup);

const failed=async()=>{throw Error('Kết nối tạm gián đoạn');};
function mount(role,page){
  const raw=store.db.prepare('SELECT * FROM users WHERE id=?').get(role==='chu'?'owner_demo':'user_tenant');
  const data=dataFor(store,raw),user=safeUser(raw);
  fetch.mockImplementation(async url=>{
    const [,key,id]=String(url).match(/^\/api\/(tenants|contracts|invoices|documents)\/([^/?]+)$/)||[];
    const row=data[key]?.find(row=>row.id===decodeURIComponent(id));
    if(row)return Response.json(row);
    return Response.json({error:'Không tải được dữ liệu thử.'},{status:503});
  });
  const ctx={user,data,bootstrap:{user,data},page,propertyId:'property_01',setPropertyId:vi.fn(),navigate:vi.fn(),
    mutate:vi.fn(failed),action:vi.fn(failed),remove:vi.fn(failed),notify:vi.fn(),refresh:vi.fn()};
  const Page=['invoices','payments','profile','reports','dashboard'].includes(page)?CorePages:
    ['issues','assets','notifications','documents','settings','insights'].includes(page)?OperationsPages:TenancyPages;
  render(h(AppContext.Provider,{value:ctx},h(Page,{page,onLogout:vi.fn()})));
  return ctx;
}
const click=(name,root=screen)=>fireEvent.click(root.getAllByRole('button',{name,exact:true})[0]);
const modal=()=>within(screen.getByRole('dialog'));
const dialogs={
  tenants:['Chi tiết','Lưu trú / chuyển phòng','Thêm mới','Chỉnh sửa Nguyễn Hoàng Nam'],
  transactions:['Thêm giao dịch'], properties:['Xem cơ sở','Thêm mới','Chỉnh sửa Nhà trọ An Nhiên','Lưu trữ','Xóa'],
  invoices:['Chi tiết','Lập hóa đơn','Tạo hóa đơn theo kỳ','Ghi thu'],
  contracts:['Chi tiết','Gia hạn / lập phụ lục','Thêm mới'],
  services:['Phạm vi áp dụng','Chỉnh sửa Internet','Thêm khoản','Thêm mới'],
  vehicles:['Thêm mới','Ngừng gửi xe'],amenities:['Đặt lịch','Thêm mới'],handovers:['Xem biên bản','Thêm mới'],
  issues:['Chi tiết','Gửi yêu cầu sửa chữa'],notifications:['Gửi thông báo'],documents:['Xem','Tạo mẫu','Thêm tài liệu','Sửa','Xóa'],
  assets:['Lịch sử','Ảnh','Chỉnh sửa Máy lạnh Daikin 1 HP','Thêm mới'],
};
const tenantDialogs={
  invoices:['Chi tiết'],contracts:['Chi tiết'],vehicles:dialogs.vehicles,amenities:['Đặt lịch'],
  handovers:['Xem biên bản'],issues:dialogs.issues,documents:['Xem'],assets:['Lịch sử'],
};
dialogs.issues=['Chi tiết'];
dialogs.deposits=['Ghi nhận cọc'];
const owners=['tenants','reports','settings','transactions','properties'];
const shared=['invoices','payments','profile','contracts','services','vehicles','amenities','deposits','handovers','issues','notifications','documents','assets','insights'];
for(const role of ['chu','thue'])for(const page of role==='chu'?[...owners,...shared]:shared){
  it(role+' '+page,async()=>{
    const ctx=mount(role,page);
    await act(async()=>{});
    expect(screen.getByRole('heading',{level:1})).toBeTruthy();
    const landlord=role==='chu';
    if(!landlord){
      expect(document.body.textContent).not.toContain('Trần Thu Hà');
      expect(document.body.textContent).not.toContain('HD-10-102');
      for(const action of ['Ghi thu','Lập hóa đơn','Lưu trữ','Gửi thông báo','Tạo mẫu','Ghi nhận cọc','Gia hạn / lập phụ lục'])
        expect(screen.queryByRole('button',{name:action,exact:true})).toBeNull();
    }
    if(page==='settings'){
      for(const label of ['Nhắc lịch','Dữ liệu','Lịch sử hoạt động','Nhật ký truy cập','Điện nước & hóa đơn']){
        click(label);await act(async()=>{});
        expect(screen.getByRole('button',{name:label}).className).toContain('active');
      }
    }
    if(page==='payments'){
      expect(screen.getByRole('heading',{name:'Lịch sử giao dịch',level:2})).toBeTruthy();
      if(landlord){
        const first=document.querySelector('.page-stack').textContent;
        click('Trang sau');
        expect(document.querySelector('.page-stack').textContent).not.toBe(first);
        click('Trang trước');
        expect(document.querySelector('.page-stack').textContent).toBe(first);
      }else{
        click('Xem hóa đơn HD-10-101');
        expect(screen.getByRole('dialog').textContent).toContain('HD-10-101');
        fireEvent.keyDown(document,{key:'Escape'});
      }
    }
    if(page==='services'){
      expect(document.body.textContent).not.toContain('1/1/1');
      if(landlord)expect(document.body.textContent).toContain('Từ đầu');
    }
    if(page==='insights'){
      click('Nước');expect(screen.getByRole('button',{name:'Nước'}).className).toContain('active');
      click('Điện');expect(screen.getByRole('button',{name:'Điện'}).className).toContain('active');
    }
    if(page==='deposits')expect(screen.getByRole('heading',{name:'Lịch sử tiền cọc',level:2})).toBeTruthy();
    if(page==='reports'){
      const from=screen.getByLabelText('Từ ngày'),to=screen.getByLabelText('Đến ngày');
      fireEvent.change(from,{target:{value:'2026-11-01'}});
      fireEvent.change(to,{target:{value:'2026-10-31'}});
      expect(document.body.textContent).toContain('Ngày bắt đầu không được sau ngày kết thúc.');
      fireEvent.change(from,{target:{value:'2026-07-01'}});
      expect(document.body.textContent).not.toContain('Ngày bắt đầu không được sau ngày kết thúc.');
      expect(to.min).toBe('2026-07-01');
    }
    if(page==='profile'){
      expect(screen.getByRole('button',{name:'Đổi mật khẩu'})).toBeTruthy();
      expect(document.querySelector('input[name=name]').value).toBe(ctx.user.name);
    }
    for(const name of (landlord?dialogs:tenantDialogs)[page]||[]){
      click(name);
      const el=await screen.findByRole('dialog');
      expect(el.getAttribute('aria-modal')).toBe('true');
      expect(modal().getAllByRole('heading')[0].textContent.trim().length).toBeGreaterThan(2);
      await waitFor(()=>expect(document.body.style.overflow).toBe('hidden'));
      if(name==='Thêm mới'&&page==='tenants'){
        click('Thêm thành viên',modal());
        expect(el.textContent).toContain('Thành viên');
      }
      if(name==='Chi tiết'&&page==='invoices')expect(el.textContent).toContain('HD-');
      if(name==='Chi tiết'&&page==='issues')expect(el.textContent).toContain('Máy lạnh');
      if(name==='Xóa')expect(ctx.remove).not.toHaveBeenCalled();
      fireEvent.keyDown(document,{key:'Escape'});
      expect(screen.queryByRole('dialog')).toBeNull();
      expect(document.body.style.overflow).toBe('');
    }
    expect(ctx.mutate).not.toHaveBeenCalled();
    expect(ctx.remove).not.toHaveBeenCalled();
  });
}

const change=(el,value)=>fireEvent.change(el,{target:{value}});
const form=()=>screen.getAllByRole('dialog').at(-1).querySelector('form');
const submit=async()=>{await act(async()=>{fireEvent.submit(form());});};
const failedDialog=async()=>expect((await screen.findByText('Kết nối tạm gián đoạn')).closest('[role=dialog]')).toBeTruthy();

it('keeps the same cash receipt ID after loss of acknowledgement',async()=>{
  const ctx=mount('chu','invoices');
  click('Ghi thu');
  change(form().elements.namedItem('amount'),'65000');
  change(form().elements.namedItem('method'),'cash');
  await submit();
  await failedDialog();
  const [name,payload]=ctx.action.mock.calls[0];
  expect(name).toBe('payment-record');
  expect(payload).toMatchObject({method:'cash',amount:65000,requestId:expect.any(String)});
  const invoice=ctx.data.invoices.find(i=>i.id===payload.invoiceId);
  expect(payload.expectedBalance).toBe(invoice.total-invoice.paid);
  ctx.action.mockResolvedValueOnce({id:'money-1',amount:65000});
  await submit();
  expect(ctx.action.mock.calls[1]).toEqual([name,payload]);
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(ctx.notify).toHaveBeenCalledWith(expect.stringContaining('money-1'));
});

it('reviews the selected invoice without losing the draft or creating another ticket on retry',async()=>{
  const ctx=mount('thue','invoices');
  click('Chi tiết');
  await screen.findByRole('dialog');
  click('Yêu cầu rà soát');
  const body='Đề nghị đối chiếu lại khoản phí dịch vụ.';
  change(form().elements.namedItem('description'),body);
  await submit();
  await failedDialog();
  const [collection,payload]=ctx.mutate.mock.calls[0];
  expect(collection).toBe('tickets');
  expect(payload.tenantId).toBe(ctx.user.tenantId);
  expect(payload.invoiceId).toMatch(/^HD-/);
  expect(payload.body).toContain(body);
  expect(payload.submissionId).toBeTruthy();
  expect(form().elements.namedItem('description').value).toBe(body);
  ctx.mutate.mockResolvedValueOnce({id:'ticket-qa'});
  await submit();
  expect(ctx.mutate.mock.calls[1]).toEqual([collection,payload]);
});

it('does not issue a bill after failed preview and clears preview on changes',async()=>{
  const ctx=mount('chu','invoices');
  click('Lập hóa đơn');
  change(modal().getByLabelText(/Kỳ hóa đơn/),'2026-10');
  change(modal().getByLabelText(/Điều chỉnh cộng/),'1200');
  click('Kiểm tra & xem trước');
  await failedDialog();
  const [action,values]=ctx.action.mock.calls[0];
  expect(action).toBe('invoice-preview');
  expect(values.period).toBe('2026-10');
  expect(values).not.toHaveProperty('total');
  expect(values).not.toHaveProperty('paid');
  ctx.action.mockResolvedValueOnce({...ctx.data.invoices[0],total:500000});
  click('Kiểm tra & xem trước');
  await waitFor(()=>expect(screen.queryByRole('button',{name:'Kiểm tra & xem trước'})).toBeNull());
  change(modal().getByLabelText(/Ghi chú hóa đơn/),'Cần đối soát phí vệ sinh');
  expect(modal().getByRole('button',{name:'Kiểm tra & xem trước'})).toBeTruthy();
  click('Lưu nháp');
  await failedDialog();
  expect(ctx.action.mock.calls.map(c=>c[0])).toEqual(['invoice-preview','invoice-preview','invoice-draft']);
});

it('never issues a batch when only draft generation was requested',async()=>{
  const ctx=mount('chu','invoices');
  click('Tạo hóa đơn theo kỳ');
  change(modal().getByLabelText(/Kỳ hóa đơn/),'2026-07');
  await submit();
  await failedDialog();
  expect(ctx.action).toHaveBeenCalledWith('invoice-generate-period',{propertyId:'property_01',period:'2026-07'});
  expect(ctx.action).toHaveBeenCalledTimes(1);
});

it('a failed renewal keeps the typed terms and the original contract',async()=>{
  const ctx=mount('chu','contracts');
  const original=structuredClone(ctx.data.contracts);
  click('Gia hạn / lập phụ lục');
  change(modal().getByLabelText(/Ngày kết thúc mới/),'2028-06-30');
  const terms=modal().getByLabelText(/Điều khoản sau thay đổi/);
  change(terms,'Giữ nguyên giá thuê đã thống nhất');
  await submit();
  await failedDialog();
  expect(terms.value).toContain('Giữ nguyên');
  expect(ctx.data.contracts).toEqual(original);
  expect(ctx.action.mock.calls[0][0]).toBe('contract-renew');
  expect(ctx.action.mock.calls[0][1].endDate).toBe('2028-06-30');
});

it('a move requires a new preview after editing or a stale confirmation',async()=>{
  const ctx=mount('chu','tenants');
  const calls=[];
  fetch.mockImplementation(async(url,options)=>{
    const body=JSON.parse(options.body);
    calls.push([url,body]);
    if(url==='/api/occupancy/list')return Response.json({records:[]});
    if(url==='/api/occupancy/preview')return Response.json({...body,source:{code:'101'},destination:{code:'103'},
      moving:[{name:'Khách thử'}],staying:[],documents:[],revision:'rev-'+calls.length,contract:{id:'contract_01',version:1}});
    return Response.json({error:'Phòng vừa có người thuê.'},{status:409});
  });
  await act(async()=>click('Lưu trú / chuyển phòng'));
  const rooms=modal().getByLabelText(/Phòng chuyển đến/);
  expect([...rooms.options].map(o=>o.value)).not.toContain('room_101');
  change(rooms,'room_103');
  const terms=modal().getByLabelText(/Nội dung phụ lục/);
  change(terms,'Đã thỏa thuận chuyển phòng');
  await submit();
  expect(modal().getByRole('button',{name:'Xác nhận chuyển phòng'})).toBeTruthy();
  change(terms,'Đổi phụ lục sau khi đã xem trước');
  expect(modal().queryByRole('button',{name:'Xác nhận chuyển phòng'})).toBeNull();
  await submit();await submit();
  expect(calls.at(-1)[1]).toMatchObject({roomId:'room_103',terms:terms.value,revision:'rev-3'});
  expect(modal().getByRole('alert').textContent).toContain('Phòng vừa có người thuê');
  expect(modal().getByRole('button',{name:'Xem trước chuyển phòng'})).toBeTruthy();
  expect(ctx.refresh).not.toHaveBeenCalled();
});

async function importFile(name,content,size=content.length){
  const ctx=mount('chu','settings');
  await act(async()=>click('Dữ liệu'));
  fetch.mockClear();
  const input=document.querySelector('input[type=file][accept*="csv"]');
  expect(input).toBeTruthy();
  await act(async()=>{fireEvent.change(input,{target:{files:[{name,size,text:async()=>content}]}});});
  expect(ctx.mutate).not.toHaveBeenCalled();
  return ctx;
}
it.each([
  ['code,code\n101,102','trùng nhau'],
  ['code,area\n"A-01,20','chưa đóng'],
  ['code,area\nA,20,30','số cột'],
  ['code,area\nA','số cột'],
  ['code,area\n','không có dữ liệu'],
  ['code,area\n'+'A-01,20\n'.repeat(501),'500 dòng'],
])('rejects malformed CSV before preview %#',async(content,detail)=>{
  await importFile('test.csv',content);
  expect(document.body.textContent).toContain(detail);
  expect(fetch.mock.calls.map(c=>c[0])).not.toContain('/api/import/preview');
});
it('reads BOM, quoted newlines, escaped quotes and a delimiter in one CSV field',async()=>{
  await importFile('rooms.csv','\uFEFFcode;description\r\nA-01;"Có ""gác""; ban công\nthoáng"');
  const preview=fetch.mock.calls.find(c=>c[0]==='/api/import/preview');
  expect(JSON.parse(preview[1].body).rows).toEqual([{propertyId:'property_01',code:'A-01',description:'Có "gác"; ban công\nthoáng'}]);
  expect(fetch.mock.calls.some(c=>c[0]==='/api/import')).toBe(false);
});

it('a delayed room preview cannot be confirmed as a tenant import',async()=>{
  mount('chu','settings');
  await act(async()=>click('Dữ liệu'));
  let finish;
  fetch.mockImplementationOnce(()=>new Promise(resolve=>{finish=resolve;}));
  const input=document.querySelector('input[type=file][accept*="csv"]');
  const file={name:'rooms.csv',size:24,text:async()=>'code,area\nTEST-99,21'};
  await act(async()=>{fireEvent.change(input,{target:{files:[file]}});});
  const kind=screen.getByLabelText('Loại dữ liệu nhập');
  if(!kind.disabled)change(kind,'tenants');
  await act(async()=>finish(Response.json({valid:[0],errors:[]})));
  if(kind.value!=='tenants')change(kind,'tenants');
  expect(document.body.textContent).not.toContain('TEST-99');
  expect(screen.queryByRole('button',{name:'Xác nhận nhập dữ liệu'})).toBeNull();
});

it('the preview masks identification numbers, cancellation never imports, and the same CSV can be selected again',async()=>{
  mount('chu','settings');
  await act(async()=>click('Dữ liệu'));
  change(screen.getByLabelText('Loại dữ liệu nhập'),'tenants');
  const file={name:'tenants.csv',size:64,text:async()=>'name,identityNumber\nQA,012345678912'};
  const input=document.querySelector('input[type=file][accept*="csv"]');
  fetch.mockClear().mockResolvedValueOnce(Response.json({valid:[0],errors:[]}));
  await act(async()=>{fireEvent.change(input,{target:{files:[file]}});});
  expect(document.body.textContent).toContain('••••8912');
  expect(document.body.textContent).not.toContain('012345678912');
  click('Bỏ tệp');
  expect(screen.queryByRole('button',{name:'Xác nhận nhập dữ liệu'})).toBeNull();
  expect(fetch).toHaveBeenCalledTimes(1);
  fetch.mockResolvedValueOnce(Response.json({valid:[0],errors:[]}));
  await act(async()=>{fireEvent.change(input,{target:{files:[file]}});});
  fetch.mockResolvedValueOnce(Response.json({count:1}));
  await act(async()=>click('Xác nhận nhập dữ liệu'));
  const writes=fetch.mock.calls.filter(([url])=>url==='/api/import');
  expect(writes).toHaveLength(1);
  expect(JSON.parse(writes[0][1].body)).toMatchObject({collection:'tenants',rows:[{identityNumber:'012345678912'}]});
});

it('changing the selection invalidates a pending export preview',async()=>{
  mount('chu','settings');
  await act(async()=>click('Dữ liệu'));
  let finish;
  fetch.mockImplementationOnce(()=>new Promise(resolve=>{finish=resolve;}));
  click('Xem trước dữ liệu');
  const kind=screen.getByLabelText('Thao tác');
  if(!kind.disabled)change(kind,'export');
  await act(async()=>finish(Response.json({counts:{rooms:4},revision:'r1'})));
  if(kind.value!=='export')change(kind,'export');
  expect(screen.queryByRole('button',{name:'Xác nhận và tải tệp JSON'})).toBeNull();
  fetch.mockResolvedValueOnce(Response.json({counts:{tenants:2},revision:'r2'}));
  await act(async()=>click('Xem trước dữ liệu'));
  expect(document.body.textContent).toContain('2 bản ghi');
  const box=screen.getAllByRole('checkbox')[0];
  fireEvent.click(box);
  expect(screen.queryByRole('button',{name:'Xác nhận và tải tệp JSON'})).toBeNull();
  expect(fetch.mock.calls.some(([url])=>url==='/api/export/download')).toBe(false);
});

it('a late invoice response never replaces the last requested room',async()=>{
  const ctx=mount('chu','invoices');
  const requests=[];
  fetch.mockImplementation(url=>new Promise(resolve=>requests.push({id:url.split('/').at(-1),resolve})));
  const buttons=screen.getAllByRole('button',{name:'Chi tiết'});
  fireEvent.click(buttons[0]);fireEvent.click(buttons[1]);
  const [one,two]=requests;
  expect(one.id).not.toBe(two.id);
  const finish=r=>r.resolve(Response.json(ctx.data.invoices.find(i=>i.id===r.id)));
  await act(async()=>finish(two));
  await act(async()=>finish(one));
  expect(screen.getByRole('dialog').textContent).toContain(two.id);
  expect(screen.getByRole('dialog').textContent).not.toContain(one.id);
  expect(ctx.refresh).toHaveBeenCalledTimes(1);
});

const inputByName=name=>document.querySelector('[name="'+name+'"]');
const submitForm=async field=>act(async()=>{fireEvent.submit(field.closest('form'));});
it('UC06 · thay đổi nhận tin giữ các lựa chọn tắt và không gửi mật khẩu',async()=>{
  const ctx=mount('chu','profile');
  const email=inputByName('notify-email');
  if(email.checked)fireEvent.click(email);
  change(inputByName('phone'),'0900000369');
  fetch.mockResolvedValueOnce(Response.json({ok:true}));
  await submitForm(email);
  const [url,req]=fetch.mock.calls.find(([url])=>url==='/api/auth/profile');
  const data=JSON.parse(req.body);
  expect(req.method).toBe('PATCH');
  expect(data.phone).toBe('0900000369');
  expect(data.notificationPreferences.emailNotifications).toBe(false);
  expect(data.password).toBeUndefined();
  expect(ctx.refresh).toHaveBeenCalledOnce();
});
it('UC07 · đổi mật khẩu thất bại không xóa biểu mẫu, thành công mới xóa',async()=>{
  const ctx=mount('chu','profile');
  for(const key of ['currentPassword','password','confirmation'])change(inputByName(key),key==='currentPassword'?'old-test':'new-test');
  const pass=inputByName('password');
  await submitForm(pass);
  expect(pass.value).toBe('new-test');
  expect(ctx.refresh).not.toHaveBeenCalled();
  fetch.mockResolvedValueOnce(Response.json({ok:true}));
  await submitForm(pass);
  expect(pass.value).toBe('');
  expect(ctx.refresh).toHaveBeenCalledOnce();
});
it('Chọn phạm vi dịch vụ chỉ lưu phòng và hợp đồng được đánh dấu',async()=>{
  const ctx=mount('chu','services');
  click('Phạm vi áp dụng');
  const room=modal().getByRole('checkbox',{name:'Phòng 101',exact:true});
  const contract=modal().getByRole('checkbox',{name:/101.*Nguyễn Hoàng Nam/});
  for(const box of modal().getAllByRole('checkbox'))if(box.checked)fireEvent.click(box);
  for(const box of [room,contract]){
    fireEvent.click(box);fireEvent.click(box);fireEvent.click(box);
  }
  ctx.mutate.mockResolvedValueOnce({});
  await act(async()=>click('Lưu phạm vi'));
  expect(ctx.mutate.mock.calls[0][1]).toEqual({roomIds:['room_101'],contractIds:['contract_01']});
  expect(screen.queryByRole('dialog')).toBeNull();
});
it.each(['rooms','tenant'])('UC53 · gửi theo %s giữ đúng phạm vi sau khi chọn lại',async target=>{
  const ctx=mount('chu','notifications');
  click('Gửi thông báo');
  change(inputByName('target'),'rooms');
  const title=inputByName('title');
  change(title,'Vệ sinh khu chung');
  change(inputByName('body'),'Từ 9h đến 10h sáng');
  click('Chọn tất cả');click('Bỏ chọn tất cả');
  await submitForm(title);
  expect(ctx.action).not.toHaveBeenCalled();
  expect(screen.getByRole('alert').textContent).toMatch(/ít nhất một phòng/);
  fireEvent.click(modal().getByRole('checkbox',{name:'Phòng 101'}));
  if(target==='tenant'){
    change(inputByName('target'),'tenant');
    change(inputByName('tenantId'),'tenant_01');
  }
  ctx.action.mockResolvedValueOnce({emailQueued:target==='tenant'?1:0});
  await submitForm(title);
  expect(ctx.action).toHaveBeenCalledWith('notification-send',expect.objectContaining({
    scope:target,roomIds:target==='rooms'?['room_101']:[],tenantId:target==='tenant'?'tenant_01':undefined,
  }));
  expect(screen.queryByRole('dialog')).toBeNull();
});
it('Lưu cấu hình khoán gửi tiền dạng số đúng cơ sở, giữ giá khi lỗi',async()=>{
  const ctx=mount('chu','settings');
  change(inputByName('electricMethod'),'fixed');
  const fee=inputByName('electricFixedFee');
  change(fee,'185000');change(inputByName('billingDay'),'15');
  await submitForm(fee);
  expect(fee.value).toBe('185000');
  ctx.mutate.mockResolvedValueOnce({});
  await submitForm(fee);
  expect(ctx.mutate).toHaveBeenLastCalledWith('settings',expect.objectContaining({
    electricFixedFee:185000,billingDay:15,propertyId:'property_01',electricMethod:'fixed',
  }),'settings_property_01');
});

it('UC37 · lỗi ghi thu cho phép gửi lại đúng biên nhận và phiên bản hóa đơn',async()=>{
  const ctx=mount('chu','invoices');
  click('Ghi thu');
  const amount=inputByName('amount');change(amount,'345000');
  await submitForm(amount);
  expect(amount.value).toBe('345000');
  ctx.action.mockResolvedValueOnce({id:'REC',amount:345000});
  await submitForm(amount);
  expect(ctx.action).toHaveBeenCalledTimes(2);
  expect(ctx.action.mock.calls[1]).toEqual(ctx.action.mock.calls[0]);
  const [action,body]=ctx.action.mock.calls[1];
  const invoice=ctx.data.invoices.find(x=>x.id===body.invoiceId);
  expect(action).toBe('payment-record');
  expect(body).toMatchObject({expectedBalance:invoice.total-invoice.paid,expectedVersion:invoice.version||1,amount:345000});
  expect(body.requestId).toBeTruthy();
  expect(screen.queryByRole('dialog')).toBeNull();
});
