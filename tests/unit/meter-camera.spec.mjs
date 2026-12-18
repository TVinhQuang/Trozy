import { expect, it, vi } from 'vitest';
import { cameraCounterRectangle, cameraReadiness, inspectMeterCapture } from '../../src/frontend/meter-capture-quality.ts';
import { hasCounterRow, readCounterRow } from '../../src/frontend/meter-photo-review.ts';

const ocr = vi.hoisted(() => ({ createWorker: vi.fn() }));
vi.mock('tesseract.js', () => ({ ...ocr, OEM: { LSTM_ONLY: 1 }, PSM: { SINGLE_LINE: '7', SPARSE_TEXT: '11' } }));

function blocks(text, left = 60, height = 42) {
  const symbols = [...text].map((value, i) => ({
    text: value, confidence: 92, bbox: { x0: left + i*23, x1: left + i*23 + 19, y0: 20, y1: 20+height },
  }));
  return [{paragraphs:[{lines:[{words:[{symbols}]}]}]}];
}
it('Bật chụp ở khung đạt đầu tiên và khóa ngay khi ảnh mờ', () => {
  expect(cameraReadiness({ status:'pass',scope:'counter',canSubmit:true })).toBe(true);
  expect(cameraReadiness({ status:'retake',scope:'counter',canSubmit:false })).toBe(false);
  expect(cameraReadiness({ status:'pass',scope:'frame',canSubmit:false })).toBe(false);
  expect(cameraCounterRectangle(1080,1920,.5,.8)).toEqual({left:108,top:825,width:864,height:270});
});
it.each(['00012.3','000,12','1 2 3','000012kWh','12345m³','90126 m','90126 m°'])('Dãy %s đủ rõ kể cả số 0 đầu, phần lẻ hay đơn vị', text => {
  expect(hasCounterRow(blocks(text),320,100)).toBe(true);
});
it('Chặn chữ, hàng quá ngắn, quá nhỏ, cắt mất mép số và nhiều dãy rời', () => {
  for(const sample of [null,blocks('METER'),blocks('12'),blocks('1234',0),blocks('1234',235),
    blocks('1234',60,7),blocks('1234',60,80),blocks('SN12345'),blocks('1234A56'),blocks('1234567890123',10)]){
    expect(hasCounterRow(sample,320,100)).toBe(false);
  }
});
it('Không gộp chữ số từ hai dòng làm một chỉ số',()=>{
  expect(hasCounterRow([...blocks('12'),...blocks('34')],320,100)).toBe(false);
});
it('Không nhận một khoảng trống lớn ở giữa dãy số',()=>{
  const sample=blocks('01234');
  for(const {bbox} of sample[0].paragraphs[0].lines[0].words[0].symbols.slice(2)){
    bbox.x0+=110;bbox.x1+=110;
  }
  expect(hasCounterRow(sample,320,100)).toBe(false);
});
it('Đọc lại JPEG sau mã hóa, đóng bitmap và chặn ảnh bị tối trước khi chạy OCR',async()=>{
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
  expect(ocr.createWorker).not.toHaveBeenCalled();
});
function installReader(sample) {
  const reader={setParameters:vi.fn(),recognize:vi.fn(async()=>({data:{blocks:sample}})),terminate:vi.fn()};
  ocr.createWorker.mockResolvedValue(reader);
  return reader;
}
const canvas={width:320,height:100};
it('Trả về trạng thái đạt, không làm lộ nội dung đọc và giải phóng bộ đọc',async()=>{
  const reader=installReader(blocks('000023'));
  await expect(readCounterRow(canvas,new AbortController().signal)).resolves.toBe(true);
  expect(reader.terminate).toHaveBeenCalledOnce();
});
it('Thử lại bố cục của ảnh thiếu số rồi yêu cầu chụp lại',async()=>{
  const reader=installReader(blocks('WATER'));
  await expect(readCounterRow(canvas,new AbortController().signal)).resolves.toBe(false);
  expect(reader.recognize).toHaveBeenCalledTimes(2);
  expect(reader.terminate).toHaveBeenCalledOnce();
});
it('Tắt camera khi đang đọc phải hủy và dừng bộ đọc',async()=>{
  const reader=installReader(null),controller=new AbortController();
  reader.recognize.mockImplementationOnce(()=>new Promise(()=>controller.abort()));
  await expect(readCounterRow(canvas,controller.signal)).rejects.toThrow();
  expect(reader.terminate).toHaveBeenCalledOnce();
});
