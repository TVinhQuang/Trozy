// Supplementary PA5 regression checks. Run with the same loopback fixtures as the other system suites.
import assert from 'node:assert/strict';
import ExcelJS from 'exceljs';
import {scenario,run,photo} from './harness.mjs';
import {click,save} from './browser-helpers.mjs';

scenario(8,'GAP-01 Remember property per account after sign-out',async({page})=>{
  const p=await page('chu','dashboard',1440);
  const selector=p.getByRole('combobox',{name:'Chọn cơ sở nhà trọ'});
  await selector.click();
  await p.getByRole('option',{name:/Bình Minh/}).first().click();
  async function switchAccount(user){
    await p.setViewportSize({width:390,height:844});
    await click(p,'Mở menu');
    await click(p.getByRole('dialog'),'Đăng xuất');
    await save(p,()=>click(p.getByRole('dialog'),'Đăng xuất'),'auth/logout');
    await p.setViewportSize({width:1440,height:900});
    await p.locator('[autocomplete=username]').fill(user+'@trozy.vn');
    await p.locator('[autocomplete=current-password]').fill('Trozy@2026');
    await save(p,()=>click(p,'Đăng nhập'),'auth/login');
    await p.locator('#main-content h1').first().waitFor();
  }
  await switchAccount('chu');
  const text=()=>selector.evaluate(el=>[el.textContent,el.value,el.getAttribute('aria-valuetext')].join(' '));
  assert.match(await text(),/Bình Minh/);
  await switchAccount('khac');
  assert.doesNotMatch(await p.locator('body').innerText(),/Nhà trọ Bình Minh/);
  assert.match(await p.locator('body').innerText(),/Cơ sở riêng tư/);
});

scenario(12,'GAP-02 Verify the filtered Excel rows and property boundary',async({page,store})=>{
  const p=await page('chu','rooms',1440);
  const select=p.getByRole('combobox',{name:'Chọn cơ sở nhà trọ'});
  await select.click();
  await p.getByRole('option',{name:/An Nhiên/}).first().click();
  await p.getByLabel('Giá thuê từ (₫)').fill('3500000');
  await p.getByLabel('Giá thuê đến (₫)').fill('3500000');
  const [file]=await Promise.all([p.waitForEvent('download'),click(p,'Xuất Excel')]);
  const x=new ExcelJS.Workbook();
  await x.xlsx.readFile(await file.path());
  const sheet=x.getWorksheet('Tổng hợp phòng');
  const rows=sheet.getRows(2,sheet.rowCount-1).map(r=>[1,2,6,7].map(i=>r.getCell(i).value));
  const expected=store.list('rooms').filter(r=>r.propertyId==='property_01'&&r.price===3500000&&r.status!=='archived')
    .map(r=>['Nhà trọ An Nhiên',r.code,({occupied:'Đang thuê',vacant:'Phòng trống',maintenance:'Bảo trì',handover:'Chờ bàn giao'})[r.status],r.price]);
  assert.ok(expected.length);assert.deepEqual(rows.sort(),expected.sort());
});
scenario(27,'GAP-03 Reject a photo over 5 MiB and accept valid tenant evidence',async({call,store})=>{
  const data=Buffer.alloc(5*1024*1024+1);Buffer.from(photo,'base64').copy(data);
  const input={purpose:'meter',type:'image/png',name:'meter.png',roomId:'room_101',propertyId:'property_01'};
  const count=()=>store.db.prepare('SELECT COUNT(*) AS n FROM files').get().n;
  const before=count();
  const refusal=await call('files',{...input,data:data.toString('base64')},'thue',[400,413]);
  assert.match(refusal.error,/5\s*M|dung lượng|quá lớn/i);
  assert.equal(count(),before);
  const file=await call('files',{...input,data:photo},'thue',201);
  assert.equal(count(),before+1);
  const sub=await call('meter/submissions',{roomId:'room_101',period:'2026-11',utility:'electric',photos:[{fileId:file.id}]},'thue',202);
  assert.ok(sub.id);
});
scenario(26,'GAP-04 Person and fixed utility fees without meter finalization',async({call})=>{
  await call('settings/settings_property_01',{electricMethod:'person',electricPersonRate:120000,waterMethod:'fixed',waterFixedFee:80000,effectiveFrom:'2026-11-01'},'chu',200,'PATCH');
  const draft=await call('actions/invoice-preview',{roomId:'room_101',period:'2026-11',serviceFee:0},'chu',200);
  assert.equal(draft.electricMethod,'person');assert.equal(draft.waterMethod,'fixed');
  assert.equal(draft.items.find(i=>i.name==='Điện').amount,120000);
  assert.equal(draft.items.find(i=>i.name==='Nước').amount,80000);
});
await run('pa5-additions');