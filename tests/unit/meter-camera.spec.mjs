import { expect, it, vi } from 'vitest';
import { cameraCounterRectangle, cameraReadiness, inspectMeterCapture } from '../../src/frontend/meter-capture-quality.ts';
it('Bật chụp ở khung đạt đầu tiên và khóa ngay khi ảnh mờ', () => {
  expect(cameraReadiness({ status:'pass',scope:'counter',canSubmit:true })).toBe(true);
  expect(cameraReadiness({ status:'retake',scope:'counter',canSubmit:false })).toBe(false);
  expect(cameraReadiness({ status:'pass',scope:'frame',canSubmit:false })).toBe(false);
  expect(cameraCounterRectangle(1080,1920,.5,.8)).toEqual({left:108,top:825,width:864,height:270});
});
it('Đọc lại JPEG sau mã hóa, đóng bitmap và chặn ảnh bị tối trước khi gửi',async()=>{
  const close=vi.fn(), jpeg=new Blob(['jpeg']);
  const pixels=new Uint8ClampedArray(320*100*4);
  const drawImage=vi.fn();
  const bitmap={width:640,height:480,close};
  const create=vi.fn(async()=>bitmap);
  vi.stubGlobal('createImageBitmap',create);
  vi.stubGlobal('document',{createElement:()=>({getContext:()=>({getImageData:()=>({data:pixels}),drawImage})})});
  await expect(inspectMeterCapture(jpeg,{left:50,top:140,width:320,height:100},new AbortController().signal)).rejects.toThrow(/tối/);
  expect(create).toHaveBeenCalledWith(jpeg);
  expect(drawImage).toHaveBeenCalledWith(bitmap,50,140,320,100,0,0,320,100);
  expect(close).toHaveBeenCalledOnce();
});
