// @vitest-environment jsdom
import {it,expect,vi,afterEach} from 'vitest';
import {cleanup,render,screen,fireEvent,waitFor,renderHook,act} from '@testing-library/react';
import {createElement as h} from 'react';
import {AppContext} from '../../src/frontend/context.tsx';
import {BusinessPdfLink,documentBlob} from '../../src/frontend/business-pdf-link.tsx';
import {pollWhileVisible,useTenantUpdates} from '../../src/frontend/tenant-updates.ts';

const url = new URL('https://trozy.example/api/invoices/bill/pdf?version=2');
const source = '/api/invoices/bill/pdf?version=2';
const renderer = vi.hoisted(()=>vi.fn());
vi.mock('pdfmake/build/pdfmake.min.js',()=>({default:{createPdf:renderer}}));
vi.mock('pdfmake/build/vfs_fonts.js',()=>({default:{}}));
afterEach(()=>{cleanup();vi.useRealTimers();vi.restoreAllMocks();renderer.mockReset();});

it.each([401,403,404,410,200])('PDF · không chuyển sang trình dựng khi không có quyền hoặc sai định dạng (%d)',async status=>{
  const send=vi.fn(async()=>new Response('not a pdf',{status}));
  vi.stubGlobal('fetch',send);
  await expect(documentBlob(url)).rejects.toThrow(/quyền truy cập/);
  expect(send).toHaveBeenCalledOnce();
  expect(renderer).not.toHaveBeenCalled();
});
it('PDF · lấy đúng bản định nghĩa được phép sau lỗi dựng trên máy chủ',async()=>{
  const definition={content:['Giấy xác nhận']};
  const send=vi.fn().mockResolvedValueOnce(new Response(null,{status:503}))
    .mockResolvedValueOnce(Response.json({definition,filename:'v2.pdf'}));
  vi.stubGlobal('fetch',send);
  const blob=new Blob(['%PDF-test']);
  renderer.mockReturnValue({getBlob:done=>done(blob)});
  expect(await documentBlob(url)).toEqual({blob,filename:'v2.pdf'});
  expect(send.mock.calls.map(x=>x[0])).toEqual([source,source+'&definition=1']);
  expect(renderer.mock.calls[0][0]).toEqual(definition);
});
it('PDF · từ chối bản định nghĩa thì không dựng hay tải bản sao',async()=>{
  vi.stubGlobal('fetch',vi.fn().mockResolvedValueOnce(new Response(null,{status:500}))
    .mockResolvedValueOnce(Response.json({error:'Không có quyền'},{status:403})));
  await expect(documentBlob(url)).rejects.toThrow('Không có quyền');
  expect(renderer).not.toHaveBeenCalled();
});
const openLink=(target)=>{
  const notify=vi.fn();
  render(h(AppContext.Provider,{value:{notify,bootstrap:{capabilities:{browserPdf:true}}}},
    h(BusinessPdfLink,{href:source,target},'Tải PDF')));
  fireEvent.click(screen.getByRole('link'));
  return notify;
};
it('PDF · lỗi tải đóng cửa sổ trống và cho thử lại',async()=>{
  const preview={opener:window,close:vi.fn()};
  vi.spyOn(window,'open').mockReturnValue(preview);
  vi.stubGlobal('fetch',vi.fn().mockRejectedValue(Error('Ngoại tuyến')));
  const notify=openLink('_blank');
  await waitFor(()=>expect(notify).toHaveBeenCalledWith('Ngoại tuyến','error'));
  expect(preview.opener).toBeNull();
  expect(preview.close).toHaveBeenCalledOnce();
  expect(screen.getByRole('link').getAttribute('aria-busy')).toBe('false');
});
it.each([true,false])('PDF · mở đúng nơi và thu hồi URL cục bộ, xem trước %s',async preview=>{
  const replace=vi.fn();
  vi.spyOn(window,'open').mockReturnValue({location:{replace},closed:false});
  vi.stubGlobal('fetch',vi.fn(async()=>new Response('%PDF-fixture',{headers:{
    'Content-Type':'application/pdf',...(preview?{}:{'Content-Disposition':'attachment; filename="receipt.pdf"'})}})));
  const revoke=vi.fn();
  vi.stubGlobal('URL',class extends URL {
    static createObjectURL(){return 'blob:local';}
    static revokeObjectURL=revoke;
  });
  const downloads=[];
  vi.spyOn(HTMLAnchorElement.prototype,'click').mockImplementation(function(){downloads.push(this.download);});
  const timers=vi.spyOn(window,'setTimeout');
  openLink(preview?'_blank':undefined);
  await waitFor(()=>expect(screen.getByRole('link').getAttribute('aria-busy')).toBe('false'));
  if(preview) expect(replace).toHaveBeenCalledWith('blob:local');
  else expect(downloads).toEqual(['receipt.pdf']);
  const release=timers.mock.calls.find(x=>x[1]===60000)[0];
  release();
  expect(revoke).toHaveBeenCalledWith('blob:local');
});
it('Mất kết nối khi đồng bộ, lấy lại bản cập nhật cũ sau phục hồi, phiên hết hạn yêu cầu kiểm tra lại',async()=>{
  vi.useFakeTimers();
  const offline=vi.fn(),refresh=vi.fn(async()=>{});
  const send=vi.fn().mockRejectedValueOnce(Error('offline'))
    .mockResolvedValueOnce(Response.json({revision:'v1'}))
    .mockResolvedValueOnce(Response.json({revision:'v1'}))
    .mockResolvedValueOnce(Response.json({error:'Hết phiên'},{status:401}));
  vi.stubGlobal('fetch',send);
  const {unmount}=renderHook(()=>useTenantUpdates('user','tenant',refresh,'v1',offline));
  await act(async()=>{await vi.advanceTimersByTimeAsync(0);});
  expect(offline).toHaveBeenCalledOnce();
  await act(async()=>{await vi.advanceTimersByTimeAsync(10000);});
  expect(refresh).toHaveBeenCalledOnce();
  await act(async()=>{await vi.advanceTimersByTimeAsync(5000);});
  expect(refresh).toHaveBeenCalledTimes(2);
  expect(offline).toHaveBeenCalledTimes(2);
  unmount();
  window.dispatchEvent(new Event('online'));
  await vi.advanceTimersByTimeAsync(5000);
  expect(send).toHaveBeenCalledTimes(4);
});
it('Ẩn trang hủy yêu cầu, trở lại chỉ chạy một lần, hết thời gian vẫn thử lại',async()=>{
  vi.useFakeTimers();
  let hidden=true;
  vi.spyOn(document,'visibilityState','get').mockImplementation(()=>hidden?'hidden':'visible');
  const check=vi.fn(signal=>new Promise((_,reject)=>signal.addEventListener('abort',()=>reject(Error('stop')))));
  const stop=pollWhileVisible(check,1000,200);
  expect(check).not.toHaveBeenCalled();
  hidden=false; document.dispatchEvent(new Event('visibilitychange'));
  window.dispatchEvent(new Event('focus'));
  expect(check).toHaveBeenCalledOnce();
  hidden=true; document.dispatchEvent(new Event('visibilitychange'));
  expect(check.mock.calls[0][0].aborted).toBe(true);
  await vi.advanceTimersByTimeAsync(3000);
  expect(check).toHaveBeenCalledOnce();
  hidden=false;window.dispatchEvent(new Event('online'));
  await vi.advanceTimersByTimeAsync(1200);
  expect(check.mock.calls[1][0].aborted).toBe(true);
  expect(check).toHaveBeenCalledTimes(3);
  stop();
  expect(check.mock.calls[2][0].aborted).toBe(true);
});
