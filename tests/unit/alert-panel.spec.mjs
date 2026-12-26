import './role-document.mjs';
import {afterEach, expect, it, vi} from 'vitest';
import {createElement as h} from 'react';
import {render,screen,fireEvent,cleanup,waitFor,within,act} from '@testing-library/react';
import {UtilityAlertsPanel} from '../../src/frontend/ai-ui.tsx';
import {AppContext} from '../../src/frontend/context.tsx';

afterEach(cleanup);
const alert={id:'spike/101',roomId:'room',period:'2026-09',utility:'electric',severity:'critical',
  currentUsage:120,baseline:60,changePercent:100,explanation:'Tăng gấp đôi',recommendation:'Kiểm tra công tơ',
  history:[{period:'2026-08',usage:62}]};
const reviewed={...alert,id:'water',roomCode:'101',utility:'water',reviewed:true,reviewNote:'Đã xem',changePercent:null};
const response=(alerts=[alert,reviewed],insufficientHistory=0)=>Response.json({result:{alerts,
  summary:{alertCount:alerts.length,roomsAnalyzed:1,readingsAnalyzed:4,insufficientHistory}}});
const click=name=>fireEvent.click(screen.getByRole('button',{name}));
function mount(role,send,scoped=true){
  const context={user:{role},data:{rooms:[{id:'room',code:'101'}],readings:[]},propertyId:scoped?'p':'',
    notify:vi.fn(),refresh:vi.fn(async()=>{})};
  vi.stubGlobal('fetch',send);
  render(h(AppContext.Provider,{value:context},h(UtilityAlertsPanel,{roomId:scoped?'room':''})));
  return context;
}
it('UC70 · lọc cảnh báo, lưu nhầm lẫn sau khi kiểm tra, không sửa chỉ số hay hóa đơn',async()=>{
  const send=vi.fn().mockResolvedValueOnce(response()).mockResolvedValueOnce(Response.json({error:'Lỗi lưu'},{status:409}))
    .mockResolvedValueOnce(Response.json({ok:true})).mockResolvedValueOnce(response([{...alert,reviewed:true,dismissed:true}]));
  const {refresh,notify}=mount('landlord',send);
  await screen.findByText('+100%');
  expect(screen.getByText('120 kWh')).toBeTruthy();
  expect(screen.getByText('60 kWh')).toBeTruthy();
  expect(screen.queryByText('Không tính %')).toBeNull();
  click('Tất cả');
  expect(screen.getByText('Không tính %')).toBeTruthy();
  expect(screen.getByText(/Ghi chú kiểm tra/)).toBeTruthy();
  click('Chưa kiểm tra');
  click('Đánh dấu đã kiểm tra');
  const dialog=within(screen.getByRole('dialog'));
  fireEvent.change(dialog.getByRole('combobox'),{target:{value:'dismissed'}});
  fireEvent.change(dialog.getByRole('textbox'),{target:{value:'Đã kiểm tra tại phòng'}});
  click('Lưu kiểm tra');
  await waitFor(()=>expect(notify).toHaveBeenCalledWith('Lỗi lưu','error'));
  expect(refresh).not.toHaveBeenCalled();
  click('Lưu kiểm tra');
  await screen.findByText('Các cảnh báo đã được kiểm tra');
  expect(send.mock.calls.map(x=>x[0])).toEqual(['/api/extensions/B02','/api/ai/alerts/spike%2F101/review',
    '/api/ai/alerts/spike%2F101/review','/api/extensions/B02']);
  expect(JSON.parse(send.mock.calls[2][1].body)).toEqual({note:'Đã kiểm tra tại phòng',status:'dismissed',roomId:'room',period:'2026-09'});
  expect(refresh).toHaveBeenCalledOnce();
  click('Tất cả');
  expect(screen.getByText('Đã bác bỏ')).toBeTruthy();
});
it('Người thuê không có quyền bác bỏ cảnh báo',async()=>{
  const send=vi.fn(async()=>response([reviewed],2));
  mount('tenant',send);
  await screen.findByText(/chưa đủ lịch sử/);
  click('Tất cả');click('Cập nhật kiểm tra');
  const select=within(screen.getByRole('dialog')).getByRole('combobox');
  expect(Array.from(select.options,o=>o.value)).toEqual(['reviewed','open']);
  click('Hủy');
  expect(send).toHaveBeenCalledOnce();
});
it('Phân tích lại sau lỗi, phản hồi của kỳ trước về muộn không ghi đè kỳ đang xem',async()=>{
  let release;
  const send=vi.fn().mockRejectedValueOnce(Error('offline'))
    .mockImplementationOnce(()=>new Promise(resolve=>{release=resolve;}))
    .mockResolvedValueOnce(response([{...alert,severity:'warning',changePercent:-20}]));
  mount('landlord',send,false);
  await screen.findByText(/Không kết nối/);
  click('Phân tích lại');
  fireEvent.change(screen.getByLabelText(/Kỳ cần kiểm tra/),{target:{value:'2026-09'}});
  await screen.findByText('-20%');
  expect(JSON.parse(send.mock.calls[2][1].body)).toEqual({period:'2026-09'});
  await act(async()=>release(response([])));
  expect(screen.getByText('-20%')).toBeTruthy();
});
