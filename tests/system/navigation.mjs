import {scenario as test,run} from './harness.mjs';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {O,T,roomId,propertyId,invoiceId,id,btn,dlg,field,click,fill,save,check,snap,configure,png,send,transfer,act} from './browser-helpers.mjs';

test(6,'Mở tài khoản từ menu khi đang dùng bàn phím',async({page})=>{
  const p=await page(O,'dashboard',1440);
  const menu=p.getByRole('button',{name:/Menu tài khoản của/});
  await menu.press('Enter');await p.keyboard.press('Tab');
  await click(p,'Tài khoản của tôi');
  await p.getByRole('heading',{name:'Tài khoản của tôi'}).first().waitFor();
});
test(10,'Bấm mục khác sau khi mở menu nhanh bằng bàn phím',async({page})=>{
  const p=await page(O,'dashboard',390);
  await p.getByRole('button',{name:/Thêm chức năng/}).press('Enter');
  const choice=p.getByRole('menuitem').last();
  const destination=await choice.getAttribute('data-nav-page');
  assert.ok(destination);await choice.click();
  await p.waitForURL('**/#'+destination);
});
test(62,'Xuất báo cáo Excel và đọc lại chữ ký tệp tải về',async({page})=>{
  const p=await page(O,'reports');
  await p.getByLabel('Từ ngày').first().fill('2026-10-01');
  await p.getByLabel('Đến ngày').first().fill('2026-10-31');
  const [d]=await Promise.all([p.waitForEvent('download',{timeout:9000}),click(p,'Xuất Excel')]);
  assert.equal(readFileSync(await d.path()).subarray(0,2).toString(),'PK');
});
test(34,'PDF máy chủ và bản dự phòng khi máy chủ không thể kết xuất',async({page})=>{
  const p=await page(T,'invoices',390),requests=[];
  await p.route('**/api/bootstrap*',async r=>{
    const response=await r.fetch(),json=await response.json();
    json.capabilities={...json.capabilities,browserPdf:true};
    await r.fulfill({response,json});
  });
  await p.reload();
  await p.getByRole('textbox',{name:'Tìm hóa đơn'}).fill(invoiceId);
  await click(p,'Chi tiết');
  const link=dlg(p).getByRole('link',{name:'Tải hóa đơn PDF'});
  p.on('request',r=>requests.push(r.url()));
  async function download(){
    const [file]=await Promise.all([p.waitForEvent('download',{timeout:14000}),link.click()]);
    const bytes=readFileSync(await file.path());
    assert.equal(bytes.subarray(0,5).toString(),'%PDF-');
    assert.ok(bytes.length>2000);
  }
  await download();
  assert.ok(!requests.some(url=>/pdfmake|document-fonts|definition=/.test(url)));
  await p.route('**/api/invoices/*/pdf*',r=>new URL(r.request().url()).searchParams.has('definition')
    ?r.fulfill({json:{filename:'test.pdf',definition:{content:['Nhà trọ An Nhiên',{text:'Hóa đơn tháng 10',bold:true}]}}})
    :r.fulfill({status:503}));
  await download();
  assert.ok(requests.some(url=>url.includes('definition=1')));
  assert.ok(requests.some(url=>url.includes('pdfmake')));
});
test(67,'Mẫu nhập phòng tải nhẹ và đọc lại trong trình duyệt',async({page})=>{
  const p=await page(O,'settings'),requests=[];
  p.on('request',r=>requests.push(r.url()));
  await click(p,'Dữ liệu');
  const [file]=await Promise.all([p.waitForEvent('download'),click(p,'Tải tệp mẫu')]);
  assert.ok(!requests.some(url=>url.includes('exceljs')));
  await p.locator('input[type=file][accept*=xlsx]').setInputFiles({name:file.suggestedFilename(),mimeType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',buffer:readFileSync(await file.path())});
  await btn(p,'Xác nhận nhập dữ liệu').waitFor({timeout:10000});
  assert.ok(requests.some(url=>url.includes('exceljs')));
  assert.equal(await p.getByText('A201',{exact:true}).count(),1);
});
await run('navigation');
