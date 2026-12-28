// @vitest-environment jsdom
import { createElement as h } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { AppContext } from '../../src/frontend/context.tsx';
import { Invoices } from '../../src/frontend/pages/Core.tsx';
import { OperationsPages } from '../../src/frontend/pages/Operations.tsx';
import { TenancyPages } from '../../src/frontend/pages/Tenancy.tsx';
import { collections } from '../../src/frontend/types.ts';
import { today } from '../../src/frontend/api.ts';
import { fixture, owner, scope } from './fixture.mjs';

afterEach(cleanup);
const dialog=()=>screen.getByRole('dialog');
const button=(name,root=screen)=>root.getByRole('button',{name});
const click=(name,root)=>fireEvent.click(button(name,root));
const change=(input,value)=>fireEvent.change(input,{target:{value}});
const submit=()=>act(async()=>{fireEvent.submit(dialog().querySelector('form'));});
function mount(page,custom={}){
  const store=fixture();
  const data={...Object.fromEntries(collections.map(k=>[k,store.list(k)])),...custom};
  const reject=async()=>{throw Error('Dữ liệu cần được kiểm tra lại');};
  const ctx={propertyId:'p1',data,user:owner,mutate:vi.fn(reject),notify:vi.fn(),action:vi.fn(reject)};
  const Component=page==='invoices'?Invoices:['documents','assets'].includes(page)?OperationsPages:TenancyPages;
  render(h(AppContext.Provider,{value:ctx},h(Component,{page})));
  return ctx;
}

it('UC32 · không cho xem trước hoặc lưu nháp sau tháng trả phòng',()=>{
  const contract=fixture().get('contracts','c1');
  mount('invoices',{readings:[{...fixture().get('readings','m1'),period:'2026-10'}],contracts:[{...contract,status:'terminating',agreedEndDate:'2026-10-30'}]});
  click('Lập hóa đơn');
  const period=screen.getByLabelText(/Kỳ hóa đơn/);
  change(period,'2026-11');
  expect(screen.getByRole('alert').textContent).toMatch(/tháng trả phòng/);
  expect(button('Kiểm tra & xem trước').disabled).toBe(true);
  expect(button('Lưu nháp').disabled).toBe(true);
  change(period,'2026-10');
  expect(button('Kiểm tra & xem trước').disabled).toBe(false);
});

const priceChange=()=>({
  contracts:[{...fixture().get('contracts','c1'),rent:3600000,addenda:[
    {effectiveDate:'2026-11-01',previousRent:3500000,rent:3600000}]}],
  invoices:[{...scope,id:'D1',contractId:'c1',status:'draft',period:'2026-11',rent:3500000,
    electricOld:1442,electricNew:1522,waterOld:126,waterNew:132,dueDate:'2026-11-05',total:3870000,paid:0}],
});
it('UC21/32 · nháp giữ giá cũ cần đối chiếu giá theo phụ lục',()=>{
  mount('invoices',priceChange());
  click('Sửa / phát hành');
  expect(button('Kiểm tra & xem trước').disabled).toBe(true);
  click('Dùng giá theo phụ lục');
  expect(screen.getByLabelText(/Tiền thuê phòng/).value).toBe('3600000');
  expect(button('Kiểm tra & xem trước').disabled).toBe(false);
});
it('UC21 · có thể đối chiếu giá khác và phải xác nhận lại sau khi sửa',async()=>{
  const ctx=mount('invoices',priceChange());
  click('Sửa / phát hành');
  fireEvent.click(screen.getByRole('checkbox',{name:/đối chiếu/i}));
  expect(button('Kiểm tra & xem trước').disabled).toBe(false);
  await submit();
  expect(ctx.action).toHaveBeenCalledWith('invoice-preview',expect.objectContaining({reviewedRentBasis:expect.any(String)}));
  change(screen.getByLabelText(/Tiền thuê phòng/),'3300000');
  expect(button('Kiểm tra & xem trước').disabled).toBe(true);
});

it.each([
  ['deposits','Ghi nhận cọc','amount','100000'],
  ['vehicles','Thêm mới','plate','59X-12345'],
  ['amenities','Đặt lịch','startTime','08:15'],
])('%s · xóa lỗi cũ khi sửa dữ liệu',async(page,open,name,newValue)=>{
  mount(page,{amenities:[{...scope,id:'a1',name:'Sân',active:true,capacity:2}]});
  click(open);
  const tenant=dialog().querySelector('[name=tenantId]');
  if(tenant)change(tenant,'t1');
  await submit();
  expect(screen.getByRole('alert').textContent).toBeTruthy();
  change(dialog().querySelector('[name='+name+']'),newValue);
  expect(screen.queryByRole('alert')).toBeNull();
});

it('UC40 · cuộn dọc bỏ tiêu điểm của ô số tiền cọc, cuộn ngang không ảnh hưởng',()=>{
  mount('deposits');
  click('Ghi nhận cọc');
  const input=dialog().querySelector('[name=amount]');
  input.focus();
  fireEvent.wheel(input,{deltaX:10});
  expect(document.activeElement).toBe(input);
  fireEvent.wheel(input,{deltaY:-20});
  expect(document.activeElement).not.toBe(input);
});

it('UC58 · lỗi tài liệu cũ không còn khi mở lại hoặc chọn tệp khác',async()=>{
  mount('documents');
  click('Thêm tài liệu');
  await submit();
  expect(screen.getByRole('alert').textContent).toMatch(/nội dung/);
  click('Đóng',within(dialog()));
  click('Thêm tài liệu');
  expect(screen.queryByRole('alert')).toBeNull();
  await submit();
  fireEvent.change(dialog().querySelector('input[type=file]'),{target:{files:[new File(['ok'],'ok.txt')]}});
  expect(screen.queryByRole('alert')).toBeNull();
});

it('UC49 · lịch sử tài sản tải riêng khi mở và hiển thị tình trạng bằng tiếng Việt',async()=>{
  const request=vi.fn(async()=>Response.json({records:[{id:'a1',collection:'assets',recordId:'asset',changes:[{field:'status',before:'good',after:'broken'}]}]}));
  vi.stubGlobal('fetch',request);
  mount('assets',{assets:[{...scope,id:'asset',name:'Ghế',status:'broken'}]});
  expect(request).not.toHaveBeenCalled();
  click('Lịch sử');
  await waitFor(()=>expect(dialog().textContent).toMatch(/(?:Hoạt động tốt|Sử dụng tốt) → Hư hỏng/));
  expect(request).toHaveBeenCalledTimes(1);
  expect(request.mock.calls[0][0]).toBe('/api/audits?collection=assets&recordId=asset');
});

it('UC49 · báo lỗi khi không tải được lịch sử tài sản',async()=>{
  vi.stubGlobal('fetch',vi.fn(async()=>Response.json({error:'Máy chủ đang bận.'},{status:503})));
  mount('assets',{assets:[{...scope,id:'asset',name:'Ghế',status:'broken'}]});
  click('Lịch sử');
  await waitFor(()=>expect(dialog().textContent).toContain('Máy chủ đang bận.'));
});

it('UC42 · hoàn cọc có trong sổ để đối chiếu nhưng không tính vào chi phí',()=>{
  const date=today();
  mount('transactions',{transactions:[
    {...scope,id:'in',type:'income',amount:3000000,date,category:'Tiền phòng',source:'invoice'},
    {...scope,id:'fix',type:'expense',amount:200000,date,category:'Sửa chữa'},
    {...scope,id:'back',type:'expense',amount:1500000,date,category:'Hoàn cọc',source:'deposit_settlement'}]});
  const text=document.body.textContent;
  expect(text).toContain('1.500.000');
  expect(text).toContain('2.800.000');
  expect(text).not.toContain('1.700.000');
  expect(text).not.toContain('1.300.000');
});

it.each([
  ['draft',null,'Bản nháp'],
  ['confirmed',null,'Chờ người thuê xác nhận'],
  ['confirmed','2026-11-01','Đã xác nhận hai bên'],
])('UC50 · trạng thái danh sách và chi tiết thống nhất khi %s, người thuê %s',(status,tenantAcceptedAt,label)=>{
  mount('handovers',{handovers:[{...scope,id:'h1',type:'move_in',date:'2026-11-01',status,tenantAcceptedAt}]});
  const row=button('Xem biên bản').closest('tr');
  expect(row.textContent).toContain(label);
  click('Xem biên bản');
  expect(dialog().textContent).toContain(label);
});
