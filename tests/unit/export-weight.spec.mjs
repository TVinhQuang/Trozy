import { it, expect, vi } from 'vitest';
import ExcelJS from 'exceljs';
import { reportBytes } from '../../src/frontend/simple-xlsx.ts';
import JSZip from 'jszip';

it('UC43/62/66 · khai báo đúng kiểu Open XML của định dạng và từng trang bảng tính',async()=>{
  const bytes=await reportBytes(['Phòng','Thu chi'].map(name=>({name,rows:[['Tên'],['An Nhiên']]})));
  const zip=await JSZip.loadAsync(bytes);
  const types=await zip.file('[Content_Types].xml').async('string');
  const prefix='application/vnd.openxmlformats-officedocument.spreadsheetml.';
  expect(types).toContain('PartName="/xl/styles.xml" ContentType="'+prefix+'styles+xml"');
  for(const n of [1,2])expect(types).toContain('PartName="/xl/worksheets/sheet'+n+'.xml" ContentType="'+prefix+'worksheet+xml"');
});
import { documentBlob } from '../../src/frontend/business-pdf-link.tsx';

it('Mở lại tệp mẫu và báo cáo bằng ExcelJS, giữ số 0, dấu tiếng Việt, số âm và nội dung văn bản',async()=>{
  const bytes=await reportBytes([
    {name:'Giao dịch',rows:[['Số','Ngày','Lý do','Tiền'],['001','2026-01-03','<phòng> & "cọc"',-25000],['=A1+1',null,'Tiếng Việt\u0001',0]]},
    {name:'Tổng hợp',rows:[['A','B'],['Tầng 2',106000]],widths:[12,32]}
  ]);
  const xlsx=new ExcelJS.Workbook();
  await xlsx.xlsx.load(bytes);
  expect(xlsx.worksheets).toHaveLength(2);
  const first=xlsx.getWorksheet('Giao dịch');
  expect(first.getCell('A1').font.bold).toBe(true);
  expect(first.getCell('A2').value).toBe('001');
  expect(first.getCell('C2').value).toBe('<phòng> & "cọc"');
  expect(first.getCell('D2').value).toBe(-25000);
  expect(first.getCell('A3').value).toBe('=A1+1');
  expect(first.getCell('A3').formula).toBeUndefined();
  expect(first.getCell('C3').value).toBe('Tiếng Việt');
  expect(first.getCell('D3').value).toBe(0);
  expect(xlsx.worksheets[1].getColumn(2).width).toBe(32);
});
it('PDF có sẵn chỉ tải đúng một tài liệu từ máy chủ, giữ phiên bản đã chọn',async()=>{
  const fetch=vi.fn(async()=>new Response('%PDF-1.7',{headers:{'Content-Type':'application/pdf','Content-Disposition':'attachment; filename="invoice-v3.pdf"'}}));
  vi.stubGlobal('fetch',fetch);
  const result=await documentBlob(new URL('http://localhost/api/invoices/hd/pdf?version=3'));
  expect(await result.blob.text()).toBe('%PDF-1.7');
  expect(result.filename).toBe('invoice-v3.pdf');
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(String(fetch.mock.calls[0][0])).toContain('/api/invoices/hd/pdf?version=3');
});
it.each([401,403,404])('Máy chủ trả %s không tải định nghĩa hay thư viện dự phòng',async status=>{
  const fetch=vi.fn(async()=>new Response(null,{status}));vi.stubGlobal('fetch',fetch);
  await expect(documentBlob(new URL('http://localhost/api/contracts/x/pdf'))).rejects.toThrow(/tài liệu/);
  expect(fetch).toHaveBeenCalledTimes(1);
});
