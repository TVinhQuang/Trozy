import './role-document.mjs';
import {it,expect,vi,afterEach} from 'vitest';
import {createElement as h} from 'react';
import {cleanup,render,screen,fireEvent,within,waitFor} from '@testing-library/react';
import {PrivacyRequests} from '../../src/frontend/privacy-requests.tsx';
import {AppContext} from '../../src/frontend/context.tsx';
import {meterPhotoExpiry} from '../../src/shared/file-policy.mjs';
import {createApp} from '../../src/backend/server.mjs';

afterEach(cleanup);
it.each([
  ['2024-01-31T10:15:00+07:00','2024-02-29T10:15:00+07:00'],
  ['2026-01-30T23:59:00+07:00','2026-02-28T23:59:00+07:00'],
  ['2026-12-31T23:59:00+07:00','2027-01-31T23:59:00+07:00'],
  ['2026-03-31T17:00:00Z','2026-04-30T17:00:00Z'],
])('NFR-02 · một tháng theo giờ Việt Nam từ %s',(created,until)=>{
  expect(meterPhotoExpiry(created)*1000).toBe(Date.parse(until));
});
it('NFR-02 · dọn nội dung ảnh hết hạn, giữ metadata, tệp khác và ảnh còn hạn',async()=>{
  const app=createApp({dbPath:':memory:',seed:true});
  try{
    const {db}=app.store;
    const insert=db.prepare('INSERT INTO files(id,owner_id,uploader_id,property_id,room_id,name,type,bytes,purpose,created_at,expires_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)');
    for(const [id,purpose,expiry] of [['old','meter',1],['current','meter',Math.ceil(Date.now()/1000)+3600],['attachment','attachment',null]]){
      insert.run(id,'owner_demo','owner_demo','property_01','room_101','test.png','image/png',Buffer.from('QA'),purpose,'2026-01-01',expiry);
    }
    expect(app.store.fileInfo('old')).toBeUndefined();
    await new Promise(resolve=>setImmediate(resolve));
    const size=id=>db.prepare('SELECT length(bytes) AS n FROM files WHERE id=?').get(id).n;
    expect([size('old'),size('current'),size('attachment')]).toEqual([0,2,2]);
  }finally{await app.close();}
});
const request={id:'request',propertyId:'p',personId:'t',tenantId:'t',createdAt:'2026-12-01',status:'pending',
  source:'linked',fields:['phone','invoices'],subjectName:'Khách thuê',requesterName:'Khách thuê'};
const decisions=[{field:'phone',eligible:true,reason:'Đã tất toán'},{field:'invoices',eligible:false,reason:'Còn cần đối chiếu'}];
function open(rows,role='landlord'){
  const action=vi.fn(async()=>({})), notify=vi.fn();
  const ctx={user:{role,tenantId:'t'},notify,action,data:{privacyRequests:rows,rooms:[{id:'r',code:'101'}],
    tenants:[{id:'t',propertyId:'p',name:'Khách thuê',roomId:'r'}],issues:[],tickets:[{id:'case',status:'open',tenantId:'t',title:'Vấn đề thiết bị'}]}};
  render(h(AppContext.Provider,{value:ctx},h(PrivacyRequests,{propertyId:'p'})));
  return action;
}
const click=name=>fireEvent.click(screen.getByRole('button',{name}));
const modal=()=>within(screen.getByRole('dialog'));
it('UC67 · xem trước phân tách liên hệ và hóa đơn, kết quả cũ không được xác nhận lần hai',async()=>{
  const action=open([request,{...request,id:'other',propertyId:'other'}]);
  action.mockResolvedValueOnce({status:'reviewed',previewId:'one',decisions}).mockRejectedValueOnce(Error('Cần xem lại'));
  click('Kiểm tra yêu cầu');
  expect(modal().getByText('Vấn đề thiết bị')).toBeTruthy();
  fireEvent.change(modal().getByRole('combobox'),{target:{value:'yes'}});
  click('Xem trước kết quả');
  await screen.findByText(/Có thể xóa/);
  expect(modal().getByText(/Giữ lại/)).toBeTruthy();
  click('Xác nhận xóa các trường đủ điều kiện');
  await screen.findByText('Cần xem lại');
  expect(action).toHaveBeenLastCalledWith('privacy-confirm',{id:request.id,previewId:'one',fields:['phone'],confirmed:true});
  expect(screen.queryByRole('button',{name:/Xác nhận xóa/})).toBeNull();
  expect(modal().getByRole('button',{name:'Xem trước kết quả'})).toBeTruthy();
});
it('UC67 · đề nghị do người được ủy quyền gửi cần xác minh cả hai điều kiện',async()=>{
  const action=open([{...request,source:'delegate'}]);
  action.mockResolvedValueOnce({status:'reviewed',previewId:'two',decisions:[decisions[1]]});
  click('Kiểm tra yêu cầu');
  const identity=modal().getByLabelText(/Đã đối chiếu trực tiếp/),authority=modal().getByLabelText(/Đã kiểm tra ủy quyền/);
  expect(identity.required && authority.required).toBe(true);
  fireEvent.click(identity);fireEvent.click(authority);
  fireEvent.change(modal().getByRole('combobox'),{target:{value:'no'}});
  click('Xem trước kết quả');
  await screen.findByText('Xác nhận giữ lại toàn bộ');
  expect(action).toHaveBeenCalledWith('privacy-preview',expect.objectContaining({identityChecked:true,authorityChecked:true,settled:false}));
  click('Kiểm tra lại');
  click('Từ chối yêu cầu');
  click('Ghi nhận từ chối');
  await waitFor(()=>expect(action).toHaveBeenLastCalledWith('privacy-reject',expect.objectContaining({id:'request'})));
});
it('UC67 · chỉ trả kết quả trực tiếp cho yêu cầu ngoài hệ thống đã xử lý',async()=>{
  const action=open([{...request,source:'external',status:'partial',decisions,finishedAt:'2026-12-10'}]);
  click('Xem chi tiết');
  expect(modal().getByText(/Đã xóa/)).toBeTruthy();
  click(/Đã trả kết quả trực tiếp/);
  await waitFor(()=>expect(action).toHaveBeenCalledWith('privacy-delivered',{id:'request'}));
});
it('Người thuê có thể rút yêu cầu đang chờ mà không xóa thông tin',async()=>{
  const action=open([request],'tenant');
  click('Rút yêu cầu');
  expect(action).not.toHaveBeenCalled();
  click('Xác nhận hủy yêu cầu');
  await waitFor(()=>expect(action).toHaveBeenCalledWith('privacy-cancel',{id:'request'}));
});

it('UC67 · chủ trọ ghi nhận yêu cầu nhận bản sao, xem trước rồi mới tải tệp',async()=>{
  const copy={...request,kind:'copy',source:'external',fields:['contracts','vehicles'],requesterName:'Khách thuê'};
  const saved=vi.spyOn(URL,'createObjectURL').mockReturnValue('blob:copy');vi.spyOn(URL,'revokeObjectURL').mockReturnValue();
  const action=open([copy]);
  click('Tiếp nhận yêu cầu bên ngoài');
  const choose=(label,value)=>fireEvent.change(modal().getByLabelText(label),{target:{value}});
  choose(/Loại yêu cầu/,'copy');choose(/^Hồ sơ thuê/,'t');choose(/Họ tên người gửi/,'Khách thuê');
  expect(modal().queryByLabelText('Email đăng nhập')).toBeNull();
  fireEvent.click(modal().getByLabelText('Hợp đồng'));click('Ghi nhận yêu cầu');
  await waitFor(()=>expect(action).toHaveBeenCalledWith('privacy-submit',expect.objectContaining({kind:'copy',tenantId:'t',fields:['contracts']})));
  await waitFor(()=>expect(screen.queryByRole('dialog')).toBeNull());

  action.mockResolvedValueOnce({status:'reviewed',previewId:'three',decisions:[{field:'contracts',eligible:true,reason:'1 bản ghi.'},{field:'vehicles',eligible:false,reason:'Chưa có dữ liệu.'}]});
  click('Kiểm tra yêu cầu');
  expect(modal().queryByLabelText(/Tình trạng tất toán/)).toBeNull();
  fireEvent.click(modal().getByLabelText(/Đã đối chiếu trực tiếp/));click('Xem trước kết quả');
  await screen.findByText(/Sẽ xuất/);expect(modal().getByText(/Không xuất/)).toBeTruthy();
  action.mockResolvedValueOnce({id:'request',copiedFields:['contracts']}).mockResolvedValueOnce({format:'trozy-copy-v1'});
  click('Xác nhận và tải bản sao');
  await waitFor(()=>expect(action).toHaveBeenLastCalledWith('privacy-download',{id:'request'}));
  await waitFor(()=>expect(saved).toHaveBeenCalled());
  expect(action).toHaveBeenCalledWith('privacy-confirm',{id:'request',previewId:'three',confirmed:true,fields:['contracts']});
});
