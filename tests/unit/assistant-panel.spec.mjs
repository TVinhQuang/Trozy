import './role-document.mjs';
import {afterEach,it,expect,vi} from 'vitest';
import {createElement as h} from 'react';
import {render,cleanup,screen,within,fireEvent,waitFor} from '@testing-library/react';
import {AssistantPage} from '../../src/frontend/pages/Assistant.tsx';
import {AppContext} from '../../src/frontend/context.tsx';

afterEach(()=>{cleanup();vi.restoreAllMocks();});
const question='Công nợ phòng 101';
const entry={id:'q1',createdAt:'2026-12-26',input:{question,propertyId:'p'},result:{
  answer:'Kiểm tra biên nhận',engine:'rules',warnings:['Hãy kiểm tra số dư'],
  suggestions:['Xem chi tiết'],sources:[
    {collection:'rooms',id:'r',page:'rooms',label:'Phòng hiện tại'},
    {collection:'rooms',id:'other',page:'rooms',label:'Phòng đã chuyển'},
    {collection:'payments',id:'receipt',page:'payments',label:'Biên nhận'},
    {collection:'payments',id:'missing',page:'payments',label:'Đã xóa'},
    {collection:'invalid',id:'missing',page:'unknown',label:'Nguồn lạ'}],
  draft:{kind:'general',title:'Thư nhắc',body:'Kiểm tra số dư trước khi thanh toán.'},
}};
const click=name=>fireEvent.click(screen.getByRole('button',{name}));
async function mount({entries=[entry],role='landlord',propertyId='p',returnQuestion}={}){
  HTMLElement.prototype.scrollIntoView=vi.fn();
  const jobs=[], ctx={user:{name:'QA',id:'owner',role},propertyId,navigate:vi.fn(),notify:vi.fn(),action:vi.fn(),
    data:{properties:[{id:'p',name:'Nhà A'},{id:'other',name:'Nhà B'}],
      rooms:[{propertyId:'p',id:'r',code:'101'},{propertyId:'other',id:'other',code:'102'}],
      payments:[{id:'receipt',propertyId:'p',date:'2026-12-01',period:'2026-12',amount:25000,roomId:'r',balance:0,body:'Tiền mặt'}]}};
  const respond=vi.fn();
  vi.stubGlobal('fetch',async(path,options)=>{
    if(path==='/api/ai/status')return Response.json({available:false,message:'Ngoại tuyến'});
    if(path==='/api/ai/history?feature=B01')return Response.json({entries});
    jobs.push([path,JSON.parse(options.body)]);
    return respond(path);
  });
  render(h(AppContext.Provider,{value:ctx},h(AssistantPage,{returnQuestion})));
  await screen.findByText(entries.length?question:'Hôm nay bạn muốn biết điều gì?');
  return {...ctx,jobs,respond};
}
it('Chỉ mở bản ghi còn trong cơ sở, xem bằng chứng và quay về câu hỏi',async()=>{
  const {navigate,notify}=await mount({returnQuestion:question});
  click('Phòng hiện tại');
  expect(navigate).toHaveBeenCalledWith('rooms','r',question);
  click('Phòng đã chuyển');
  expect(navigate).toHaveBeenCalledOnce();
  expect(notify).toHaveBeenCalledWith(expect.stringMatching(/không còn/),'error');
  expect(screen.getByRole('button',{name:'Nguồn lạ'}).disabled).toBe(true);
  click('Biên nhận');
  expect(within(screen.getByRole('dialog')).getByText('Tiền mặt')).toBeTruthy();
  click('Quay lại câu hỏi');
  click('Đã xóa');
  expect(screen.getByText(/Hồ sơ không còn/)).toBeTruthy();
});
it('Lỗi hỏi đáp giữ câu hỏi, chỉ truyền ngữ cảnh cùng cơ sở khi thử lại',async()=>{
  const {jobs,respond}=await mount({entries:[{...entry,id:'foreign',input:{question:'Riêng tư',propertyId:'other'}},entry]});
  respond.mockRejectedValueOnce(Error('offline')).mockResolvedValueOnce(Response.json({result:{answer:'Trả lời mới',engine:'rules'}}));
  click('Xem chi tiết');
  await screen.findByRole('alert');
  const field=screen.getByRole('textbox');
  expect(field.value).toBe('Xem chi tiết');
  fireEvent.change(field,{target:{value:'Kiểm tra lại'}});
  fireEvent.keyDown(field,{key:'Enter',ctrlKey:true});
  await screen.findByText('Trả lời mới');
  expect(jobs[1][0]).toBe('/api/extensions/B01');
  expect(jobs[1][1].question).toBe('Kiểm tra lại');
  expect(JSON.stringify(jobs[1][1].history)).not.toContain('Riêng tư');
  expect(JSON.stringify(jobs[1][1].history)).toContain(question);
});
it('Chủ trọ xem, sửa và xác nhận người nhận trước khi gửi lại sau lỗi',async()=>{
  const {action,notify}=await mount();
  action.mockRejectedValueOnce(Error('Tạm dừng')).mockResolvedValueOnce({emailQueued:1});
  click('Xem trước thông báo');
  const dialog=within(screen.getByRole('dialog'));
  fireEvent.change(dialog.getByLabelText(/Tiêu đề/),{target:{value:'Tiêu đề mới'}});
  fireEvent.change(dialog.getByLabelText(/Nội dung thông báo/),{target:{value:'Nội dung mới'}});
  const room=dialog.getByRole('checkbox');
  fireEvent.click(room);fireEvent.click(room);fireEvent.click(room);
  expect(action).not.toHaveBeenCalled();
  click('Xác nhận gửi thông báo');
  await waitFor(()=>expect(notify).toHaveBeenCalledWith('Tạm dừng','error'));
  click('Xác nhận gửi thông báo');
  await waitFor(()=>expect(screen.queryByRole('dialog')).toBeNull());
  expect(action).toHaveBeenLastCalledWith('notification-send',expect.objectContaining({
    roomIds:['r'],propertyId:'p',title:'Tiêu đề mới',body:'Nội dung mới',scope:'rooms'}));
});
it.each([['other',true],['r',false]])('Phiếu nhắc nợ sai phòng hoặc thiếu khoản nợ bị chặn %s',async(id,hasDebt)=>{
  const draft={...entry.result.draft,kind:'invoice',roomIds:[id],debtItems:hasDebt?[{roomId:id}]:[]};
  const {action,notify}=await mount({entries:[{...entry,result:{...entry.result,draft}}]});
  click('Xem trước thông báo');
  expect(notify).toHaveBeenCalledWith(expect.stringMatching(/không còn khớp/),'error');
  expect(action).not.toHaveBeenCalled();
});
it('Người thuê có thể xóa lịch sử nhưng không gửi bản nháp, lỗi xóa không làm mất nội dung',async()=>{
  const {respond,jobs,notify}=await mount({role:'tenant'});
  expect(screen.queryByText('Xem trước thông báo')).toBeNull();
  respond.mockRejectedValueOnce(Error('offline')).mockResolvedValueOnce(Response.json({ok:true}));
  click('Xóa lịch sử của tôi');click('Giữ lại');
  expect(jobs).toHaveLength(0);
  click('Xóa lịch sử của tôi');click('Xóa lịch sử');
  await waitFor(()=>expect(notify).toHaveBeenCalled());
  expect(screen.getByText(question)).toBeTruthy();
  click('Xóa lịch sử');
  await screen.findByText('Hôm nay bạn muốn biết điều gì?');
  expect(jobs[1]).toEqual(['/api/ai/history/clear',{}]);
});
