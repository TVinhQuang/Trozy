import './role-document.mjs';
import {afterAll,afterEach,beforeAll,expect,it,vi} from 'vitest';
import {createElement as h} from 'react';
import {act,cleanup,fireEvent,render,screen,waitFor,within} from '@testing-library/react';
import {openStore,safeUser} from '../../src/backend/db.mjs';
import {seedDemo} from '../../src/backend/seed.mjs';
import {dataFor} from '../../src/backend/domain.mjs';
import {AppContext} from '../../src/frontend/context.tsx';
import {CorePages} from '../../src/frontend/pages/Core.tsx';
import {OperationsPages} from '../../src/frontend/pages/Operations.tsx';
import {TenancyPages} from '../../src/frontend/pages/Tenancy.tsx';

let store;
const own={ownerId:'owner_demo',propertyId:'property_01',roomId:'room_101',tenantId:'tenant_01'};
beforeAll(()=>{
  store=openStore(':memory:');seedDemo(store);
  store.put('tickets',{...own,id:'wish',category:'renew',contractId:'contract_01',requestedDate:'2028-03-31',title:'Đề nghị gia hạn hợp đồng',body:'Ngày dự kiến: 31/3/2028\nXin thuê thêm một thời gian.',status:'open',messages:[]});
  store.put('tickets',{...own,id:'other',roomId:'room_102',tenantId:'tenant_02',category:'Góp ý',title:'Thêm chỗ phơi đồ',body:'Mong có thêm chỗ phơi đồ.',status:'resolved',messages:[]});
  store.put('notifications',{...own,id:'to-owner',tenantId:undefined,recipientUserId:'owner_demo',title:'Yêu cầu hỗ trợ mới',body:'Phòng 101',kind:'support',ticketId:'wish',readBy:[]});
});
afterAll(()=>store.close());
afterEach(cleanup);
function mount(role,page,change=()=>{}){
  const raw=store.db.prepare('SELECT * FROM users WHERE id=?').get(role==='landlord'?'owner_demo':'user_tenant');
  const data=structuredClone(dataFor(store,raw)),user=safeUser(raw);change(data);
  vi.stubGlobal('fetch',vi.fn(async url=>{
    const row=data.contracts.find(row=>String(url).endsWith('/contracts/'+row.id));
    return row?Response.json(row):Response.json({error:'Không có dữ liệu thử.'},{status:503});
  }));
  const ctx={user,data,bootstrap:{user,data},page,propertyId:'property_01',setPropertyId:vi.fn(),navigate:vi.fn(),
    mutate:vi.fn(async()=>({})),action:vi.fn(async()=>({})),remove:vi.fn(),notify:vi.fn(),refresh:vi.fn()};
  const Page=['rooms','payments'].includes(page)?CorePages:['tickets','notifications'].includes(page)?OperationsPages:TenancyPages;
  render(h(AppContext.Provider,{value:ctx},h(Page,{page,onLogout:vi.fn()})));
  return ctx;
}
const click=(name,root=screen)=>fireEvent.click(root.getAllByRole('button',{name,exact:true})[0]);
const set=(field,value)=>fireEvent.change(field,{target:{value}});
const modal=()=>within(screen.getByRole('dialog'));
const submit=()=>act(async()=>{fireEvent.submit(screen.getByRole('dialog').querySelector('form'));});
const open=title=>click('Mở trao đổi',within(screen.getByText(title,{exact:true}).closest('tr')));

it('UC57 · lọc yêu cầu theo loại và phòng, từ chối kèm lý do',async()=>{
  const ctx=mount('landlord','tickets');
  set(screen.getByLabelText('Lọc loại yêu cầu'),'Góp ý');
  expect(screen.queryByText('Đề nghị gia hạn hợp đồng')).toBeNull();
  set(screen.getByLabelText('Lọc theo phòng'),'room_101');
  expect(screen.getByText('Không có yêu cầu khớp bộ lọc')).toBeTruthy();
  set(screen.getByLabelText('Lọc loại yêu cầu'),'Gia hạn hợp đồng');
  open('Đề nghị gia hạn hợp đồng');
  click('Mở hợp đồng',modal());expect(ctx.navigate).toHaveBeenCalledWith('contracts','contract_01');
  click('Từ chối yêu cầu',modal());
  set(modal().getByLabelText(/Lý do từ chối/),'  ');await submit();
  expect(ctx.action).not.toHaveBeenCalled();
  set(modal().getByLabelText(/Lý do từ chối/),'Phòng đã có người đặt');await submit();
  expect(ctx.action).toHaveBeenCalledWith('ticket-transition',{id:'wish',status:'resolved',rejected:true,reason:'Phòng đã có người đặt'});
  expect(modal().queryByLabelText(/Lý do từ chối/)).toBeNull();
});

it('UC56 · người thuê mở lại yêu cầu phải ghi lý do, đề nghị đã rút thì không mở lại được',async()=>{
  const close=extra=>data=>Object.assign(data.tickets.find(row=>row.id==='wish'),{status:'resolved',...extra});
  const ctx=mount('tenant','tickets',close({rejectedAt:'2026-12-01'}));
  expect(screen.getByText('Đã từ chối')).toBeTruthy();
  open('Đề nghị gia hạn hợp đồng');click('Mở lại yêu cầu',modal());
  expect(ctx.action).not.toHaveBeenCalled();
  set(modal().getByLabelText(/Lý do mở lại/),'Em xin trao đổi thêm');await submit();
  expect(ctx.action).toHaveBeenCalledWith('ticket-transition',{id:'wish',status:'open',reason:'Em xin trao đổi thêm'});
  cleanup();
  mount('tenant','tickets',close({cancelledAt:'2026-12-01'}));
  open('Đề nghị gia hạn hợp đồng');
  expect(modal().queryByRole('button',{name:'Mở lại yêu cầu'})).toBeNull();
});

it('UC21 UC22 · chủ trọ thấy đề nghị của người thuê và biểu mẫu điền sẵn theo đề nghị',async()=>{
  const ctx=mount('landlord','contracts');
  click('Phòng 101 · Gia hạn đến 31/3/2028');
  expect(modal().getByText('Xin thuê thêm một thời gian.')).toBeTruthy();
  click('Gia hạn theo đề nghị',modal());
  expect(modal().getByLabelText(/Ngày kết thúc mới/).value).toBe('2028-03-31');
  await submit();
  expect(ctx.action).toHaveBeenCalledWith('contract-renew',expect.objectContaining({id:'contract_01',endDate:'2028-03-31'}));
  cleanup();
  const leaving=mount('landlord','contracts',data=>Object.assign(data.tickets.find(row=>row.id==='wish'),{category:'move_out',requestedDate:'2027-05-20',body:'Ngày dự kiến: 20/5/2027\nEm chuyển chỗ làm.'}));
  click('Phòng 101 · Trả phòng ngày 20/5/2027');click('Duyệt trả phòng',modal());
  expect(modal().getByLabelText(/Ngày trả phòng/).value).toBe('2027-05-20');
  await submit();
  expect(leaving.action).toHaveBeenCalledWith('contract-end',{id:'contract_01',endDate:'2027-05-20',reason:'Em chuyển chỗ làm.'});
});

it('UC20 · chủ trọ hủy hợp đồng chờ hiệu lực, nhập phần cọc hoàn và giữ lại; người thuê chỉ xem',async()=>{
  const waiting=data=>{
    Object.assign(data.contracts.find(row=>row.id==='contract_01'),{status:'scheduled',startDate:'2098-02-01',endDate:'2099-01-31'});
    data.deposits=[{...own,id:'coc',contractId:'contract_01',type:'receipt',amount:3000000,date:'2026-12-01'}];
  };
  const openDetail=async()=>{await act(async()=>click('Chi tiết',within(screen.getAllByText('Chờ hiệu lực')[0].closest('tr'))));};
  const ctx=mount('landlord','contracts',waiting);
  await openDetail();
  expect(modal().queryByRole('button',{name:'Kết thúc hợp đồng'})).toBeNull();
  click('Hủy hợp đồng',modal());
  expect(modal().getByText(/Đang giữ 3\.000\.000/)).toBeTruthy();
  set(modal().getByLabelText(/Lý do hủy/),'Người thuê đổi ý');
  set(modal().getByLabelText(/Số tiền hoàn/),'2000000');
  set(modal().getByLabelText(/Số tiền giữ lại/),'1000000');
  await submit();
  expect(ctx.action).toHaveBeenCalledWith('contract-cancel',{id:'contract_01',reason:'Người thuê đổi ý',refundAmount:2000000,keptAmount:1000000});
  cleanup();
  mount('landlord','contracts',data=>{waiting(data);data.deposits=[];});
  await openDetail();click('Hủy hợp đồng',modal());
  expect(modal().queryByLabelText(/Số tiền hoàn/)).toBeNull();
  cleanup();
  mount('tenant','contracts',waiting);
  await openDetail();
  expect(modal().queryByRole('button',{name:'Hủy hợp đồng'})).toBeNull();
});

it('UC55 · lọc thông báo hỗ trợ, mở đúng yêu cầu và không đếm người thuê đã đọc thông báo riêng của chủ trọ',()=>{
  const ctx=mount('landlord','notifications');
  set(screen.getByLabelText('Lọc loại thông báo'),'support');
  const card=within(screen.getByText('Yêu cầu hỗ trợ mới').closest('article'));
  expect(card.getByText('Hỗ trợ')).toBeTruthy();
  expect(card.queryByText(/Trạng thái người nhận/)).toBeNull();
  click('Mở yêu cầu',card);
  expect(ctx.navigate).toHaveBeenCalledWith('tickets','wish');
});

it('UC13 · đổi trạng thái phòng phải ghi lý do, sửa thông tin khác thì không hỏi',async()=>{
  const ctx=mount('landlord','rooms');
  click('Chỉnh sửa phòng 103');
  expect(modal().queryByLabelText(/Lý do đổi trạng thái/)).toBeNull();
  set(modal().getByLabelText(/^Trạng thái/),'maintenance');
  const reason=modal().getByLabelText(/Lý do đổi trạng thái/);
  expect(reason.required).toBe(true);set(reason,'Sơn lại tường');
  await submit();
  expect(ctx.mutate).toHaveBeenCalledWith('rooms',expect.objectContaining({status:'maintenance',statusReason:'Sơn lại tường'}),'room_103');
  cleanup();
  mount('landlord','rooms');click('Chỉnh sửa phòng 101');
  fireEvent.click(modal().getByLabelText('Đang bảo trì trong thời gian thuê'));
  expect(modal().getByLabelText(/Lý do đổi trạng thái/).required).toBe(false);
});

it('UC38 · chọn nhiều khoản nợ để nhắc một lần, khoản gửi lỗi vẫn được giữ lại',async()=>{
  const ctx=mount('landlord','payments',data=>{
    const [first]=data.invoices;
    data.invoices=['A','B','C'].map((id,index)=>({...first,id,status:'issued',total:1000,paid:0,period:index===2?'2026-09':'2026-10',dueDate:'2026-10-0'+(index+1)}));
  });
  set(screen.getByLabelText('Kỳ hóa đơn'),'2026-10');
  fireEvent.click(screen.getByLabelText('Chọn tất cả (2)'));
  ctx.action.mockImplementationOnce(async()=>{throw Error('Mất kết nối');});
  click('Nhắc các khoản đã chọn (2)');
  await waitFor(()=>expect(ctx.notify).toHaveBeenCalled());
  expect(ctx.action.mock.calls).toEqual([['debt-reminder-send',{invoiceId:'A'}],['debt-reminder-send',{invoiceId:'B'}]]);
  expect(ctx.notify.mock.calls[0][1]).toBe('error');
  click('Nhắc các khoản đã chọn (1)');
  await waitFor(()=>expect(ctx.notify).toHaveBeenLastCalledWith('Đã gửi 1 nhắc thanh toán.'));
  expect(ctx.action).toHaveBeenLastCalledWith('debt-reminder-send',{invoiceId:'A'});
});

it('UC61 · tiện ích có giờ mở cửa và gợi ý khung giờ trong giờ đó',()=>{
  mount('landlord','amenities',data=>Object.assign(data.amenities[0],{active:true,openFrom:'09:00',openUntil:'21:00'}));
  expect(screen.getByText('09:00 – 21:00')).toBeTruthy();
  click('Đặt lịch');
  expect(modal().getByText(/Mở cửa từ 09:00 đến 21:00/)).toBeTruthy();
  expect(modal().getByLabelText(/Giờ bắt đầu/).value).toBe('09:00');
  expect(modal().getByLabelText(/Giờ kết thúc/).value).toBe('10:00');
});
