import './role-document.mjs';
import {it, expect, vi, beforeAll, afterAll, afterEach, beforeEach} from 'vitest';
import {createElement as h} from 'react';
import {render, fireEvent, cleanup, screen, within, waitFor} from '@testing-library/react';
import {openStore, safeUser} from '../../src/backend/db.mjs';
import {seedDemo} from '../../src/backend/seed.mjs';
import {dataFor} from '../../src/backend/domain.mjs';
import {AppContext} from '../../src/frontend/context.tsx';
import {CorePages} from '../../src/frontend/pages/Core.tsx';

import {OperationsPages} from '../../src/frontend/pages/Operations.tsx';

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
function mount(role,page,configure){
  const raw=store.db.prepare('SELECT * FROM users WHERE id=?').get(role==='chu'?'owner_demo':'user_tenant');
  const data=dataFor(store,raw),user=safeUser(raw);
  configure(data);
  fetch.mockImplementation(async url=>{
    const [,key,id]=String(url).match(/^\/api\/(tenants|contracts|invoices|documents)\/([^/?]+)$/)||[];
    const row=data[key]?.find(row=>row.id===decodeURIComponent(id));
    if(row)return Response.json(row);
    return Response.json({error:'Không tải được dữ liệu thử.'},{status:503});
  });
  const ctx={user,data,bootstrap:{user,data},page,propertyId:'property_01',setPropertyId:vi.fn(),navigate:vi.fn(),
    mutate:vi.fn(failed),action:vi.fn(failed),remove:vi.fn(failed),notify:vi.fn(),refresh:vi.fn()};
  const Page=page==='documents'?OperationsPages:CorePages;
  render(h(AppContext.Provider,{value:ctx},h(Page,{page,onLogout:vi.fn()})));
  return ctx;
}
const click=(name,root=screen)=>fireEvent.click(root.getAllByRole('button',{name,exact:true})[0]);
const modal=()=>within(screen.getByRole('dialog'));

function payments(){
  const ctx=mount('chu','payments',data=>{
    const base={propertyId:'property_01',roomId:'room_101',tenantId:'tenant_01'};
    data.credits=[{...base,id:'credit',balance:50000}];
    data.payments=[{...base,invoiceId:'bill',id:'report',kind:'transfer_report',amount:30000,
      status:'pending',date:'2026-10-01'}];
    data.invoices=[
      {...base,id:'bill',period:'2026-10',version:2,status:'issued',total:100000,paid:70000,dueDate:'2026-10-22'},
      {...base,id:'future',tenantId:'tenant_02',period:'2030-10',status:'issued',total:100000,paid:0,dueDate:'2099-12-31'},
      {...base,id:'paid',period:'2026-09',status:'issued',total:100000,paid:100000,dueDate:'2026-09-22'},
    ];
  });
  ctx.action.mockResolvedValue({id:'receipt',amount:30000});
  return ctx;
}
const set=(field,value)=>fireEvent.change(field,{target:{value}});
afterEach(()=>vi.restoreAllMocks());

it('UC37 · xác nhận theo số dư và phiên bản, giữ thông tin đối chiếu khi lỗi',async()=>{
  const {action}=payments();
  action.mockRejectedValueOnce(Error('Số dư đã thay đổi'));
  click('Xác nhận nhận tiền');
  set(modal().getByRole('spinbutton'),'25000');
  set(modal().getByLabelText(/Mã tham chiếu/),'QA-local');
  click('Xác nhận số tiền thực nhận');
  expect(await screen.findByText('Số dư đã thay đổi')).toBeTruthy();
  expect(action).toHaveBeenCalledWith('payment-confirm-transfer',expect.objectContaining({
    id:'report',amount:25000,expectedBalance:30000,expectedVersion:2,reference:'QA-local'}));
  expect(modal().getByRole('spinbutton').value).toBe('25000');
  click('Xác nhận số tiền thực nhận');
  await waitFor(()=>expect(screen.queryByRole('dialog')).toBeNull());
});

it('UC37 · từ chối phải có lý do, lỗi được thông báo',async()=>{
  const {action,notify}=payments();
  vi.spyOn(window,'prompt').mockReturnValueOnce(null).mockReturnValueOnce('  ').mockReturnValue('Chưa nhận tiền');
  click('Từ chối');click('Từ chối');
  expect(action).not.toHaveBeenCalled();
  action.mockRejectedValueOnce(Error('Trạng thái đã đổi'));
  click('Từ chối');
  await waitFor(()=>expect(notify).toHaveBeenCalledWith('Trạng thái đã đổi','error'));
  click('Từ chối');
  expect(action).toHaveBeenLastCalledWith('payment-reject-transfer',{id:'report',reason:'Chưa nhận tiền'});
  await waitFor(()=>expect(notify).toHaveBeenCalledWith('Đã từ chối báo chuyển khoản.'));
});

it('Chỉ áp dụng tín dụng đúng người, giới hạn theo nợ, cùng mã khi gửi lại',async()=>{
  const {action}=payments();
  click('Áp dụng vào hóa đơn');
  const select=modal().getByRole('combobox');
  expect(Array.from(select.options,o=>o.value)).toEqual(['','bill']);
  expect(modal().getByRole('button',{name:'Xác nhận áp dụng'}).disabled).toBe(true);
  set(select,'bill');
  expect(modal().getByRole('spinbutton').max).toBe('30000');
  action.mockRejectedValueOnce(Error('Phản hồi bị mất'));
  click('Xác nhận áp dụng');
  await screen.findByText('Phản hồi bị mất');
  click('Xác nhận áp dụng');
  await waitFor(()=>expect(screen.queryByRole('dialog')).toBeNull());
  expect(action.mock.calls[0]).toEqual(action.mock.calls[1]);
  expect(action).toHaveBeenCalledWith('payment-apply-credit',expect.objectContaining({
    requestId:expect.any(String),amount:30000,creditId:'credit',invoiceId:'bill'}));
});

it('Hoàn số dư có ghi chú và gửi lại an toàn',async()=>{
  const {action}=payments();
  click('Hoàn số dư');
  expect(modal().getByRole('spinbutton').max).toBe('50000');
  set(modal().getByRole('spinbutton'),'12000');
  set(modal().getByRole('combobox'),'cash');
  set(modal().getByRole('textbox'),'Đã hoàn tại phòng');
  action.mockRejectedValueOnce(Error('Lỗi tạm thời'));
  click('Xác nhận',modal());
  await screen.findByText('Lỗi tạm thời');
  click('Xác nhận',modal());
  await waitFor(()=>expect(screen.queryByRole('dialog')).toBeNull());
  expect(action.mock.calls[0]).toEqual(action.mock.calls[1]);
  expect(action).toHaveBeenCalledWith('payment-refund',expect.objectContaining({
    requestId:expect.any(String),amount:12000,creditId:'credit',method:'cash'}));
});

it('Lọc khoản quá hạn, nợ một phần, ngày đến hạn và gửi nhắc đúng hóa đơn',async()=>{
  const {action,notify}=payments();
  const filter=screen.getByLabelText(/Trạng thái công nợ/);
  set(filter,'upcoming');
  expect(screen.getAllByText('Gửi nhắc')).toHaveLength(1);
  set(screen.getByLabelText(/Đến hạn trước/),'2028-01-01');
  expect(screen.queryByText('Gửi nhắc')).toBeNull();
  set(filter,'overdue');
  expect(screen.getAllByText('Gửi nhắc')).toHaveLength(1);
  set(filter,'partial');
  action.mockRejectedValueOnce(Error('Mất kết nối'));
  click('Gửi nhắc');
  await waitFor(()=>expect(notify).toHaveBeenCalledWith('Mất kết nối','error'));
  click('Gửi nhắc');
  await waitFor(()=>expect(action).toHaveBeenCalledWith('debt-reminder-send',{invoiceId:'bill'}));
});

it('F05 · chỉ truy thu sau bước xem lại, đổi tiền hủy xác nhận, thử lại không đổi mã',async()=>{
  const {action,notify}=mount('chu','invoices',data=>{
    const bill=data.invoices.find(x=>x.id==='HD-10-101');
    Object.assign(bill,{contractId:'contract_01',status:'issued',finalInvoice:true});
    data.invoices=[bill];
    Object.assign(data.contracts.find(x=>x.id===bill.contractId),{status:'ended',agreedEndDate:'2026-10-31'});
  });
  click('Chi tiết');
  fireEvent.click(await screen.findByRole('button',{name:'Truy thu'}));
  const form=modal().getByRole('spinbutton').form;
  expect(form.elements.period.max).toBe('2026-10');
  set(form.elements.amount,'50000');
  set(form.elements.reason,'X');
  fireEvent.submit(form);
  expect(modal().getByRole('alert').textContent).toMatch(/lý do/);
  set(form.elements.reason,'Khoản phí còn thiếu');
  click('Xem lại khoản truy thu');
  expect(modal().getByRole('button',{name:'Xác nhận truy thu'})).toBeTruthy();
  fireEvent.input(form.elements.amount,{target:{value:'60000'}});
  expect(modal().queryByRole('button',{name:'Xác nhận truy thu'})).toBeNull();
  click('Xem lại khoản truy thu');
  expect(action).not.toHaveBeenCalled();
  action.mockRejectedValueOnce(Error('Chưa có phản hồi')).mockResolvedValueOnce({id:'bill-extra'});
  click('Xác nhận truy thu');
  await screen.findByText('Chưa có phản hồi');
  click('Xác nhận truy thu');
  await waitFor(()=>expect(screen.queryByRole('dialog')).toBeNull());
  expect(action.mock.calls[0]).toEqual(action.mock.calls[1]);
  expect(action).toHaveBeenCalledWith('invoice-recover',expect.objectContaining({
    id:'HD-10-101',period:'2026-10',requestId:expect.any(String),confirmed:true,amount:60000,
    reason:'Khoản phí còn thiếu'}));
  expect(notify).toHaveBeenCalledWith(expect.stringMatching(/bill-extra/));
});

const sharedDoc={id:'sample',name:'Nội quy',propertyId:'property_01',category:'other',
  visibility:'landlord',version:2,content:'Lần hai',versions:[{version:1,content:'Lần đầu',updatedAt:'2026-10-01'}]};
const documents=(row=sharedDoc)=>mount('chu','documents',data=>{data.documents=[structuredClone(row)];});

it('Người xem được chọn phiên bản cũ nhưng không sửa nội dung khi xem',async()=>{
  const {mutate}=documents();
  click('Xem');
  await screen.findByText('Lần hai');
  set(modal().getByRole('combobox'),'1');
  expect(modal().getByText('Lần đầu')).toBeTruthy();
  expect(mutate).not.toHaveBeenCalled();
});
it('Không lưu tài liệu rỗng hoặc cấp quyền theo phòng khi chưa chọn người nhận',async()=>{
  const {mutate}=documents();
  mutate.mockResolvedValue({});
  click('Thêm tài liệu');
  const form=modal().getByLabelText(/Tên tài liệu/).form;
  set(form.elements.name,'Nội quy chung');
  set(form.elements.visibility,'tenant');
  fireEvent.submit(form);
  await screen.findByText(/Chọn người thuê hoặc phòng được phép/);
  set(form.elements.roomId,'room_101');
  fireEvent.submit(form);
  await screen.findByText(/Thêm nội dung tài liệu/);
  expect(mutate).not.toHaveBeenCalled();
  set(form.elements.content,'Cập nhật nội quy');
  fireEvent.submit(form);
  await waitFor(()=>expect(screen.queryByRole('dialog')).toBeNull());
  expect(mutate).toHaveBeenCalledWith('documents',expect.objectContaining({
    version:1,roomId:'room_101',propertyId:'property_01',visibility:'tenant',isTemplate:false}),undefined);
});
it('Sửa tài liệu giữ tệp cũ, tăng phiên bản và mặc định giới hạn mẫu cho chủ trọ',async()=>{
  const {mutate}=documents({...sharedDoc,fileId:'old-file',visibility:'all'});
  mutate.mockResolvedValue({});
  click('Sửa');
  fireEvent.click(modal().getByRole('checkbox'));
  click('Lưu phiên bản mới');
  await waitFor(()=>expect(mutate).toHaveBeenCalledWith('documents',expect.objectContaining({
    version:3,visibility:'landlord',fileId:'old-file',isTemplate:true}),'sample'));
});
it('Dùng mẫu tạo một bản mới và không đổi mẫu gốc',async()=>{
  const {mutate}=documents({...sharedDoc,isTemplate:true});
  mutate.mockResolvedValue({});
  click('Mẫu hợp đồng & biểu mẫu');
  click('Dùng mẫu');
  const form=modal().getByLabelText(/Tên tài liệu/).form;
  expect(form.elements.content.value).toBe('Lần hai');
  set(form.elements.tenantId,'tenant_01');
  fireEvent.submit(form);
  await waitFor(()=>expect(mutate).toHaveBeenCalledWith('documents',expect.objectContaining({
    version:1,visibility:'tenant',tenantId:'tenant_01',isTemplate:false}),undefined));
});
it('Hủy xóa và xác nhận lại tài liệu',async()=>{
  const {remove}=documents();
  remove.mockResolvedValue({});
  click('Xóa');click('Hủy',modal());
  expect(remove).not.toHaveBeenCalled();
  click('Xóa');click('Xóa tài liệu',modal());
  await waitFor(()=>expect(remove).toHaveBeenCalledWith('documents','sample'));
});
