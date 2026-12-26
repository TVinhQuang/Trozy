// Independent checks, including a conflict after a lost response with an attachment.
import {start,engine,button,dialog,goto,verdict} from './runtime.mjs';
import ExcelJS from 'exceljs';
const app=await start();
const {login,store,errors}=app;
async function download(page,label){
  const [file]=await Promise.all([page.waitForEvent('download'),button(page,label).click()]);
  const stream=await file.createReadStream(),chunks=[];
  for await(const chunk of stream)chunks.push(chunk);
  await file.delete();
  return Buffer.concat(chunks);
}
try{
  console.log(engine,app.version);
  const owner=await login('chu',1280,800),tenant=await login('thue');
  await goto(owner,'reports','Báo cáo tổng hợp');
  await owner.getByLabel('Từ ngày').fill('2026-10-01');
  await owner.getByLabel('Đến ngày').fill('2026-10-31');
  const csv=(await download(owner,'CSV')).toString('utf8');
  const excel=new ExcelJS.Workbook();
  await excel.xlsx.load(await download(owner,'Xuất Excel'));
  const row=excel.worksheets[0].getRow(2).values.slice(1);
  const contents=csv.trim().split(/\r?\n/).at(-1).split(',').map(s=>s.replaceAll('"',''));
  verdict('matching-report',row.map(String),contents);
  verdict('nonempty-financial-data',row[3]>0&&row[4]>0,true);
  await owner.evaluate(()=>{window.print=()=>window.printRequests=(window.printRequests||0)+1;});
  await button(owner,'In / lưu PDF').click();
  await owner.getByLabel('Đến ngày').fill('2026-09-30');
  await owner.getByText('Ngày bắt đầu không được sau ngày kết thúc.').waitFor();
  await button(owner,'In / lưu PDF').evaluate(b=>b.click());
  verdict('print-valid-only',await owner.evaluate(()=>window.printRequests),1);
  verdict('no-invalid-data',await owner.locator('main .stats-grid, main table').count(),0);

  await goto(owner,'transactions','Sổ thu chi');
  const expense='Bảo trì đường ống';
  await button(owner,'Thêm giao dịch').click();
  const form=dialog(owner);
  await form.getByLabel('Danh mục').fill('Sửa chữa');
  await form.getByLabel('Số tiền').fill('83000');
  await form.getByLabel('Nội dung giao dịch').fill(expense);
  await form.getByLabel('Chứng từ').setInputFiles({name:'test.png',mimeType:'image/png',buffer:await form.screenshot()});
  let files=0;
  owner.on('request',r=>{if(r.url().endsWith('/api/files')&&r.method()==='POST')files++;});
  const path='**/api/transactions';
  await owner.route(path,async r=>{const response=await r.fetch();verdict('saved-before-loss',response.status(),201);await r.abort();},{times:1});
  const save=button(owner,'Lưu giao dịch');
  await save.click();
  await owner.getByText(/Không kết nối được máy chủ Trozy/).first().waitFor();
  await form.getByLabel('Số tiền').fill('84000');
  const [conflict]=await Promise.all([owner.waitForResponse(r=>r.url().endsWith('/api/transactions')),save.click()]);
  verdict('changed-amount',conflict.status(),409);
  await form.getByLabel('Số tiền').fill('83000');
  await save.click();
  await form.waitFor({state:'hidden'});
  const saved=store.list('transactions').filter(t=>t.description===expense);
  verdict('single-attachment',[files,saved.length,saved[0]?.amount,Boolean(saved[0]?.fileId)],[1,1,83000,true]);

  await goto(tenant,'invoices','Hóa đơn của tôi');
  const open=button(tenant,'Chi tiết');
  await open.focus();await tenant.keyboard.press('Enter');
  const review=button(tenant,'Yêu cầu rà soát');
  await review.focus();await tenant.keyboard.press('Enter');
  await dialog(tenant).locator('[name=description]').focus();
  await tenant.keyboard.press('Escape');
  await tenant.locator('[name=description]').waitFor({state:'hidden'});
  verdict('restore-inner-focus',await review.evaluate(el=>document.activeElement===el),true);
  await tenant.keyboard.press('Escape');
  await tenant.locator('[role=dialog]').first().waitFor({state:'detached'});
  verdict('restore-outer-focus',await open.evaluate(el=>document.activeElement===el),true);
  verdict('page-errors',errors,[]);
}finally{await app.close();}
